-- Who runs the app, so everyone can see it: owners and announcement admins with
-- their usernames. Signed-in people only; nothing else about these accounts.
create or replace function public.app_roles()
returns table(user_id uuid, username text, role text)
language sql stable security definer set search_path='' as $$
  select p.id, p.username::text, case when exists(select 1 from private.app_owners o where o.user_id = p.id) then 'owner' else 'admin' end
  from public.profiles p
  where exists(select 1 from private.app_owners o where o.user_id = p.id)
     or exists(select 1 from private.announcement_admins a where a.user_id = p.id);
$$;
revoke all on function public.app_roles() from public, anon;
grant execute on function public.app_roles() to authenticated;
notify pgrst, 'reload schema';
