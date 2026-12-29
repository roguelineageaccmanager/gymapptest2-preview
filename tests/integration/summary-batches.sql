-- A requested ID is a filter, never a permission. Compare full records with
-- the deployed function before and after each privacy change.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users(id,raw_user_meta_data)
select ('11b7c341-7ce8-411a-9982-' || lpad(i::text,12,'0'))::uuid, '{"age_confirmed":true}'::jsonb
from generate_series(1,7) i;
update public.profiles set public_profile = false, share_scores = true, share_latest_weight = true
where id::text like '11b7c341-7ce8-411a-9982-%';
update public.profiles set public_profile = true
where id in ('11b7c341-7ce8-411a-9982-000000000003','11b7c341-7ce8-411a-9982-000000000005',
             '11b7c341-7ce8-411a-9982-000000000006','11b7c341-7ce8-411a-9982-000000000007');
insert into public.friend_requests(requester_id,target_id,status) values
 ('11b7c341-7ce8-411a-9982-000000000002','11b7c341-7ce8-411a-9982-000000000001','accepted'),
 ('11b7c341-7ce8-411a-9982-000000000001','11b7c341-7ce8-411a-9982-000000000004','pending');
insert into public.friend_blocks(blocker_id,blocked_id) values
 ('11b7c341-7ce8-411a-9982-000000000005','11b7c341-7ce8-411a-9982-000000000001');
update auth.users set banned_until='infinity' where id='11b7c341-7ce8-411a-9982-000000000006';
insert into public.leaderboard_stats(user_id,workouts_count,volume_kg_reps,rank_score)
select id,2,1500,410 from public.profiles where id::text like '11b7c341-7ce8-411a-9982-%';
insert into public.workout_data(user_id,logs)
values ('11b7c341-7ce8-411a-9982-000000000002','{"2026-03-05":[{"day":"A","exercises":[]}]}');
insert into public.workout_plans(user_id,plan)
values ('11b7c341-7ce8-411a-9982-000000000002','{"workouts":{"A":[{"name":"Squat"}]}}');
insert into public.body_weight_logs(user_id,log_date,weight_kg)
select id,'2025-03-05',75 from public.profiles where id::text like '11b7c341-7ce8-411a-9982-%';

set local role authenticated;
do $$ begin
  assert not has_function_privilege('anon','public.friend_summaries(uuid[])','execute');
  assert not has_function_privilege('anon','private.member_summary_batch(uuid[])','execute');
  assert not exists (select from public.friend_summaries(array['11b7c341-7ce8-411a-9982-000000000003']::uuid[]));
end $$;
set local request.jwt.claim.sub = '11b7c341-7ce8-411a-9982-000000000001';

do $$
declare
  selected uuid[] := array(select ('11b7c341-7ce8-411a-9982-' || lpad(i::text,12,'0'))::uuid from generate_series(1,6) i);
begin
  assert not exists (select from public.friend_summaries(array[]::uuid[]));
  assert not exists (select from public.friend_summaries(array_fill(selected[1],array[101])));
  assert (select count(*)=3 from public.friend_summaries(selected || selected)), 'visibility or duplicates';
  assert (select bool_and(user_id=any(selected)) from public.friend_summaries(selected)), 'unrequested public profile';
  assert (select weight_kg=75 and rank_score=410 and routines=1 and exercises=1 and last_workout_on='2026-03-05'
          from public.friend_summaries(selected) where user_id=selected[2]), 'accepted friend';
  assert (select weight_kg is null and rank_score is null and workouts_count is null and routines is null
          from public.friend_summaries(selected) where user_id=selected[3]), 'public profile only';
  assert not exists (select * from public.friend_summaries() where user_id=any(selected)
                     except select * from public.friend_summaries(selected)), 'summary mismatch';
end $$;

reset role;
update public.profiles set share_scores=false, share_latest_weight=false where id='11b7c341-7ce8-411a-9982-000000000002';
set local role authenticated;
do $$ begin
  assert (select weight_kg is null and rank_score is null and workouts_count is null and routines is null and last_workout_on is null
          from public.friend_summaries(array['11b7c341-7ce8-411a-9982-000000000002']::uuid[])), 'opted-out friend';
end $$;
rollback;
