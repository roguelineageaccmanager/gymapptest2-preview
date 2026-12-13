-- Profiles may be public by choice. Ranking and weigh-ins are shared only with accepted friends.
alter table public.profiles alter column public_profile set default false;
alter table public.profiles alter column share_scores set default false;

-- Earlier app versions enabled share_weight during sync. Use a fresh, explicit consent
-- so an old app left open on another device cannot publish a weigh-in.
alter table public.profiles add column if not exists share_latest_weight boolean not null default false;
grant select (share_latest_weight), update (share_latest_weight) on public.profiles to authenticated;

create or replace function private.can_see_friend_data(member uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select (select auth.uid()) is not null and
    (member = (select auth.uid()) or (private.is_friend(member) and private.can_view_profile(member)));
$$;
revoke all on function private.can_see_friend_data(uuid) from public, anon;
grant execute on function private.can_see_friend_data(uuid) to authenticated;

-- Keep the existing rate limiter and permissions on exact username lookup.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.find_profile(text)'::regprocedure);
  if position('where p.username = lower(btrim(name))' in def) = 0 then
    raise exception 'Unexpected find_profile definition';
  end if;
  execute replace(def, 'where p.username = lower(btrim(name))',
    'where p.username = lower(btrim(name)) and private.can_view_profile(p.id)');
end $$;

drop policy if exists "Users send friend requests" on public.friend_requests;
create policy "Users send friend requests" on public.friend_requests
  for insert to authenticated with check (
    requester_id = (select auth.uid()) and status = 'pending' and private.can_view_profile(target_id)
  );

drop policy if exists "Owner or friends read published stats" on public.leaderboard_stats;
create policy "Owner or friends read published stats" on public.leaderboard_stats
  for select to authenticated using (
    user_id = (select auth.uid()) or (
      private.can_see_friend_data(user_id) and exists (
        select 1 from public.profiles p where p.id = user_id and p.share_scores
      )
    )
  );

-- Keep the legacy endpoint compatible with installed apps while limiting its rows.
create or replace function private.global_rank_page(after_id uuid)
returns table(user_id uuid, username text, rank_score integer)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.username, s.rank_score
  from public.profiles p
  left join public.leaderboard_stats s on s.user_id = p.id
  where p.share_scores and private.can_see_friend_data(p.id)
    and (after_id is null or p.id > after_id)
  order by p.id limit 200;
$$;
revoke all on function private.global_rank_page(uuid) from public, anon;
grant execute on function private.global_rank_page(uuid) to authenticated;

-- Public profiles still have a summary. The stats and latest weight joins are
-- guarded inside the function because a definer bypasses table policies.
do $$
declare def text;
begin
  def := pg_get_functiondef('public.friend_summaries()'::regprocedure);
  if position('left join public.leaderboard_stats s on s.user_id = p.id' in def) = 0 or
     position('p.share_weight or p.id = auth.uid()' in def) = 0 or
     position('where auth.uid() is not null and (p.id = auth.uid() or not private.is_banned(p.id))' in def) = 0 then
    raise exception 'Unexpected friend_summaries definition';
  end if;
  def := replace(def, 'left join public.leaderboard_stats s on s.user_id = p.id',
    'left join public.leaderboard_stats s on s.user_id = p.id and p.share_scores and private.can_see_friend_data(p.id)');
  def := replace(def, 'p.share_weight or p.id = auth.uid()',
    '(p.share_latest_weight and private.can_see_friend_data(p.id)) or p.id = auth.uid()');
  execute replace(def, 'where auth.uid() is not null and (p.id = auth.uid() or not private.is_banned(p.id))',
    'where private.can_view_profile(p.id)');
end $$;

notify pgrst, 'reload schema';
