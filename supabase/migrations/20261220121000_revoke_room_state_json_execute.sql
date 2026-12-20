-- room_state_json is an internal helper used by SECURITY DEFINER RPCs.
-- It bypasses RLS and has no membership check, so it must not be executable by clients.
revoke all on function public.room_state_json(uuid) from public, anon, authenticated;
