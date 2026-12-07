-- Friends polish (7 Dec 2026). NOT applied yet: run it on the project when the owner says so.
--
-- 1. Presence: a running workout keeps "In workout" while the app is in the
--    background. The app sends fast=false with the workout name when it is
--    hidden; that heartbeat now lasts up to three hours instead of 90 s. The
--    next heartbeat (app opened again, workout saved or discarded) replaces it.
--    Heartbeats without a workout keep the old 18 s / 90 s windows.
create or replace function public.touch_activity(workout_name text, fast boolean)
returns void language sql security definer set search_path='' as $$
  insert into private.member_activity(user_id, seen_at, workout, heartbeat_seconds)
    select auth.uid(), now(), nullif(left(workout_name,100),''),
           case when fast then 18 when nullif(workout_name,'') is not null then 10800 else 90 end
    where auth.uid() is not null
  on conflict (user_id) do update set seen_at=excluded.seen_at, workout=excluded.workout,
    heartbeat_seconds=excluded.heartbeat_seconds
    where member_activity.enabled;
$$;
revoke all on function public.touch_activity(text,boolean) from public,anon;
grant execute on function public.touch_activity(text,boolean) to authenticated;

-- 2. Gym dates: a "late" answer (going, but arriving after the others).
--    Clients without it keep working; the app falls back to 'going' when an
--    older server refuses 'late'.
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.gym_date_rsvps'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.gym_date_rsvps drop constraint %I', c);
  end loop;
end $$;
alter table public.gym_date_rsvps add constraint gym_date_rsvps_status_check
  check (status in ('going', 'late', 'maybe', 'no'));

-- Counts gain a "late" column (older apps ignore it).
drop function if exists public.gym_date_counts(uuid[]);
create function public.gym_date_counts(ids uuid[])
returns table (date_id uuid, going integer, maybe integer, here integer, late integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.date_id,
         count(*) filter (where r.status = 'going')::integer,
         count(*) filter (where r.status = 'maybe')::integer,
         count(*) filter (where r.checked_in_at is not null)::integer,
         count(*) filter (where r.status = 'late')::integer
  from public.gym_date_rsvps r
  where r.date_id = any (ids) and private.gym_date_visible(r.date_id)
  group by r.date_id;
$$;
revoke all on function public.gym_date_counts(uuid[]) from public, anon;
grant execute on function public.gym_date_counts(uuid[]) to authenticated;
notify pgrst, 'reload schema';
