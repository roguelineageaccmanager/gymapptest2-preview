-- Banned accounts (owner_set_ban sets auth.users.banned_until) disappear from the
-- leaderboards and their profiles can't be opened (owner's request, 6 Dec 2026).
create or replace function private.is_banned(member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from auth.users u where u.id = member and u.banned_until is not null and u.banned_until > now());
$$;
revoke all on function private.is_banned(uuid) from public, anon;
grant execute on function private.is_banned(uuid) to authenticated;

do $$
declare def text;
begin
  -- Global board.
  def := replace(pg_get_functiondef('private.global_rank_page(uuid)'::regprocedure), E'\r\n', E'\n');
  if position(' and (after_id is null or p.id>after_id)' in def) = 0 then raise exception 'Unexpected global_rank_page'; end if;
  execute replace(def, ' and (after_id is null or p.id>after_id)', ' and (after_id is null or p.id>after_id) and not private.is_banned(p.id)');
  -- Friends and public profiles board.
  def := replace(pg_get_functiondef('public.friend_summaries()'::regprocedure), E'\r\n', E'\n');
  if position(E'  where auth.uid() is not null;\n' in def) = 0 then raise exception 'Unexpected friend_summaries'; end if;
  execute replace(def, E'  where auth.uid() is not null;\n', E'  where auth.uid() is not null and (p.id = auth.uid() or not private.is_banned(p.id));\n');
  -- Profiles: a banned person's profile can't be opened.
  def := replace(pg_get_functiondef('private.can_view_profile(uuid)'::regprocedure), E'\r\n', E'\n');
  if position(E'      not exists (\n        select 1 from public.friend_blocks b' in def) = 0 then raise exception 'Unexpected can_view_profile'; end if;
  execute replace(def, E'      not exists (\n        select 1 from public.friend_blocks b', E'      not private.is_banned(other)\n      and not exists (\n        select 1 from public.friend_blocks b');
end $$;
notify pgrst, 'reload schema';
