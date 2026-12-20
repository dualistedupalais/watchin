-- Native Rutube source (HLS via resolver): protocol v3 + server-side source validation.

create or replace function public.sanitized_video_source(p_source jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  v_type text;
begin
  if p_source is null or jsonb_typeof(p_source) <> 'object' or octet_length(p_source::text) > 1024 then
    return null;
  end if;

  v_type := p_source->>'type';

  if v_type = 'youtube' then
    if jsonb_typeof(p_source->'videoId') is distinct from 'string'
       or p_source->>'videoId' !~ '^[A-Za-z0-9_-]{11}$' then
      return null;
    end if;
    return jsonb_build_object('type', 'youtube', 'videoId', p_source->>'videoId');
  end if;

  if v_type = 'vk' then
    if jsonb_typeof(p_source->'ownerId') is distinct from 'string'
       or p_source->>'ownerId' !~ '^-?[0-9]{1,20}$'
       or jsonb_typeof(p_source->'videoId') is distinct from 'string'
       or p_source->>'videoId' !~ '^[0-9]{1,20}$' then
      return null;
    end if;
    if p_source ? 'hash'
       and (
         jsonb_typeof(p_source->'hash') is distinct from 'string'
         or p_source->>'hash' !~ '^[A-Za-z0-9]{6,64}$'
       ) then
      return null;
    end if;
    return jsonb_build_object('type', 'vk', 'ownerId', p_source->>'ownerId', 'videoId', p_source->>'videoId')
      || case when p_source ? 'hash' then jsonb_build_object('hash', p_source->>'hash') else '{}'::jsonb end;
  end if;

  if v_type = 'rutube' then
    if jsonb_typeof(p_source->'videoId') is distinct from 'string'
       or p_source->>'videoId' !~ '^[0-9a-f]{32}$' then
      return null;
    end if;
    return jsonb_build_object('type', 'rutube', 'videoId', p_source->>'videoId');
  end if;

  if v_type = 'local_mp4' then
    if jsonb_typeof(p_source->'fingerprint') is distinct from 'string'
       or p_source->>'fingerprint' !~ '^[0-9a-f]{64}$'
       or jsonb_typeof(p_source->'name') is distinct from 'string'
       or char_length(p_source->>'name') > 255
       or jsonb_typeof(p_source->'size') is distinct from 'number'
       or jsonb_typeof(p_source->'durationSec') is distinct from 'number' then
      return null;
    end if;
    if (p_source->>'size')::numeric <= 0
       or (p_source->>'size')::numeric > 1099511627776
       or trunc((p_source->>'size')::numeric) <> (p_source->>'size')::numeric
       or (p_source->>'durationSec')::numeric <= 0
       or (p_source->>'durationSec')::numeric > 43200 then
      return null;
    end if;
    return jsonb_build_object(
      'type', 'local_mp4',
      'fingerprint', p_source->>'fingerprint',
      'name', p_source->>'name',
      'size', (p_source->>'size')::numeric::bigint,
      'durationSec', (p_source->>'durationSec')::numeric::double precision
    );
  end if;

  return null;
end;
$$;

-- Protocol v3: state/closed events carry v=3.
create or replace function public.publish_room_state(p_room_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(
    jsonb_build_object('v', 3, 'state', public.room_state_json(p_room_id)),
    'state',
    'room:' || p_room_id::text || ':state',
    true
  );
end;
$$;

create or replace function public.close_room("roomId" uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user_id uuid := (select auth.uid());
  v_room_id uuid := "roomId";
  v_room public.rooms%rowtype;
begin
  if v_user_id is null then
    return public.room_failure('not_member');
  end if;
  if v_room_id is null then
    return public.room_failure('room_not_found');
  end if;

  select r.* into v_room
  from public.rooms r
  where r.id = v_room_id
  for update;

  if not found then
    return public.room_failure('room_not_found');
  end if;

  if v_room.host_id <> v_user_id then
    if not public.is_room_member(v_room_id) then
      return public.room_failure('not_member');
    end if;
    return public.room_failure('not_host', v_room_id);
  end if;

  perform realtime.send(
    jsonb_build_object('v', 3),
    'closed',
    'room:' || v_room_id::text || ':state',
    true
  );

  delete from public.rooms where id = v_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.close_room(uuid) from public, anon;
grant execute on function public.close_room(uuid) to authenticated;
