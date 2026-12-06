-- Phone notifications when a friend posts a gym date.
-- Public dates notify the host's friends; invite-only dates notify the people
-- invited (queued once the invites are in). Blocked people are never told.
-- Each person can turn these off (date_alerts) separately from update posts.
alter table public.chat_push_settings add column if not exists date_alerts boolean not null default true;

create table if not exists public.gym_date_push_queue (
  date_id uuid primary key references public.gym_dates(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  attempts integer not null default 0
);
alter table public.gym_date_push_queue enable row level security;
revoke all on public.gym_date_push_queue from public, anon, authenticated;
grant all on public.gym_date_push_queue to service_role;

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
    from candidates c where q.date_id = c.date_id returning q.date_id
  )
  select d.id, p.username::text, d.starts_at, left(d.gym, 60), left(d.workout, 40), coalesce((
    select jsonb_agg(jsonb_build_object('id', dev.id, 'token', dev.token))
    from public.chat_push_devices dev left join public.chat_push_settings s on s.user_id = dev.user_id
    where coalesce(s.date_alerts, true) and dev.updated_at > clock_timestamp() - interval '90 days'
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

-- The sender wakes when any of the three queues has work.
create or replace function private.kick_chat_push() returns void
language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; begin
  if not exists(select 1 from public.chat_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.announcement_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.gym_date_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes')) then return; end if;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='gym_chat_push_url' limit 1;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gym_chat_push_key' limit 1;
  if endpoint is null or secret is null then return; end if;
  perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-gym-push-key',secret),body:='{}'::jsonb,timeout_milliseconds:=5000);
exception when others then
  return;
end $$;
revoke all on function private.kick_chat_push() from public, anon, authenticated;

-- Public dates are queued as they are posted; invite-only ones once their invites exist.
create or replace function private.queue_gym_date_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name = 'gym_dates' then
    insert into public.gym_date_push_queue(date_id) select n.id from new_rows n where not n.invite_only and n.cancelled_at is null on conflict do nothing;
  else
    insert into public.gym_date_push_queue(date_id) select distinct n.date_id from new_rows n on conflict do nothing;
  end if;
  perform private.kick_chat_push();
  return null;
exception when others then
  return null; -- a notification problem must never block posting a date
end $$;
revoke all on function private.queue_gym_date_push() from public, anon, authenticated;
drop trigger if exists queue_gym_date_push on public.gym_dates;
create trigger queue_gym_date_push after insert on public.gym_dates referencing new table as new_rows for each statement execute function private.queue_gym_date_push();
drop trigger if exists queue_gym_date_invite_push on public.gym_date_invites;
create trigger queue_gym_date_invite_push after insert on public.gym_date_invites referencing new table as new_rows for each statement execute function private.queue_gym_date_push();

create or replace function private.maintain_chat_push() returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.chat_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.announcement_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.gym_date_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.chat_push_devices where updated_at<clock_timestamp()-interval '90 days';
  perform private.kick_chat_push();
end $$;
revoke all on function private.maintain_chat_push() from public, anon, authenticated;
notify pgrst, 'reload schema';
