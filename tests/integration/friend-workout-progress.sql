-- Local integration test. Run with psql -v ON_ERROR_STOP=1 against a
-- disposable database with the Preview migrations. No fixtures survive.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users(id, raw_user_meta_data)
select id, '{"age_confirmed":true}'::jsonb
from (values
 ('70c38e76-ee2b-4da9-b01c-2aaee4190001'::uuid),
 ('70c38e76-ee2b-4da9-b01c-2aaee4190002'::uuid),
 ('70c38e76-ee2b-4da9-b01c-2aaee4190003'::uuid),
 ('70c38e76-ee2b-4da9-b01c-2aaee4190004'::uuid)
) as users(id);
update public.profiles set public_profile = true where id = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
insert into public.friend_requests(requester_id, target_id, status) values
 ('70c38e76-ee2b-4da9-b01c-2aaee4190002','70c38e76-ee2b-4da9-b01c-2aaee4190001','accepted'),
 ('70c38e76-ee2b-4da9-b01c-2aaee4190001','70c38e76-ee2b-4da9-b01c-2aaee4190003','pending');

do $$
begin
  assert not has_function_privilege('anon','public.touch_workout_progress(text,boolean,boolean,jsonb)','execute');
  assert not has_function_privilege('anon','public.friend_workout_progress(uuid,text)','execute');
  assert not has_function_privilege('authenticated','private.save_member_activity(text,boolean,jsonb)','execute');
  assert not has_table_privilege('authenticated','private.member_activity','select');
  assert not has_table_privilege('authenticated','private.member_activity','update');
end $$;

create function pg_temp.read_progress() returns jsonb language sql as $$
  select progress from public.friend_workout_progress('70c38e76-ee2b-4da9-b01c-2aaee4190001','Pull');
$$;
set local role authenticated;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
do $$
declare
  item jsonb := '{"name":"Row","done":1,"total":3}';
  payload jsonb := jsonb_build_array(item);
  bad jsonb;
begin
  perform public.touch_activity('Pull', true);
  assert pg_temp.read_progress() is null, 'Presence must never imply consent';
  assert public.touch_workout_progress('Pull',true,false,payload) is false;
  assert public.touch_workout_progress('Pull',true,null,payload) is false;
  assert public.touch_workout_progress('',true,true,payload) is false;
  assert public.touch_workout_progress(repeat('W',101),true,true,payload) is false;
  assert public.touch_workout_progress('Pull',true,true,payload);
  assert pg_temp.read_progress() = payload;
  assert public.touch_workout_progress('Pull',true,false,payload) is false;
  assert pg_temp.read_progress() is null, 'Withdrawal left stale details';

  for bad in select * from unnest(array[
    null::jsonb, 'null', '[]', '{}', '[null]', '[3]', '[{}]',
    '[{"name":"Row","done":0}]',
    jsonb_build_array(item || '{"name":" "}'::jsonb),
    jsonb_build_array(item || jsonb_build_object('name', repeat('x',81))),
    jsonb_build_array(item || '{"name":true}'::jsonb),
    jsonb_build_array(item || '{"done":"1"}'::jsonb),
    jsonb_build_array(item || '{"done":null}'::jsonb),
    jsonb_build_array(item || '{"done":4}'::jsonb),
    jsonb_build_array(item || '{"done":-1}'::jsonb),
    jsonb_build_array(item || '{"total":201}'::jsonb),
    jsonb_build_array(item || '{"total":1.5}'::jsonb),
    jsonb_build_array(item || '{"note":"private"}'::jsonb),
    jsonb_build_array(item, item || '{"w":20,"r":8}'::jsonb),
    (select jsonb_agg(item) from generate_series(1,81))
  ]) loop
    assert public.touch_workout_progress('Pull',true,true,bad) is false, 'Invalid progress accepted';
    assert pg_temp.read_progress() is null;
  end loop;

  assert public.touch_workout_progress('Pull',true,true,
    (select jsonb_agg(jsonb_build_object('name',repeat('X',80),'done',200,'total',200)) from generate_series(1,80)));
  assert jsonb_array_length(pg_temp.read_progress()) = 80;
  perform public.touch_activity('Pull');
  assert pg_temp.read_progress() is null, 'Legacy heartbeat kept details';
  assert public.touch_workout_progress('Pull',true,true,payload);
  perform public.touch_activity('Legs',true);
  assert pg_temp.read_progress() is null;
  perform public.touch_activity('Pull',true);
  assert pg_temp.read_progress() is null, 'Reusing a routine restored prior details';
  assert public.touch_workout_progress('Pull',true,true,payload);
  perform public.touch_activity(null,true);
  assert pg_temp.read_progress() is null, 'Workout finish kept details';
  assert public.touch_workout_progress('Pull',true,true,payload);
  perform public.set_activity_sharing(false);
  assert public.touch_workout_progress('Pull',true,true,payload) is false;
  assert pg_temp.read_progress() is null;
  perform public.set_activity_sharing(true);
  assert pg_temp.read_progress() is null, 'Re-enabling presence restored stale progress';
  assert public.touch_workout_progress('Pull',true,true,payload);
end $$;

-- Sharing is tied to the exact active workout and checked on each read.
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190002';
do $$
begin
  assert pg_temp.read_progress() = '[{"name":"Row","done":1,"total":3}]'::jsonb;
  assert not exists (select from public.friend_workout_progress('70c38e76-ee2b-4da9-b01c-2aaee4190001','Legs'));
  assert not exists (select from public.friend_workout_progress('70c38e76-ee2b-4da9-b01c-2aaee4190002','Pull'));
end $$;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190003';
do $$ begin assert pg_temp.read_progress() is null, 'Pending friend saw progress'; end $$;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190004';
do $$ begin assert pg_temp.read_progress() is null, 'Public profile exposed progress to a stranger'; end $$;

reset role;
update private.member_activity set seen_at = statement_timestamp() - interval '19 seconds'
  where user_id = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
set local role authenticated;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190002';
do $$ begin assert pg_temp.read_progress() is null, 'Expired visible heartbeat'; end $$;

set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
select public.touch_workout_progress('Pull',false,true,'[{"name":"Row","done":2,"total":3}]');
reset role;
update private.member_activity set seen_at = statement_timestamp() - interval '91 seconds'
  where user_id = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
set local role authenticated;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190002';
do $$
begin
  assert exists (select from public.friend_activity() where user_id = '70c38e76-ee2b-4da9-b01c-2aaee4190001' and workout = 'Pull');
  assert pg_temp.read_progress() is null, 'Background presence extended detailed access';
end $$;

set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
select public.touch_workout_progress('Pull',false,true,'[{"name":"Row","done":3,"total":3}]');
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190002';
do $$ begin assert pg_temp.read_progress() is not null, 'Fresh background heartbeat'; end $$;
reset role;
delete from public.friend_requests where requester_id = '70c38e76-ee2b-4da9-b01c-2aaee4190002'
  and target_id = '70c38e76-ee2b-4da9-b01c-2aaee4190001';
set local role authenticated;
do $$ begin assert pg_temp.read_progress() is null, 'Removed friend retained access'; end $$;
reset role;
update public.friend_requests set status = 'accepted' where requester_id = '70c38e76-ee2b-4da9-b01c-2aaee4190001'
  and target_id = '70c38e76-ee2b-4da9-b01c-2aaee4190003';
set local role authenticated;
set local request.jwt.claim.sub = '70c38e76-ee2b-4da9-b01c-2aaee4190003';
do $$ begin assert pg_temp.read_progress() is not null, 'Accepted in opposite direction'; end $$;
reset role;
insert into public.friend_blocks(blocker_id,blocked_id)
  values ('70c38e76-ee2b-4da9-b01c-2aaee4190001','70c38e76-ee2b-4da9-b01c-2aaee4190003');
set local role authenticated;
do $$ begin assert pg_temp.read_progress() is null, 'Blocked friend retained access'; end $$;
rollback;
