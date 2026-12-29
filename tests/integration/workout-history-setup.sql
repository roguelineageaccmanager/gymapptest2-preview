-- Save a warm-up, change hardware during the workout and sync an older
-- device's copy. Metadata belongs only to the same unchanged set.
begin;
set local plpgsql.check_asserts = on;
insert into auth.users(id,raw_user_meta_data)
  values ('47b3fb6e-afd2-4065-9d67-e94a4f6b4471','{"age_confirmed":true}'::jsonb);
set local request.jwt.claim.sub = '47b3fb6e-afd2-4065-9d67-e94a4f6b4471';
set local role authenticated;
do $test$
declare
  owner_id uuid := auth.uid();
  key_path text[] := '{2026-03-01,0,exercises,0,warmups}';
  captured jsonb := '{"w":"20","r":"5","done":true,"setup":{"attachment":"handle","grip":"neutral","straps":false,"unilateral":true,"side":"R"},"note":"Smooth"}';
  original jsonb := '{"2026-03-01":[{"id":"one","day":"Pull","exercises":[{"name":"Seated Cable Row","attachment":"bar","sets":[{"w":"40","r":"8","done":true}]}]}]}';
  plain_row jsonb := captured - 'setup' - 'note';
  saved jsonb;
  invalid jsonb;
begin
  insert into public.workout_data(user_id,logs) values (owner_id,jsonb_set(original,key_path,jsonb_build_array(captured)))
    returning logs into saved;
  assert saved #> key_path = jsonb_build_array(captured), 'lost warm-up setup at insert';
  update public.workout_data set logs=jsonb_set(original,key_path,jsonb_build_array(plain_row)) where user_id=owner_id
    returning logs into saved;
  assert saved #> key_path = jsonb_build_array(captured), 'legacy row dropped known metadata';
  update public.workout_data set logs=jsonb_set(original,key_path,jsonb_build_array(
    captured #- '{setup,grip}' #- '{setup,straps}')) where user_id=owner_id returning logs into saved;
  assert saved #> key_path = jsonb_build_array(captured), 'legacy setup lost grip or straps';
  update public.workout_data set logs=original where user_id=owner_id returning logs into saved;
  assert saved #> key_path = jsonb_build_array(captured), 'legacy session omitted warm-ups';
  update public.workout_data set logs=jsonb_set(original,key_path,jsonb_build_array(
    plain_row || '{"note":"","setup":{"attachment":"bar","unilateral":false}}')) where user_id=owner_id returning logs into saved;
  assert saved #> key_path = jsonb_build_array(plain_row || '{"note":"","setup":{"attachment":"bar","unilateral":false}}'),
    'explicit note clear or hardware change ignored';
  update public.workout_data set logs=jsonb_set(original,key_path,jsonb_build_array(plain_row || '{"w":"30"}')) where user_id=owner_id
    returning logs into saved;
  assert saved #> key_path = jsonb_build_array(plain_row || '{"w":"30"}'), 'changed row inherited another setup';
  update public.workout_data set logs=jsonb_set(original,key_path,'[]') where user_id=owner_id returning logs into saved;
  assert saved #> key_path = '[]', 'explicitly cleared warm-ups came back';
  for invalid in select value from jsonb_array_elements('[
    {"extra":1},{"note":null},{"done":"true"},{"setup":null},{"setup":{"attachment":"bar"}},
    {"setup":{"attachment":"bar","unilateral":false,"grip":4}},
    {"setup":{"attachment":"bar","unilateral":false,"side":"other"}},
    {"setup":{"attachment":"bar","unilateral":false,"straps":"no"}},
    {"setup":{"attachment":"bar","unilateral":false,"unknown":true}}
  ]') union all select jsonb_build_object('note',repeat('x',241))
      union all select jsonb_build_object('setup',jsonb_build_object('attachment',repeat('x',33),'unilateral',false)) loop
    begin
      update public.workout_data set logs=jsonb_set(original,key_path,jsonb_build_array(plain_row || invalid)) where user_id=owner_id;
      raise exception 'Accepted invalid warm-up %',invalid;
    exception when check_violation then null;
    end;
  end loop;
  begin
    update public.workout_data set logs=jsonb_set(original,key_path,
      (select jsonb_agg(plain_row) from generate_series(1,13))) where user_id=owner_id;
    raise exception 'Accepted more than 12 warm-ups';
  exception when check_violation then null;
  end;
  -- The plan and workout triggers share a validator. Omission still means
  -- keep the previous count, while zero explicitly turns warm-ups off.
  insert into public.workout_plans(user_id,plan) values (owner_id,'{"workouts":{"Pull":[{"name":"Row","warmupSets":12}]}}');
  update public.workout_plans set plan='{"workouts":{"Pull":[{"name":"Row"}]}}' where user_id=owner_id returning plan into saved;
  assert saved #> '{workouts,Pull,0,warmupSets}' = '12';
  update public.workout_plans set plan='{"workouts":{"Pull":[{"name":"Row","warmupSets":0}]}}' where user_id=owner_id returning plan into saved;
  assert saved #> '{workouts,Pull,0,warmupSets}' = '0';
  begin
    update public.workout_plans set plan='{"workouts":{"Pull":[{"name":"Row","warmupSets":13}]}}' where user_id=owner_id;
    raise exception 'Accepted warm-up count over 12';
  exception when check_violation then null;
  end;
end $test$;
rollback;
