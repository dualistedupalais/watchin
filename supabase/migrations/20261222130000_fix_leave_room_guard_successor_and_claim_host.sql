-- Fix leave_room regression + host-transfer edge cases (2026-12-22).
-- 1) Re-apply non-member guard lost by same-timestamp migration ordering:
--    20261220120000_fix_pause_empty_room_anchor.sql overwrote
--    20261220120000_fix_leave_room_nonmember_and_room_full_leak.sql.
-- 2) Keep the corrected empty-room pause anchor math.
-- 3) Prefer a recently-seen successor when host leaves; fallback to earliest joined.
-- 4) Allow claim_host for an authenticated room member even if last_seen_at is stale,
--    because the RPC call itself proves liveness.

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
    -- Prefer a recently-seen successor, then earliest joined.
    select m.user_id into v_new_host
    from public.room_members m
    where m.room_id = v_room_id
    order by
      case when m.last_seen_at > now() - interval '90 seconds' then 0 else 1 end asc,
      m.joined_at asc,
      m.user_id::text asc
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
    v_anchor := least(
      43200::double precision,
      greatest(
        0,
        v_state.anchor_position
          + greatest(0, extract(epoch from (v_now - v_state.anchor_at))) * coalesce(v_state.rate, 1)
      )
    );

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

create or replace function public.claim_host("roomId" uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid := "roomId";
  v_room public.rooms%rowtype;
  v_host public.room_members%rowtype;
  v_caller public.room_members%rowtype;
begin
  if v_user_id is null then
    return public.room_failure('not_member');
  end if;

  select r.* into v_room
  from public.rooms r
  where r.id = v_room_id
  for update;

  if not found then
    return public.room_failure('room_not_found');
  end if;
  if not public.is_room_member(v_room_id) then
    return public.room_failure('not_member');
  end if;

  select m.* into v_caller
  from public.room_members m
  where m.room_id = v_room_id and m.user_id = v_user_id;

  if not found then
    return public.room_failure('not_member');
  end if;

  -- Refresh caller liveness: the RPC call itself proves the client is active.
  update public.room_members
  set last_seen_at = now()
  where room_id = v_room_id and user_id = v_user_id;

  select m.* into v_host
  from public.room_members m
  where m.room_id = v_room_id and m.user_id = v_room.host_id;

  -- Host is considered present only while recently seen (20s) so dropouts can be recovered quickly.
  if found and v_host.last_seen_at >= now() - interval '20 seconds' then
    return public.room_failure('not_eligible', v_room_id);
  end if;
  if not found and exists (
    select 1 from public.rooms r where r.id = v_room_id and r.host_id = v_user_id
  ) then
    return public.room_failure('not_eligible', v_room_id);
  end if;

  if exists (
    select 1
    from public.room_members m
    where m.room_id = v_room_id
      and m.last_seen_at > now() - interval '90 seconds'
      and (m.joined_at < v_caller.joined_at
           or (m.joined_at = v_caller.joined_at and m.user_id::text < v_caller.user_id::text))
      and m.user_id <> v_user_id
  ) then
    return public.room_failure('not_eligible', v_room_id);
  end if;

  update public.rooms
  set host_id = v_user_id,
      last_active_at = now()
  where id = v_room_id;

  update public.room_state
  set version = version + 1,
      updated_at = now()
  where room_id = v_room_id;

  perform public.publish_room_state(v_room_id);

  return jsonb_build_object(
    'ok', true,
    'state', public.room_state_json(v_room_id),
    'serverNowMs', public.server_time_ms()
  );
end;
$$;

revoke all on function public.claim_host(uuid) from public, anon, authenticated;
grant execute on function public.claim_host(uuid) to authenticated;
