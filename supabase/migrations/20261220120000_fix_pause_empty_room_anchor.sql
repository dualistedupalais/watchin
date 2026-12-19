-- Fix pause-on-empty-room anchor math: elapsed is seconds, not milliseconds.
-- The previous migration multiplied epoch seconds by 1000, which moved the frozen
-- position ~1000x forward (past max position) when the last member left or prune_stale
-- paused an empty playing room.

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

  -- Serialize leave + host transfer + empty-room pause per room.
  select * into v_state
  from public.room_state
  where room_id = v_room_id
  for update;

  v_left_was_host := v_room.host_id = v_user_id;

  delete from public.room_members
  where room_id = v_room_id and user_id = v_user_id;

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

create or replace function public.prune_stale() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  delete from public.rooms where last_active_at < now() - interval '1 hour';
  delete from public.room_members where last_seen_at < now() - interval '15 minutes';

  update public.room_state rs
  set status = 'paused',
      anchor_position = least(
        43200::double precision,
        greatest(
          0,
          rs.anchor_position + greatest(0, extract(epoch from (v_now - rs.anchor_at))) * coalesce(rs.rate, 1)
        )
      ),
      anchor_at = v_now,
      updated_at = now(),
      version = rs.version + 1
  where rs.status = 'playing'
    and not exists (
      select 1 from public.room_members m where m.room_id = rs.room_id
    );
end;
$$;
