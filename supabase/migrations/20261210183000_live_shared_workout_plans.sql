-- Listing a live workout plan is opt-in. The directory uses the existing
-- profile audience, including private profiles, accepted friends and blocks.
alter table public.profiles
  add column if not exists share_workout_plan boolean not null default false;
grant update (share_workout_plan) on public.profiles to authenticated;

create function public.shared_workout_profiles()
returns table(user_id uuid, username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username::text, p.display_name::text
  from public.profiles p
  join public.workout_plans w on w.user_id = p.id
  where p.id <> (select auth.uid())
    and p.share_workout_plan
    and private.can_view_profile(p.id)
    and jsonb_typeof(w.plan->'workouts') = 'object'
    and w.plan->'workouts' <> '{}'::jsonb
  order by coalesce(nullif(p.display_name, ''), p.username), p.id;
$$;

create function public.shared_workout_plan(member uuid)
returns table(workout_name text, weekdays int[], exercises jsonb)
language sql stable security definer set search_path = '' as $$
  select split.* from public.member_workout_split(member) split
  where exists (
    select 1 from public.profiles p
    where p.id = member and p.share_workout_plan and private.can_view_profile(p.id)
  );
$$;

revoke all on function public.shared_workout_profiles() from public, anon;
revoke all on function public.shared_workout_plan(uuid) from public, anon;
grant execute on function public.shared_workout_profiles() to authenticated;
grant execute on function public.shared_workout_plan(uuid) to authenticated;
notify pgrst, 'reload schema';
