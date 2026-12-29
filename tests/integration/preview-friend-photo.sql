-- Disposable fixtures only. The transaction rolls back queued work as well.
begin;
set local plpgsql.check_asserts=on;
do $check$
declare
  host uuid := gen_random_uuid();
  viewer uuid := gen_random_uuid();
  phone uuid := gen_random_uuid();
  meeting uuid := gen_random_uuid();
  picture text := 'data:image/jpeg;base64,/9j/2Q==';
begin
  assert not has_function_privilege('anon','public.preview_friend_push_photo(uuid,uuid,uuid,uuid)','execute');
  assert not has_function_privilege('authenticated','public.preview_friend_push_photo(uuid,uuid,uuid,uuid)','execute');
  assert has_function_privilege('service_role','public.preview_friend_push_photo(uuid,uuid,uuid,uuid)','execute');
  insert into auth.users(id,raw_user_meta_data) values
    (host,'{"age_confirmed":true}'::jsonb),(viewer,'{"age_confirmed":true}'::jsonb);
  update public.profiles set public_profile=false where id in (host,viewer);
  insert into public.profile_pictures(user_id,image_data) values (host,picture);
  perform set_config('request.jwt.claim.sub',viewer::text,true);
  perform public.register_preview_push(phone,'wp1_'||gen_random_uuid()::text,repeat('a',64),false,true,false);
  insert into public.gym_dates(id,host_id,starts_at,gym,invite_only) values
    (meeting,host,now()+interval '1 hour','Test gym',true);
  insert into public.gym_date_invites(date_id,user_id) values (meeting,viewer);
  insert into public.friend_requests(requester_id,target_id,status) values(host,viewer,'pending');
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) is null, 'pending';
  update public.friend_requests set status='accepted' where requester_id=host and target_id=viewer;
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) = picture, 'accepted';
  assert public.preview_friend_push_photo(host,viewer,gen_random_uuid(),meeting) is null, 'wrong device';
  assert public.preview_friend_push_photo(host,viewer,phone,gen_random_uuid()) is null, 'wrong date';
  update public.chat_push_devices set date_alerts_since=null where id=phone;
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) is null, 'opt out';
  update public.chat_push_devices set date_alerts_since=now()-interval '1 hour' where id=phone;
  delete from public.friend_requests where requester_id=host and target_id=viewer;
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) is null, 'removed';
  insert into public.friend_requests(requester_id,target_id,status) values(viewer,host,'accepted');
  insert into public.gym_date_invites(date_id,user_id) values (meeting,viewer) on conflict do nothing;
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) = picture, 'accepted reverse';
  insert into public.friend_blocks(blocker_id,blocked_id) values(host,viewer);
  assert public.preview_friend_push_photo(host,viewer,phone,meeting) is null, 'blocked';
end $check$;
rollback;
