-- Phone notifications for app update posts.
-- People turn them on in Settings; their phone registers through
-- register_chat_push (the same device list the retired chat alerts used).
-- update_alerts is per person and defaults to on once a device is registered.
alter table public.chat_push_settings add column if not exists update_alerts boolean not null default true;

-- One delivery job per update post; only the notification sender reads it.
create table if not exists public.announcement_push_queue (
  announcement_id uuid primary key references public.announcements(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  delivered_at timestamptz,
  attempts integer not null default 0
);
alter table public.announcement_push_queue enable row level security;
revoke all on public.announcement_push_queue from public, anon, authenticated;
grant all on public.announcement_push_queue to service_role;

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
    from candidates c where q.announcement_id = c.announcement_id returning q.announcement_id
  )
  select a.id, left(a.title, 120), a.version, coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'token', d.token))
    from public.chat_push_devices d left join public.chat_push_settings s on s.user_id = d.user_id
    where coalesce(s.update_alerts, true) and d.updated_at > clock_timestamp() - interval '90 days'
      and d.user_id is distinct from a.author_id
  ), '[]'::jsonb)
  from claimed c join public.announcements a on a.id = c.announcement_id;
$$;
revoke all on function public.claim_announcement_pushes(integer) from public, anon, authenticated;
grant execute on function public.claim_announcement_pushes(integer) to service_role;

-- The sender is woken when either queue has work.
create or replace function private.kick_chat_push() returns void
language plpgsql security definer set search_path='' as $$
declare endpoint text; secret text; begin
  if not exists(select 1 from public.chat_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes'))
     and not exists(select 1 from public.announcement_push_queue where delivered_at is null and attempts<5 and created_at>clock_timestamp()-interval '1 day' and (claimed_at is null or claimed_at<clock_timestamp()-interval '2 minutes')) then return; end if;
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='gym_chat_push_url' limit 1;
  select decrypted_secret into secret from vault.decrypted_secrets where name='gym_chat_push_key' limit 1;
  if endpoint is null or secret is null then return; end if;
  perform net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-gym-push-key',secret),body:='{}'::jsonb,timeout_milliseconds:=5000);
exception when others then
  -- A notification failure must never block posting.
  return;
end $$;
revoke all on function private.kick_chat_push() from public, anon, authenticated;

create or replace function private.queue_announcement_push() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.kind = 'update' then
    insert into public.announcement_push_queue(announcement_id) values (new.id) on conflict do nothing;
    perform private.kick_chat_push();
  end if;
  return new;
end $$;
revoke all on function private.queue_announcement_push() from public, anon, authenticated;
drop trigger if exists queue_announcement_push on public.announcements;
create trigger queue_announcement_push after insert on public.announcements for each row execute function private.queue_announcement_push();

create or replace function private.maintain_chat_push() returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.chat_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.announcement_push_queue where created_at<clock_timestamp()-interval '2 days';
  delete from public.chat_push_devices where updated_at<clock_timestamp()-interval '90 days';
  perform private.kick_chat_push();
end $$;
revoke all on function private.maintain_chat_push() from public, anon, authenticated;
notify pgrst, 'reload schema';
