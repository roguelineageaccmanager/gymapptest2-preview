-- Public profiles (owner's decision, 6 Dec 2026): every signed-in person can see
-- anyone's stats, workouts, calendar and shared meals, unless that person turns
-- "Public profile" off (then friends only, as before). Blocks always hide.
alter table public.profiles add column if not exists public_profile boolean not null default true;
grant update (public_profile) on public.profiles to authenticated;

-- True when the signed-in person may see this member's profile data.
create or replace function private.can_view_profile(other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    other = (select auth.uid())
    or (
      not exists (
        select 1 from public.friend_blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = other)
           or (b.blocker_id = other and b.blocked_id = (select auth.uid()))
      )
      and (
        private.is_friend(other)
        or exists (select 1 from public.profiles p where p.id = other and p.public_profile)
      )
    )
  );
$$;
revoke all on function private.can_view_profile(uuid) from public, anon;
grant execute on function private.can_view_profile(uuid) to authenticated;

-- Profile readers: friend-only checks become "can view this profile".
do $$
declare fn text; def text;
begin
  foreach fn in array array[
    'public.member_workout_history(uuid)', 'public.member_workout_split(uuid)',
    'public.member_calendar(uuid,date)', 'public.member_calendar_days(uuid,date)',
    'public.member_meals(uuid,date)'
  ] loop
    def := pg_get_functiondef(fn::regprocedure);
    if position('private.is_friend(member)' in def) = 0 then
      raise exception 'Unexpected definition of %', fn;
    end if;
    execute replace(def, 'private.is_friend(member)', 'private.can_view_profile(member)');
  end loop;
end $$;

-- Leaderboard and profile summaries: friends plus everyone whose profile is visible.
do $$
declare def text; old text := $old$    where f.status = 'accepted' and (f.requester_id = auth.uid() or f.target_id = auth.uid())$old$;
begin
  def := replace(pg_get_functiondef('public.friend_summaries()'::regprocedure), E'\r\n', E'\n');
  if position(old in def) = 0 then raise exception 'Unexpected definition of friend_summaries'; end if;
  execute replace(def, old, old || E'\n    union\n    select p2.id from public.profiles p2\n    where auth.uid() is not null and p2.id <> auth.uid() and private.can_view_profile(p2.id)');
end $$;

drop policy if exists "Owner or friends read published stats" on public.leaderboard_stats;
create policy "Owner or friends read published stats" on public.leaderboard_stats
  for select to authenticated using (private.can_view_profile(user_id));

drop policy if exists "Owners and friends read profile pictures" on public.profile_pictures;
create policy "Owners and friends read profile pictures" on public.profile_pictures
  for select to authenticated using (user_id = (select auth.uid()) or private.can_view_profile(user_id));

drop policy if exists "Owners and friends read profile banners" on public.profile_banners;
create policy "Owners and friends read profile banners" on public.profile_banners
  for select to authenticated using (user_id = (select auth.uid()) or private.can_view_profile(user_id));

notify pgrst, 'reload schema';
