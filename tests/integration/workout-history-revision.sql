-- Two devices read one revision. The first phone may report the same clock
-- value again. The second phone's stale upload must not erase the first one.
begin;
set local plpgsql.check_asserts = on;
insert into auth.users(id,raw_user_meta_data)
  values ('04fad155-89f2-4628-b2ac-32d46b16d685','{"age_confirmed":true}'::jsonb);
set local request.jwt.claim.sub = '04fad155-89f2-4628-b2ac-32d46b16d685';
set local role authenticated;
do $test$
declare
  owner_id uuid := auth.uid();
  snapshot timestamptz;
  next_revision timestamptz;
  first_log jsonb := '{"2026-01-03":[{"day":"A","id":"a","exercises":[]}]}';
  other_log jsonb := '{"2026-01-04":[{"day":"B","id":"b","exercises":[]}]}';
begin
  insert into public.workout_data(user_id, updated_at) values (owner_id,'2026-01-05T00:00:00Z')
    returning updated_at into snapshot;
  update public.workout_data set logs=first_log, updated_at=snapshot
    where user_id=owner_id and updated_at=snapshot returning updated_at into next_revision;
  assert found, 'first write unexpectedly lost';
  update public.workout_data set logs=other_log, updated_at=snapshot
    where user_id=owner_id and updated_at=snapshot;
  assert not found, 'stale write overwrote the first workout';
  assert next_revision > snapshot;
  update public.workout_data set logs=logs || other_log, updated_at='2001-01-01'
    where user_id=owner_id and updated_at=next_revision;
  assert found, 'retry with the refreshed revision must succeed';
  assert (select logs=first_log || other_log and updated_at>next_revision from public.workout_data where user_id=owner_id);
end $test$;
rollback;
