-- Preview. Friend acceptances go to the requester. A positive RSVP goes
-- to the host only when the person was explicitly invited to that date.
create table if not exists public.acceptance_push_queue (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.friend_requests(id) on delete cascade,
  date_id uuid,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid not null references public.chat_push_devices(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  attempts integer not null default 0,
  check ((request_id is null) <> (date_id is null)),
  check (sender_id <> recipient_id),
  foreign key(date_id,sender_id) references public.gym_date_invites(date_id,user_id) on delete cascade,
  foreign key(date_id,sender_id) references public.gym_date_rsvps(date_id,user_id) on delete cascade,
  unique(request_id,device_id),
  unique(date_id,sender_id,device_id)
);
alter table public.acceptance_push_queue enable row level security;
revoke all on public.acceptance_push_queue from public,anon,authenticated;
grant select,update on public.acceptance_push_queue to service_role;
create index if not exists acceptance_push_device on public.acceptance_push_queue(device_id);
create index if not exists acceptance_push_recipient on public.acceptance_push_queue(recipient_id);
create index if not exists acceptance_push_sender on public.acceptance_push_queue(sender_id);
create index if not exists acceptance_push_ready on public.acceptance_push_queue(created_at)
  where delivered_at is null and attempts<5;

-- Keep the first response independent of delivery retries and opt-ins. A
-- removed then re-created reply must not send a second alert. Seed existing
-- positive replies without notifying anyone. The date owns these markers.
create table if not exists private.gym_invitation_acceptances (
  date_id uuid not null references public.gym_dates(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key(date_id,user_id)
);
create index if not exists gym_invitation_acceptances_user on private.gym_invitation_acceptances(user_id);
alter table private.gym_invitation_acceptances enable row level security;
revoke all on private.gym_invitation_acceptances from public,anon,authenticated;
insert into private.gym_invitation_acceptances(date_id,user_id)
  select i.date_id,i.user_id from public.gym_date_invites i
  join public.gym_date_rsvps r using(date_id,user_id)
  where r.status in ('going','late') on conflict do nothing;

create or replace function private.queue_acceptance_push() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  req uuid;
  event_id uuid;
  actor uuid;
  destination uuid;
  event_time timestamptz := clock_timestamp();
begin
  if tg_table_name='friend_requests' then
    req := new.id;
    actor := new.target_id;
    destination := new.requester_id;
  else
    event_id := new.date_id;
    actor := new.user_id;
    if new.status not in ('going','late') then
      delete from public.acceptance_push_queue
        where date_id=event_id and sender_id=actor and delivered_at is null;
      return null;
    end if;
    if tg_op='UPDATE' and old.status in ('going','late') then return null; end if;
    select g.host_id into destination
      from public.gym_dates g join public.gym_date_invites i on i.date_id=g.id
      where g.id=event_id and i.user_id=actor and g.host_id<>actor
        and g.cancelled_at is null and g.starts_at+make_interval(mins=>g.duration_min)>event_time;
    if not found then return null; end if;
    insert into private.gym_invitation_acceptances(date_id,user_id)
      values(event_id,actor) on conflict do nothing;
    -- Check-in can set status to going automatically. Remember that response
    -- without sending the host an RSVP notification.
    if not found or new.checked_in_at is not null then return null; end if;
  end if;

  insert into public.acceptance_push_queue(request_id,date_id,sender_id,recipient_id,device_id,created_at)
    select req,event_id,actor,destination,d.id,event_time
      from public.chat_push_devices d join public.chat_push_settings s on s.user_id=d.user_id
      where d.user_id=destination and d.preview and d.updated_at>event_time-interval '90 days'
        and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)
        and ((req is not null and d.request_alerts and s.request_alerts)
          or (event_id is not null and d.date_alerts_since<=event_time and s.date_alerts))
    on conflict do nothing;
  if found then perform private.kick_chat_push(); end if;
  return null;
exception when others then
  return null; -- Notification downtime must not prevent a friendship or RSVP.
end $$;
revoke all on function private.queue_acceptance_push() from public,anon,authenticated;
drop trigger if exists queue_friend_acceptance on public.friend_requests;
create trigger queue_friend_acceptance after update on public.friend_requests
  for each row when (old.status='pending' and new.status='accepted')
  execute function private.queue_acceptance_push();
drop trigger if exists queue_invitation_acceptance on public.gym_date_rsvps;
create trigger queue_invitation_acceptance after insert or update on public.gym_date_rsvps
  for each row execute function private.queue_acceptance_push();

-- A device may move to another account. Discard its old pending jobs even
-- if the owner switches back before a retry. The legacy registration helper
-- temporarily clears Preview flags on every same-owner token refresh.
create or replace function private.discard_acceptance_pushes() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='chat_push_settings' then
    delete from public.acceptance_push_queue q where q.recipient_id=old.user_id and q.delivered_at is null
      and ((q.request_id is not null and not new.request_alerts)
        or (q.date_id is not null and not new.date_alerts));
  else
    delete from public.acceptance_push_queue q where q.device_id=old.id and q.delivered_at is null
      and (old.user_id<>new.user_id or (q.request_id is not null and not new.request_alerts)
        or (q.date_id is not null and new.date_alerts_since is null));
  end if;
  return new;
end $$;
revoke all on function private.discard_acceptance_pushes() from public,anon,authenticated;
drop trigger if exists discard_acceptance_pushes on public.chat_push_settings;
create trigger discard_acceptance_pushes after update on public.chat_push_settings
  for each row when ((old.request_alerts and not new.request_alerts) or (old.date_alerts and not new.date_alerts))
  execute function private.discard_acceptance_pushes();
drop trigger if exists discard_acceptance_pushes on public.chat_push_devices;
create trigger discard_acceptance_pushes after update on public.chat_push_devices
  for each row when (old.user_id<>new.user_id or (new.preview and (not new.request_alerts or new.date_alerts_since is null)))
  execute function private.discard_acceptance_pushes();

-- Claim and photo lookup use the same permission checks. Each invitation
-- requires the original invite, a current positive reply and a live friendship.
create or replace view private.eligible_acceptance_pushes as
  select q.id,q.request_id,q.date_id,q.sender_id,q.recipient_id,q.device_id,
    d.token,q.claimed_at,p.username::text,p.display_name::text,p.public_profile
  from public.acceptance_push_queue q
  join public.chat_push_devices d on d.id=q.device_id and d.user_id=q.recipient_id
  join public.chat_push_settings s on s.user_id=q.recipient_id
  join public.profiles p on p.id=q.sender_id
  join auth.users actor on actor.id=q.sender_id
  join auth.users destination on destination.id=q.recipient_id
  where q.created_at>statement_timestamp()-interval '1 day'
    and d.preview and d.updated_at>statement_timestamp()-interval '90 days'
    and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)
    and not private.blocked_between(q.sender_id,q.recipient_id)
    and not coalesce(actor.banned_until>statement_timestamp(),false)
    and not coalesce(destination.banned_until>statement_timestamp(),false)
    and (
      (q.request_id is not null and d.request_alerts and s.request_alerts and exists(
        select from public.friend_requests f where f.id=q.request_id and f.status='accepted'
          and f.requester_id=q.recipient_id and f.target_id=q.sender_id))
      or (q.date_id is not null and d.date_alerts_since<=q.created_at and s.date_alerts and exists(
        select from public.gym_dates g
        join public.gym_date_invites i on i.date_id=g.id and i.user_id=q.sender_id
        join public.gym_date_rsvps r on r.date_id=g.id and r.user_id=i.user_id
        where g.id=q.date_id and g.host_id=q.recipient_id and r.status in ('going','late')
          and g.cancelled_at is null and g.starts_at+make_interval(mins=>g.duration_min)>statement_timestamp())
        and exists(select from public.friend_requests f where f.status='accepted'
          and ((f.requester_id=q.recipient_id and f.target_id=q.sender_id)
            or (f.requester_id=q.sender_id and f.target_id=q.recipient_id))))
    );
revoke all on private.eligible_acceptance_pushes from public,anon,authenticated;

create or replace function public.claim_acceptance_pushes(batch_size integer default 20)
returns table(id uuid,request_id uuid,date_id uuid,sender_id uuid,recipient_id uuid,device_id uuid,
  token text,username text,display_name text,public_profile boolean)
language sql security definer set search_path='' as $$
  with candidates as (
    select q.id from public.acceptance_push_queue q
    where q.delivered_at is null and q.attempts<5 and q.created_at>statement_timestamp()-interval '1 day'
      and (q.claimed_at is null or q.claimed_at<statement_timestamp()-interval '2 minutes')
    order by q.created_at,q.id limit greatest(1,least(coalesce(batch_size,20),20)) for update skip locked
  ), eligible as (
    select e.* from candidates c join private.eligible_acceptance_pushes e on e.id=c.id
  ), claimed as (
    update public.acceptance_push_queue q set claimed_at=statement_timestamp(),attempts=q.attempts+1,
      delivered_at=case when e.id is null then statement_timestamp() end
    from candidates c left join eligible e on e.id=c.id
    where q.id=c.id returning q.id
  )
  select e.id,e.request_id,e.date_id,e.sender_id,e.recipient_id,e.device_id,
    e.token,e.username,e.display_name,e.public_profile
  from claimed c join eligible e on e.id=c.id;
$$;
revoke all on function public.claim_acceptance_pushes(integer) from public,anon,authenticated;
grant execute on function public.claim_acceptance_pushes(integer) to service_role;

create or replace function public.preview_acceptance_push_photo(
  sender uuid, recipient uuid, installation uuid, acceptance uuid
) returns text language sql stable security definer set search_path='' as $$
  select pic.image_data from private.eligible_acceptance_pushes e
  join public.profile_pictures pic on pic.user_id=e.sender_id
  where e.id=acceptance and e.sender_id=sender and e.recipient_id=recipient and e.device_id=installation
    -- Delivery can be acknowledged before the phone downloads the picture.
    and e.claimed_at>=statement_timestamp()-interval '20 minutes';
$$;
revoke all on function public.preview_acceptance_push_photo(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.preview_acceptance_push_photo(uuid,uuid,uuid,uuid) to service_role;

create or replace function private.kick_chat_push() returns void
language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; begin
  if not exists(select 1 from public.chat_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.announcement_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.friend_request_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.acceptance_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.gym_date_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes')) then return; end if;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='gym_chat_push_url' limit 1;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gym_chat_push_key' limit 1;
  if endpoint is null or secret is null then return; end if;
  perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-gym-push-key',secret),body:='{}'::jsonb,timeout_milliseconds:=5000);
exception when others then
  return;
end $$;
revoke all on function private.kick_chat_push() from public, anon, authenticated;

create or replace function private.maintain_chat_push() returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.chat_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.announcement_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.gym_date_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.friend_request_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.acceptance_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.chat_push_devices where updated_at<clock_timestamp()-interval '90 days';
  perform private.kick_chat_push();
end $$;
revoke all on function private.maintain_chat_push() from public, anon, authenticated;
notify pgrst, 'reload schema';
