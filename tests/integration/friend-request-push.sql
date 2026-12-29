-- Disposable Preview database only. Run psql -v ON_ERROR_STOP=1 after migrations.
begin;
set local plpgsql.check_asserts=on;
set local time zone 'UTC';

insert into auth.users(id,raw_user_meta_data)
select id,'{"age_confirmed":true}'::jsonb from (values
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0001'::uuid),
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0002'::uuid),
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0003'::uuid)
) as users(id);

do $$
begin
  assert not has_function_privilege('anon','public.register_preview_push(uuid,text,text,boolean,boolean,boolean,text,text,text)','execute');
  assert not has_function_privilege('authenticated','public.claim_friend_request_pushes(integer)','execute');
  assert has_function_privilege('service_role','public.claim_friend_request_pushes(integer)','execute');
  assert not has_table_privilege('anon','public.friend_request_push_queue','select');
  assert not has_table_privilege('authenticated','public.friend_request_push_queue','select');
  assert not has_table_privilege('authenticated','public.friend_request_push_queue','insert');
  assert not private.push_is_quiet('09:00','09:00','UTC');
  assert private.push_is_quiet(to_char(statement_timestamp()-interval '1 minute','HH24:MI'),
    to_char(statement_timestamp()+interval '1 minute','HH24:MI'),'UTC');
end $$;

-- Pending before opt-in. The new device should never get old requests.
insert into public.friend_requests(requester_id,target_id,status) values
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0003','517f68ad-9a7d-417d-9f7d-fe4260ce0002','pending');
set local request.jwt.claim.sub='517f68ad-9a7d-417d-9f7d-fe4260ce0002';
set local role authenticated;
select public.register_preview_push('517f68ad-9a7d-417d-9f7d-fe4260ce0011','wp1_'||repeat('a',32),repeat('a',64),true,false,false);
select public.register_preview_push('517f68ad-9a7d-417d-9f7d-fe4260ce0012','wp1_'||repeat('b',32),repeat('b',64),true);
select public.register_preview_push('517f68ad-9a7d-417d-9f7d-fe4260ce0013','wp1_'||repeat('c',32),repeat('c',64),null);
select public.register_chat_push('517f68ad-9a7d-417d-9f7d-fe4260ce0014',repeat('d',32),repeat('d',64));
reset role;

do $$
declare
  sender uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0001';
  recipient uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0002';
  first_device uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0011';
  second_device uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0012';
  request uuid;
begin
  assert (select request_alerts and not date_alerts and not update_alerts
    from public.chat_push_settings where user_id=recipient);
  assert not exists(select from public.claim_friend_request_pushes()), 'backfill';
  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  assert (select count(*)=2 from public.friend_request_push_queue where request_id=request), 'opt-in isolation';
  perform public.register_preview_push(first_device,'wp1_'||repeat('e',32),repeat('a',64),true);
  assert (select count(*)=2 and bool_and(recipient_id=recipient and sender_id=sender and request_id=request
    and device_id in (first_device,second_device)) from public.claim_friend_request_pushes()), 'delivery identity';
  assert not exists(select from public.claim_friend_request_pushes()), 'duplicate during lease';
  update public.friend_request_push_queue set delivered_at=now() where device_id=first_device;
  update public.friend_request_push_queue set claimed_at=now()-interval '5 minutes' where device_id=second_device;
  assert (select device_id=second_device from public.claim_friend_request_pushes()), 'retry isolation';
  update public.friend_requests set status='accepted' where id=request;
  update public.friend_request_push_queue set claimed_at=now()-interval '5 minutes' where device_id=second_device;
  assert not exists(select from public.claim_friend_request_pushes()), 'accepted';
  delete from public.friend_requests where id=request;
  assert not exists(select from public.friend_request_push_queue where request_id=request), 'cancelled';

  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  update auth.users set banned_until=now()+interval '1 day' where id=sender;
  assert not exists(select from public.claim_friend_request_pushes()), 'banned';
  update auth.users set banned_until=null where id=sender;
  delete from public.friend_requests where id=request;

  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  insert into public.friend_blocks(blocker_id,blocked_id) values(recipient,sender);
  assert not exists(select from public.claim_friend_request_pushes()), 'blocked';
  delete from public.friend_blocks where blocker_id=recipient and blocked_id=sender;

  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  perform public.register_preview_push(first_device,'wp1_'||repeat('e',32),repeat('a',64),false);
  assert not exists(select from public.friend_request_push_queue where request_id=request and device_id=first_device), 'opt-out';
  assert (select device_id=second_device from public.claim_friend_request_pushes()), 'other phone stayed on';
  update public.chat_push_settings set request_alerts=false where user_id=recipient;
  assert not exists(select from public.friend_request_push_queue where request_id=request), 'account opt-out';
  delete from public.friend_requests where id=request;
  perform public.register_preview_push(first_device,'wp1_'||repeat('e',32),repeat('a',64),true,true,true,
    to_char(statement_timestamp()-interval '1 minute','HH24:MI'),
    to_char(statement_timestamp()+interval '1 minute','HH24:MI'),'UTC');
  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  assert not exists(select from public.friend_request_push_queue where request_id=request), 'quiet hours';
  delete from public.friend_requests where id=request;

  perform public.register_preview_push(first_device,'wp1_'||repeat('e',32),repeat('a',64),true);
  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'pending') returning id into request;
  perform set_config('request.jwt.claim.sub',sender::text,true);
  perform public.register_preview_push(first_device,'wp1_'||repeat('e',32),repeat('a',64),true);
  assert (select device_id=second_device from public.claim_friend_request_pushes()), 'device reassigned';
  assert not exists(select from public.friend_request_push_queue where request_id=request and device_id=first_device);
end $$;

rollback;

-- Date and update jobs use the same installation. Verify their independent
-- opt-in times, same-owner token refresh, and account-wide quiet hours.
begin;
set local plpgsql.check_asserts=on;
set local time zone 'UTC';
insert into auth.users(id,raw_user_meta_data)
select id,'{"age_confirmed":true}'::jsonb from (values
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0001'::uuid),
  ('517f68ad-9a7d-417d-9f7d-fe4260ce0002'::uuid)
) as users(id);
set local request.jwt.claim.sub='517f68ad-9a7d-417d-9f7d-fe4260ce0002';
do $$
declare
  sender uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0001';
  recipient uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0002';
  first_device uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0011';
  second_device uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0012';
  third_device uuid := '517f68ad-9a7d-417d-9f7d-fe4260ce0013';
  date_item uuid;
  post uuid;
begin
  insert into public.friend_requests(requester_id,target_id,status) values(sender,recipient,'accepted');
  perform public.register_preview_push(first_device,'wp1_'||repeat('a',32),repeat('a',64),false,true,false);
  perform public.register_preview_push(second_device,'wp1_'||repeat('b',32),repeat('b',64),false,false,true);
  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(sender,now()+interval '1 hour','Example',true) returning id into date_item;
  insert into public.gym_date_invites(date_id,user_id) values(date_item,recipient);
  insert into public.announcements(author_id,title,version,kind,body) values(sender,'Example','1.2.3','update','Example') returning id into post;
  perform public.register_preview_push(third_device,'wp1_'||repeat('c',32),repeat('c',64),true,true,true);
  perform public.register_preview_push(first_device,'wp1_'||repeat('d',32),repeat('a',64),null,null,null);
  assert (select jsonb_array_length(devices)=1 and devices->0->>'id'=first_device::text and devices->0->>'recipient_id'=recipient::text
    and devices->0->>'preview'='true' and devices->0->>'token'='wp1_'||repeat('d',32)
    from public.claim_gym_date_pushes() where date_id=date_item), 'date selection';
  assert (select jsonb_array_length(devices)=1 and devices->0->>'id'=second_device::text and devices->0->>'recipient_id'=recipient::text
    and devices->0->>'preview'='true' from public.claim_announcement_pushes() where announcement_id=post), 'post selection';
  perform public.register_preview_push(third_device,'wp1_'||repeat('c',32),repeat('c',64),true,true,true,
    to_char(statement_timestamp()-interval '1 minute','HH24:MI'),to_char(statement_timestamp()+interval '1 minute','HH24:MI'),'UTC');
  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(sender,now()+interval '2 hours','Example',false) returning id into date_item;
  insert into public.announcements(author_id,title,version,kind,body) values(sender,'Example','1.2.4','update','Example') returning id into post;
  assert (select jsonb_array_length(devices)=0 from public.claim_gym_date_pushes() where date_id=date_item), 'muted date';
  assert (select jsonb_array_length(devices)=0 from public.claim_announcement_pushes() where announcement_id=post), 'muted updates';
end $$;
rollback;
