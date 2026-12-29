-- Preview notification opt-in. Existing installations stay on their original
-- delivery paths. A request can wake only a device registered by Preview.
alter table public.chat_push_devices
  add column if not exists preview boolean not null default false,
  add column if not exists date_alerts_since timestamptz,
  add column if not exists update_alerts_since timestamptz,
  add column if not exists request_alerts boolean not null default false;
alter table public.chat_push_settings
  add column if not exists request_alerts boolean not null default false,
  add column if not exists quiet_start text not null default '' check (quiet_start = '' or quiet_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists quiet_end text not null default '' check (quiet_end = '' or quiet_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists quiet_zone text not null default 'UTC' check (length(quiet_zone) between 1 and 80);

-- Match the existing reminder controls, including overnight ranges and DST.
create or replace function private.push_is_quiet(start_at text, end_at text, zone text)
returns boolean language plpgsql stable set search_path='' as $$
declare local_time text;
begin
  if coalesce(start_at,'')='' or coalesce(end_at,'')='' or start_at=end_at then return false; end if;
  local_time := to_char(statement_timestamp() at time zone zone, 'HH24:MI');
  if start_at < end_at then return local_time >= start_at and local_time < end_at; end if;
  return local_time >= start_at or local_time < end_at;
exception when invalid_parameter_value then
  return true; -- A malformed zone on one profile must not break the whole batch.
end $$;
revoke all on function private.push_is_quiet(text,text,text) from public,anon,authenticated;

-- The original authenticated registration still checks the installation key
-- and token, including when a phone is reassigned to a new account.
create or replace function private.clear_preview_push_flags() returns trigger
language plpgsql set search_path='' as $$
begin
  new.preview := false;
  new.request_alerts := false;
  new.date_alerts_since := null;
  new.update_alerts_since := null;
  return new;
end $$;
revoke all on function private.clear_preview_push_flags() from public,anon,authenticated;
drop trigger if exists clear_preview_push_flags on public.chat_push_devices;
create trigger clear_preview_push_flags before update of user_id,token on public.chat_push_devices
for each row execute function private.clear_preview_push_flags();

create or replace function public.register_preview_push(
  device_id uuid, device_token text, device_key text, request_alerts boolean,
  date_alerts boolean default null, update_alerts boolean default null,
  quiet_start text default '', quiet_end text default '', quiet_zone text default 'UTC'
) returns void language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid := auth.uid();
  prior public.chat_push_devices%rowtype;
begin
  -- Match the lock order of register_chat_push. Preserve opt-ins only across
  -- refreshes of this same installation by this same account.
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,384));
  select d.* into prior from public.chat_push_devices d
    where d.id=device_id and d.user_id=owner_id and d.preview
      and d.updated_at>clock_timestamp()-interval '90 days' for update;
  perform public.register_chat_push(device_id,device_token,device_key);
  update public.chat_push_devices dev set preview=true, request_alerts=coalesce($4,prior.request_alerts,false),
    date_alerts_since=case when coalesce($5,prior.date_alerts_since is not null)
      then coalesce(prior.date_alerts_since,clock_timestamp()) end,
    update_alerts_since=case when coalesce($6,prior.update_alerts_since is not null)
      then coalesce(prior.update_alerts_since,clock_timestamp()) end
    where dev.id=device_id and dev.user_id=owner_id;
  -- A local opt-out must not disable other installations. Null leaves the
  -- account preference intact. A legacy registration retains its settings.
  insert into public.chat_push_settings as existing(user_id,request_alerts,date_alerts,update_alerts,quiet_start,quiet_end,quiet_zone)
    values(owner_id,coalesce($4,false),coalesce($5,true),coalesce($6,true),$7,$8,$9)
    on conflict(user_id) do update set
      request_alerts=coalesce($4,existing.request_alerts) or (existing.request_alerts and exists(
        select from public.chat_push_devices d where d.user_id=owner_id and d.request_alerts)),
      date_alerts=coalesce($5,existing.date_alerts) or (existing.date_alerts and exists(
        select from public.chat_push_devices d where d.user_id=owner_id and (not d.preview or d.date_alerts_since is not null))),
      update_alerts=coalesce($6,existing.update_alerts) or (existing.update_alerts and exists(
        select from public.chat_push_devices d where d.user_id=owner_id and (not d.preview or d.update_alerts_since is not null))),
      quiet_start=excluded.quiet_start,quiet_end=excluded.quiet_end,quiet_zone=excluded.quiet_zone;
end $$;
revoke all on function public.register_preview_push(uuid,text,text,boolean,boolean,boolean,text,text,text) from public,anon;
grant execute on function public.register_preview_push(uuid,text,text,boolean,boolean,boolean,text,text,text) to authenticated;

-- One independent retry lease per device. No tokens or profile details
-- are copied into the queue. Declining, cancelling, blocking or unregistering
-- drops the corresponding jobs through the foreign keys.
create table if not exists public.friend_request_push_queue (
  request_id uuid not null references public.friend_requests(id) on delete cascade,
  device_id uuid not null references public.chat_push_devices(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  attempts integer not null default 0,
  primary key(request_id,device_id)
);
alter table public.friend_request_push_queue enable row level security;
revoke all on public.friend_request_push_queue from public,anon,authenticated;
grant all on public.friend_request_push_queue to service_role;
create index if not exists friend_request_push_device on public.friend_request_push_queue(device_id);
create index if not exists friend_request_push_ready on public.friend_request_push_queue(created_at)
  where delivered_at is null and attempts<5;

-- Discard pending jobs on withdrawal, including when the account re-enables
-- alerts before the next retry. A normal token refresh keeps valid jobs.
create or replace function private.discard_request_pushes() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='chat_push_settings' then
    delete from public.friend_request_push_queue q using public.chat_push_devices dev
      where dev.id=q.device_id and dev.user_id=old.user_id and q.delivered_at is null;
  else
    delete from public.friend_request_push_queue q where q.device_id=old.id and q.delivered_at is null;
  end if;
  return new;
end $$;
revoke all on function private.discard_request_pushes() from public,anon,authenticated;
drop trigger if exists discard_request_pushes on public.chat_push_settings;
create trigger discard_request_pushes after update of request_alerts on public.chat_push_settings
  for each row when (old.request_alerts and not new.request_alerts) execute function private.discard_request_pushes();
drop trigger if exists discard_request_pushes on public.chat_push_devices;
create trigger discard_request_pushes after update of user_id,request_alerts on public.chat_push_devices
  for each row when (old.user_id<>new.user_id or (new.preview and not new.request_alerts))
  execute function private.discard_request_pushes();

create or replace function public.claim_friend_request_pushes(batch_size integer default 20)
returns table(request_id uuid,sender_id uuid,recipient_id uuid,username text,display_name text,
  public_profile boolean,device_id uuid,token text)
language sql security definer set search_path='' as $$
  with candidates as (
    select q.request_id,q.device_id
    from public.friend_request_push_queue q
    where q.delivered_at is null and q.attempts<5 and q.created_at>statement_timestamp()-interval '1 day'
      and (q.claimed_at is null or q.claimed_at<statement_timestamp()-interval '2 minutes')
    order by q.created_at,q.request_id,q.device_id
    limit greatest(1,least(coalesce(batch_size,20),20)) for update skip locked
  ), eligible as (
    select c.request_id,c.device_id,f.requester_id,f.target_id,p.username,p.display_name,p.public_profile,d.token
    from candidates c join public.friend_requests f on f.id=c.request_id
    join public.profiles p on p.id=f.requester_id
    join auth.users sender on sender.id=f.requester_id
    join auth.users recipient on recipient.id=f.target_id
    join public.chat_push_devices d on d.id=c.device_id and d.user_id=f.target_id
    join public.chat_push_settings s on s.user_id=f.target_id
    where f.status='pending' and d.preview and d.request_alerts and s.request_alerts
      and d.updated_at>statement_timestamp()-interval '90 days'
      and not private.blocked_between(f.requester_id,f.target_id)
      and not coalesce(sender.banned_until>statement_timestamp(),false)
      and not coalesce(recipient.banned_until>statement_timestamp(),false)
      and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)
  ), claimed as (
    update public.friend_request_push_queue q set claimed_at=statement_timestamp(),attempts=q.attempts+1,
      delivered_at=case when e.request_id is null then statement_timestamp() end
    from candidates c left join eligible e using(request_id,device_id)
    where q.request_id=c.request_id and q.device_id=c.device_id
    returning q.request_id,q.device_id,q.delivered_at
  )
  select e.request_id,e.requester_id,e.target_id,e.username::text,e.display_name::text,e.public_profile,e.device_id,e.token
  from claimed c join eligible e using(request_id,device_id) where c.delivered_at is null;
$$;
revoke all on function public.claim_friend_request_pushes(integer) from public,anon,authenticated;
grant execute on function public.claim_friend_request_pushes(integer) to service_role;

-- Only new requests can create jobs. The sender rechecks eligibility at claim.
create or replace function private.queue_friend_request_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.friend_request_push_queue(request_id,device_id)
    select n.id,d.id from new_rows n
    join public.chat_push_devices d on d.user_id=n.target_id
    join public.chat_push_settings s on s.user_id=n.target_id
    where n.status='pending' and d.preview and d.request_alerts and s.request_alerts
      and d.updated_at>statement_timestamp()-interval '90 days'
      and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)
    on conflict do nothing;
  if found then perform private.kick_chat_push(); end if;
  return null;
exception when others then
  return null; -- Notification downtime must not prevent a friend request.
end $$;
revoke all on function private.queue_friend_request_push() from public,anon,authenticated;
drop trigger if exists queue_friend_request_push on public.friend_requests;
create trigger queue_friend_request_push after insert on public.friend_requests
  referencing new table as new_rows for each statement execute function private.queue_friend_request_push();

-- Keep the existing gym-date claims and invitation checks. Attach the owner
-- and Preview marker to each device for notification routing.
create or replace function public.claim_gym_date_pushes(batch_size integer default 10)
returns table(date_id uuid, host_username text, starts_at timestamptz, gym text, workout text, devices jsonb)
language sql security definer set search_path='' as $$
  with candidates as (
    select q.date_id from public.gym_date_push_queue q
    where q.delivered_at is null and q.attempts < 5 and q.created_at > clock_timestamp() - interval '1 day'
      and (q.claimed_at is null or q.claimed_at < clock_timestamp() - interval '2 minutes')
    order by q.created_at limit greatest(1, least(coalesce(batch_size, 10), 10)) for update skip locked
  ), claimed as (
    update public.gym_date_push_queue q set claimed_at = clock_timestamp(), attempts = attempts + 1
    from candidates c where q.date_id = c.date_id returning q.date_id,q.created_at
  )
  select d.id, p.username::text, d.starts_at, left(d.gym, 60), left(d.workout, 40), coalesce((
    select jsonb_agg(jsonb_build_object('id', dev.id, 'token', dev.token,
      'recipient_id', dev.user_id, 'preview', dev.preview))
    from public.chat_push_devices dev left join public.chat_push_settings s on s.user_id = dev.user_id
    where coalesce(s.date_alerts, true) and dev.updated_at > clock_timestamp() - interval '90 days'
      and (not dev.preview or (dev.date_alerts_since<=c.created_at
        and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)))
      and dev.user_id <> d.host_id and not private.blocked_between(dev.user_id, d.host_id)
      and (case when d.invite_only
        then exists(select 1 from public.gym_date_invites i where i.date_id = d.id and i.user_id = dev.user_id)
        else exists(select 1 from public.friend_requests f where f.status = 'accepted'
          and ((f.requester_id = d.host_id and f.target_id = dev.user_id) or (f.target_id = d.host_id and f.requester_id = dev.user_id))) end)
  ), '[]'::jsonb)
  from claimed c join public.gym_dates d on d.id = c.date_id join public.profiles p on p.id = d.host_id
  where d.cancelled_at is null and d.starts_at + make_interval(mins => d.duration_min) > clock_timestamp();
$$;
revoke all on function public.claim_gym_date_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_gym_date_pushes(integer) to service_role;

-- As with invitations, a new installation should receive only new posts.
create or replace function public.claim_announcement_pushes(batch_size integer default 5)
returns table(announcement_id uuid, title text, version text, devices jsonb)
language sql security definer set search_path='' as $$
  with candidates as (
    select q.announcement_id from public.announcement_push_queue q
    where q.delivered_at is null and q.attempts < 5 and q.created_at > clock_timestamp() - interval '1 day'
      and (q.claimed_at is null or q.claimed_at < clock_timestamp() - interval '2 minutes')
    order by q.created_at limit greatest(1, least(coalesce(batch_size, 5), 5)) for update skip locked
  ), claimed as (
    update public.announcement_push_queue q set claimed_at = clock_timestamp(), attempts = attempts + 1
    from candidates c where q.announcement_id = c.announcement_id returning q.announcement_id,q.created_at
  )
  select a.id, left(a.title, 120), a.version, coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'token', d.token,
      'recipient_id', d.user_id, 'preview', d.preview))
    from public.chat_push_devices d left join public.chat_push_settings s on s.user_id = d.user_id
    where coalesce(s.update_alerts, true) and d.updated_at > clock_timestamp() - interval '90 days'
      and (not d.preview or (d.update_alerts_since<=c.created_at
        and not private.push_is_quiet(s.quiet_start,s.quiet_end,s.quiet_zone)))
      and d.user_id is distinct from a.author_id
  ), '[]'::jsonb)
  from claimed c join public.announcements a on a.id = c.announcement_id;
$$;
revoke all on function public.claim_announcement_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_announcement_pushes(integer) to service_role;

create or replace function private.kick_chat_push() returns void
language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; begin
  if not exists(select 1 from public.chat_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.announcement_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.friend_request_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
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
  delete from public.chat_push_devices where updated_at<clock_timestamp()-interval '90 days';
  perform private.kick_chat_push();
end $$;
revoke all on function private.maintain_chat_push() from public, anon, authenticated;
notify pgrst, 'reload schema';
