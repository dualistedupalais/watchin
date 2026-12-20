-- Fix C1: leave_room must not mutate room state/lifetime when caller is not a member.
-- Fix H2: join_room must not leak room state to non-members on room_full.
-- (audit 2026-12-20)

create or replace function public.leave_room("roomId" uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid := "roomId";
  v_members_left integer := 0;
  v_state public.room_state%rowtype;
  v_room public.rooms%rowtype;
  v_now timestamptz := clock_timestamp();
  v_anchor double precision;
  v_new_host uuid;
  v_left_was_host boolean := false;
begin
  if v_user_id is null then
    return jsonb_build_object('ok', true);
  end if;
  if v_room_id is null then
    return jsonb_build_object('ok', true);
  end if;

  select r.* into v_room
  from public.rooms r
  where r.id = v_room_id
  for update;

  if not found then
    return jsonb_build_object('ok', true);
  end if;

  if not exists (
    select 1 from public.room_members m
    where m.room_id = v_room_id and m.user_id = v_user_id
  ) then
    -- Non-member (or already left): no side effects.
    return jsonb_build_object('ok', true);
  end if;

  -- Serialize leave + host transfer + empty-room pause per room.
  select * into v_state
  from public.room_state
  where room_id = v_room_id
  for update;

  v_left_was_host := v_room.host_id = v_user_id;

  delete from public.room_members
  where room_id = v_room_id and user_id = v_user_id;

  if not found then
    -- Raced with another leave: no side effects.
    return jsonb_build_object('ok', true);
  end if;

  select count(*) into v_members_left
  from public.room_members
  where room_id = v_room_id;

  if v_left_was_host and v_members_left > 0 then
    -- Deterministic successor: earliest join, then smallest user_id as tie-breaker.
    select m.user_id into v_new_host
    from public.room_members m
    where m.room_id = v_room_id
    order by m.joined_at asc, m.user_id::text asc
    limit 1;

    if v_new_host is not null then
      update public.rooms
      set host_id = v_new_host,
          last_active_at = now()
      where id = v_room_id;

      update public.room_state
      set version = version + 1,
          updated_at = now()
      where room_id = v_room_id;

      perform public.publish_room_state(v_room_id);
    end if;
  elsif v_members_left = 0 and v_state.status = 'playing' then
    v_anchor := v_state.anchor_position
      + greatest(0, extract(epoch from (v_now - v_state.anchor_at)) * 1000);
    v_anchor := greatest(0, v_anchor);

    update public.room_state
    set status = 'paused',
        anchor_position = v_anchor,
        anchor_at = v_now,
        updated_at = now(),
        version = version + 1
    where room_id = v_room_id;
  end if;

  update public.rooms
  set last_active_at = now()
  where id = v_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.leave_room(uuid) from public, anon, authenticated;
grant execute on function public.leave_room(uuid) to authenticated;

create or replace function public.join_room(token text, nickname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room public.rooms%rowtype;
  v_nickname text;
  v_member_exists boolean;
  v_active_others int;
  v_token text := btrim(token);
  v_reclaimed_host boolean := false;
begin
  if v_user_id is null then
    return public.room_failure('not_member');
  end if;

  v_nickname := public.valid_nickname(nickname);
  if v_token is null then
    return public.room_failure('invalid_input');
  end if;
  if v_token ~ '^\d{4}$' then
    v_token := v_token;
  elsif lower(v_token) ~ '^[0-9a-f]{32}$' then
    v_token := lower(v_token);
  else
    return public.room_failure('invalid_input');
  end if;
  if v_nickname is null then
    return public.room_failure('invalid_input');
  end if;

  select r.* into v_room
  from public.rooms r
  where r.join_token = v_token
  for update;

  if not found then
    return public.room_failure('room_not_found');
  end if;

  select exists (
    select 1 from public.room_members m
    where m.room_id = v_room.id and m.user_id = v_user_id
  ) into v_member_exists;

  if not v_member_exists then
    select count(*)::int into v_active_others
    from public.room_members m
    where m.room_id = v_room.id
      and m.user_id <> v_user_id
      and m.last_seen_at > now() - interval '5 minutes';

    if v_active_others + 1 > v_room.max_participants then
      -- Do not leak room state to a non-member.
      return public.room_failure('room_full');
    end if;
  end if;

  insert into public.room_members (room_id, user_id, nickname, last_seen_at)
  values (v_room.id, v_user_id, v_nickname, now())
  on conflict (room_id, user_id) do update
    set nickname = excluded.nickname,
        last_seen_at = excluded.last_seen_at;

  -- Original host reclaim: creator gets leadership back on return.
  if v_room.creator_id = v_user_id and v_room.host_id <> v_user_id then
    update public.rooms
    set host_id = v_user_id,
        last_active_at = now()
    where id = v_room.id;
    update public.room_state
    set version = version + 1,
        updated_at = now()
    where room_id = v_room.id;
    v_reclaimed_host := true;
  else
    update public.rooms
    set last_active_at = now()
    where id = v_room.id;
  end if;

  if v_reclaimed_host then
    perform public.publish_room_state(v_room.id);
  end if;

  return jsonb_build_object(
    'roomId', v_room.id::text,
    'state', public.room_state_json(v_room.id),
    'serverNowMs', public.server_time_ms()
  );
end;
$$;
