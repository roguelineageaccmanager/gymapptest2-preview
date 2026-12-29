-- Run psql -v ON_ERROR_STOP=1 against disposable Preview migrations only.
begin;
set local plpgsql.check_asserts=on;
set local time zone 'UTC';

insert into auth.users(id,raw_user_meta_data)
select id,'{"age_confirmed":true}'::jsonb from (values
  ('b6fc99f0-dfdc-4479-a81b-db415ed10001'::uuid),
  ('b6fc99f0-dfdc-4479-a81b-db415ed10002'::uuid),
  ('b6fc99f0-dfdc-4479-a81b-db415ed10003'::uuid)
) as users(id);
set local request.jwt.claim.sub='b6fc99f0-dfdc-4479-a81b-db415ed10001';
set local role authenticated;
select public.register_preview_push('b6fc99f0-dfdc-4479-a81b-db415ed10011','wp1_'||repeat('a',32),repeat('a',64),true,true);
select public.register_preview_push('b6fc99f0-dfdc-4479-a81b-db415ed10012','wp1_'||repeat('b',32),repeat('b',64),true,false);
select public.register_chat_push('b6fc99f0-dfdc-4479-a81b-db415ed10013',repeat('c',32),repeat('c',64));
reset role;
do $$
declare
  host uuid := 'b6fc99f0-dfdc-4479-a81b-db415ed10001';
  guest uuid := 'b6fc99f0-dfdc-4479-a81b-db415ed10002';
  other_guest uuid := 'b6fc99f0-dfdc-4479-a81b-db415ed10003';
  phone uuid := 'b6fc99f0-dfdc-4479-a81b-db415ed10011';
  tablet uuid := 'b6fc99f0-dfdc-4479-a81b-db415ed10012';
  jpeg text := 'data:image/jpeg;base64,/9j/2Q==';
  req uuid;
  event_id uuid;
  delivery uuid;
  result record;
begin
  assert not has_table_privilege('authenticated','public.acceptance_push_queue','select');
  assert not has_table_privilege('authenticated','public.acceptance_push_queue','update');
  assert not has_table_privilege('authenticated','private.eligible_acceptance_pushes','select');
  assert not has_function_privilege('anon','public.claim_acceptance_pushes(integer)','execute');
  assert not has_function_privilege('authenticated','public.claim_acceptance_pushes(integer)','execute');
  assert not has_function_privilege('authenticated','public.preview_acceptance_push_photo(uuid,uuid,uuid,uuid)','execute');
  assert has_function_privilege('service_role','public.claim_acceptance_pushes(integer)','execute');
  assert has_function_privilege('service_role','public.preview_acceptance_push_photo(uuid,uuid,uuid,uuid)','execute');
  assert has_table_privilege('service_role','public.acceptance_push_queue','update');
  insert into public.profile_pictures(user_id,image_data) values(guest,jpeg);
  insert into public.friend_requests(requester_id,target_id,status) values(host,other_guest,'accepted');
  insert into public.friend_requests(requester_id,target_id,status) values(host,guest,'pending') returning id into req;
  assert not exists(select from public.claim_acceptance_pushes()), 'only pending to accepted';
  update public.friend_requests set status='accepted' where id=req;
  assert (select count(*)=2 from public.acceptance_push_queue where request_id=req);
  select q.id into delivery from public.acceptance_push_queue q where request_id=req and device_id=phone;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'must claim first';
  assert (select count(*)=2 and bool_and(sender_id=guest and recipient_id=host and request_id=req
    and date_id is null and device_id in (phone,tablet)) from public.claim_acceptance_pushes()), 'requester only';
  assert not exists(select from public.claim_acceptance_pushes()), 'no retry while leased';
  assert public.preview_acceptance_push_photo(guest,host,tablet,delivery) is null;
  assert public.preview_acceptance_push_photo(other_guest,host,phone,delivery) is null;
  assert public.preview_acceptance_push_photo(guest,other_guest,phone,delivery) is null;
  update public.acceptance_push_queue set delivered_at=now(),claimed_at=now()-interval '10 minutes' where id=delivery;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery)=jpeg, 'photo after acknowledgement';
  update public.acceptance_push_queue set claimed_at=now()-interval '21 minutes' where id=delivery;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'expired photo';
  update public.acceptance_push_queue set claimed_at=now()-interval '3 minutes' where device_id=tablet;
  assert (select device_id=tablet from public.claim_acceptance_pushes()), 'only retry unacknowledged device';
  update public.acceptance_push_queue set delivered_at=now() where device_id=tablet;

  -- Uninvited drop-ins and the host's automatic RSVP do not count.
  insert into public.gym_dates(host_id,starts_at,gym) values(host,now(),'Public') returning id into event_id;
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'going');
  assert not exists(select from public.acceptance_push_queue where date_id=event_id);

  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(host,now(),'Invited',true) returning id into event_id;
  insert into public.gym_date_invites(date_id,user_id) values(event_id,guest),(event_id,other_guest);
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'maybe');
  assert not exists(select from public.acceptance_push_queue where date_id=event_id);
  update public.gym_date_rsvps set status='late' where date_id=event_id and user_id=guest;
  select * into strict result from public.claim_acceptance_pushes();
  assert result.sender_id=guest and result.recipient_id=host and result.device_id=phone
    and result.request_id is null and result.date_id=event_id, 'date opt-in only';
  delivery := result.id;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery)=jpeg;
  update public.acceptance_push_queue set delivered_at=now() where id=delivery;
  update public.gym_date_rsvps set status='going' where date_id=event_id and user_id=guest;
  update public.gym_date_rsvps set checked_in_at=now() where date_id=event_id and user_id=guest;
  update public.gym_date_rsvps set status='no' where date_id=event_id and user_id=guest;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'RSVP withdrawn';
  update public.gym_date_rsvps set status='going' where date_id=event_id and user_id=guest;
  assert not exists(select from public.claim_acceptance_pushes()), 'no duplicate for repeated replies';
  delete from public.gym_date_rsvps where date_id=event_id and user_id=guest;
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'going');
  assert not exists(select from public.acceptance_push_queue where date_id=event_id), 'deleted then rejoined';
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,other_guest,'maybe');
  update public.gym_date_rsvps set checked_in_at=now() where date_id=event_id and user_id=other_guest;
  assert (select status='going' from public.gym_date_rsvps where date_id=event_id and user_id=other_guest);
  assert not exists(select from public.acceptance_push_queue where date_id=event_id), 'first check-in';
  update public.gym_date_rsvps set status='no' where date_id=event_id and user_id=other_guest;
  update public.gym_date_rsvps set status='late' where date_id=event_id and user_id=other_guest;
  assert not exists(select from public.acceptance_push_queue where date_id=event_id), 'check-in counts as first';
  assert (select count(*)=2 from private.gym_invitation_acceptances where date_id=event_id);

  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(host,now(),'Removed',true) returning id into event_id;
  insert into public.gym_date_invites(date_id,user_id) values(event_id,guest);
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'going');
  select id into strict delivery from public.claim_acceptance_pushes();
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery)=jpeg;
  delete from public.gym_date_invites where date_id=event_id and user_id=guest;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'invite revoked';
  assert not exists(select from public.acceptance_push_queue where date_id=event_id);

  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(host,now(),'Cancelled',true) returning id into event_id;
  insert into public.gym_date_invites(date_id,user_id) values(event_id,guest);
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'late');
  assert exists(select from public.acceptance_push_queue where date_id=event_id);
  update public.gym_dates set cancelled_at=now() where id=event_id;
  assert not exists(select from public.claim_acceptance_pushes()), 'cancelled';
  update public.acceptance_push_queue set created_at=now()-interval '3 days' where date_id=event_id;
  assert found, 'cancelled job exists until pruning';
  perform private.maintain_chat_push();
  assert not exists(select from public.acceptance_push_queue where date_id=event_id), 'prune expired jobs';

  -- Delivery and picture access both re-evaluate the live account state.
  insert into public.gym_dates(host_id,starts_at,gym,invite_only) values(host,now(),'Gated',true) returning id into event_id;
  insert into public.gym_date_invites(date_id,user_id) values(event_id,guest);
  insert into public.gym_date_rsvps(date_id,user_id,status) values(event_id,guest,'going');
  select id into strict delivery from public.claim_acceptance_pushes();
  update auth.users set banned_until=now()+interval '1 day' where id=guest;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'banned sender';
  update auth.users set banned_until=null where id=guest;
  update public.chat_push_settings set quiet_start=to_char(statement_timestamp()-interval '1 minute','HH24:MI'),
    quiet_end=to_char(statement_timestamp()+interval '1 minute','HH24:MI') where user_id=host;
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery) is null, 'quiet hours';
  update public.chat_push_settings set quiet_start='',quiet_end='' where user_id=host;
  perform public.register_preview_push(phone,'wp1_'||repeat('d',32),repeat('a',64),true,true);
  assert public.preview_acceptance_push_photo(guest,host,phone,delivery)=jpeg, 'rotation preserves valid jobs';
  perform public.register_preview_push(phone,'wp1_'||repeat('d',32),repeat('a',64),true,false);
  assert not exists(select from public.acceptance_push_queue where id=delivery), 'date opt-out';

  delete from public.friend_requests where id=req;
  insert into public.friend_requests(requester_id,target_id,status) values(host,guest,'pending') returning id into req;
  update public.friend_requests set status='accepted' where id=req;
  perform set_config('request.jwt.claim.sub',other_guest::text,true);
  perform public.register_preview_push(phone,'wp1_'||repeat('d',32),repeat('a',64),true,true);
  select * into strict result from public.claim_acceptance_pushes();
  assert result.device_id=tablet and result.recipient_id=host, 'no delivery to reassigned device';
  insert into public.friend_blocks(blocker_id,blocked_id) values(host,guest);
  assert public.preview_acceptance_push_photo(guest,host,tablet,result.id) is null, 'blocked';
  assert not exists(select from public.acceptance_push_queue where request_id=req), 'friendship revoked';
end $$;
rollback;
