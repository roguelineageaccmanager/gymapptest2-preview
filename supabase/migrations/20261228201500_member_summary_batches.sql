-- Keep friend_summaries() for old apps. A filter outside its definer boundary
-- still computes totals for every visible profile. Restrict candidates first.
create or replace function private.member_summary_batch(member_ids uuid[])
returns table(user_id uuid, username text, workouts_count integer, volume_kg_reps bigint, total_seconds bigint,
  current_streak integer, best_streak integer, exercise_bests jsonb, weight_kg numeric, weight_date date,
  routines integer, exercises integer, rank_score integer, last_workout_on date)
language sql stable security definer set search_path = '' as $$
  with requested as materialized (
    select distinct id from unnest(
      case when cardinality(member_ids) between 1 and 100 then member_ids end
    ) as members(id)
    where (select auth.uid()) is not null and id is not null
  ), people as materialized (
    select id, private.can_see_friend_data(id) as can_share
    from requested where private.can_view_profile(id)
  )
  select p.id, p.username,
         case when s.user_id is not null then coalesce(t.workouts, s.workouts_count) end,
         case when s.user_id is not null then coalesce(t.volume, s.volume_kg_reps) end,
         case when s.user_id is not null then coalesce(t.seconds, s.total_seconds) end,
         s.current_streak, s.best_streak, coalesce(s.exercise_bests, '{}'::jsonb),
         w.weight_kg, w.log_date,
         case when s.user_id is not null or p.id = (select auth.uid()) then
           (select count(*)::integer from jsonb_object_keys(wps.workouts)) end,
         case when s.user_id is not null or p.id = (select auth.uid()) then
           (select coalesce(sum(jsonb_array_length(v)), 0)::integer from jsonb_each(wps.workouts) as e(k, v)
            where jsonb_typeof(v) = 'array') end,
         s.rank_score,
         case when jsonb_typeof(wd.logs) = 'object' then
           (select max(e.k)::date from jsonb_each(wd.logs) as e(k, v)
            where e.k ~ '^\d{4}-\d{2}-\d{2}$' and case when jsonb_typeof(v) = 'array' then jsonb_array_length(v) > 0 else false end) end
  from people x
  join public.profiles p on p.id = x.id
  left join public.leaderboard_stats s on s.user_id = p.id and p.share_scores and x.can_share
  left join lateral (
    select case when jsonb_typeof(wp.plan -> 'workouts') = 'object' then wp.plan -> 'workouts' else '{}'::jsonb end as workouts
    from public.workout_plans wp where wp.user_id = p.id and (s.user_id is not null or p.id = (select auth.uid()))
  ) wps on true
  left join public.workout_data wd on wd.user_id = s.user_id
  left join lateral private.workout_totals(wd.logs) t on wd.user_id is not null
  left join lateral (
    select b.weight_kg, b.log_date from public.body_weight_logs b
    where b.user_id = p.id and ((p.share_latest_weight and x.can_share) or p.id = (select auth.uid()))
    order by b.log_date desc limit 1
  ) w on true
  order by p.id;
$$;
revoke all on function private.member_summary_batch(uuid[]) from public, anon;
grant execute on function private.member_summary_batch(uuid[]) to authenticated;

create or replace function public.friend_summaries(member_ids uuid[])
returns table(user_id uuid, username text, workouts_count integer, volume_kg_reps bigint, total_seconds bigint,
  current_streak integer, best_streak integer, exercise_bests jsonb, weight_kg numeric, weight_date date,
  routines integer, exercises integer, rank_score integer, last_workout_on date)
language sql stable security invoker set search_path = '' as $$
  select * from private.member_summary_batch(member_ids);
$$;
revoke all on function public.friend_summaries(uuid[]) from public, anon;
grant execute on function public.friend_summaries(uuid[]) to authenticated;
notify pgrst, 'reload schema';
