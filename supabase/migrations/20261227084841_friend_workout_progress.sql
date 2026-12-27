-- One optional, short-lived snapshot on the existing private presence row.
-- No workout log is queried, copied or made visible by either endpoint.
alter table private.member_activity add column workout_progress jsonb
  constraint workout_progress_bounded check (
    workout_progress is null or (
      enabled and workout is not null and jsonb_typeof(workout_progress) = 'array'
      and jsonb_array_length(workout_progress) between 1 and 80
      and octet_length(workout_progress::text) <= 32768
    )
  );

-- Every heartbeat replaces the entire snapshot. An older client, a new
-- workout, finishing or disabling sharing cannot leave previous data attached.
create function private.save_member_activity(workout_name text, fast boolean, snapshot jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  insert into private.member_activity(user_id, seen_at, workout, heartbeat_seconds, workout_progress)
    select auth.uid(), statement_timestamp(), nullif(left(workout_name, 100), ''),
           case when fast then 18 when nullif(workout_name, '') is not null then 10800 else 90 end,
           snapshot
    where auth.uid() is not null
  on conflict (user_id) do update set
    seen_at = excluded.seen_at,
    workout = excluded.workout,
    heartbeat_seconds = excluded.heartbeat_seconds,
    workout_progress = excluded.workout_progress
  where member_activity.enabled and member_activity.seen_at <= excluded.seen_at;
  return found;
end $$;
revoke all on function private.save_member_activity(text,boolean,jsonb) from public, anon, authenticated;

-- The existing single-argument overload already delegates to this one.
create or replace function public.touch_activity(workout_name text, fast boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.save_member_activity(workout_name, fast, null);
end $$;

create or replace function public.set_activity_sharing(enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into private.member_activity(user_id, enabled)
    values(auth.uid(), $1)
    on conflict (user_id) do update set
      enabled = excluded.enabled, workout = null, workout_progress = null
    where member_activity.enabled is distinct from excluded.enabled;
end $$;

-- Only an explicit opt-in on this heartbeat can send data. Reject the
-- entire payload on unknown fields (including notes, weights and reps).
create function public.touch_workout_progress(
  workout_name text, fast boolean, share_progress boolean, progress jsonb
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  valid boolean := false;
begin
  if auth.uid() is null then return false; end if;
  if share_progress is true and fast is not null
     and char_length(workout_name) between 1 and 100 and workout_name ~ '[^[:space:]]'
     and jsonb_typeof(progress) = 'array' and octet_length(progress::text) <= 32768 then
    valid := jsonb_array_length(progress) between 1 and 80;
    if valid then
      for item in select value from jsonb_array_elements(progress) loop
        valid := item = jsonb_build_object('name', item->'name', 'done', item->'done', 'total', item->'total')
          and jsonb_typeof(item->'name') = 'string'
          and char_length(item->>'name') between 1 and 80 and item->>'name' ~ '[^[:space:]]'
          and item->>'name' !~ '[[:cntrl:]]'
          and jsonb_typeof(item->'done') = 'number' and item->>'done' ~ '^[0-9]{1,3}$'
          and jsonb_typeof(item->'total') = 'number' and item->>'total' ~ '^[0-9]{1,3}$';
        exit when valid is not true;
        valid := (item->>'done')::int <= (item->>'total')::int and (item->>'total')::int <= 200;
        exit when not valid;
      end loop;
    end if;
  end if;
  if valid is not true then
    -- A failed/withdrawn opt-in never enrolls a member or refreshes presence.
    update private.member_activity set workout_progress = null
      where user_id = auth.uid() and workout_progress is not null and seen_at <= statement_timestamp();
    return false;
  end if;
  return private.save_member_activity(workout_name, fast, progress);
end $$;

-- Check the audience on each read. A public profile alone is insufficient.
-- A background heartbeat can retain the routine name for three hours but
-- exercise details disappear after at most 90 seconds without another update.
create function public.friend_workout_progress(member uuid, workout_name text)
returns table(progress jsonb, seen_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.workout_progress, a.seen_at
  from private.member_activity a
  where a.user_id = member and a.enabled and a.workout = workout_name
    and a.workout_progress is not null
    and a.seen_at + make_interval(secs => least(a.heartbeat_seconds, 90)) > statement_timestamp()
    and private.can_see_friend_data(member)
    and not private.is_banned(auth.uid());
$$;

revoke all on function public.touch_workout_progress(text,boolean,boolean,jsonb),
  public.friend_workout_progress(uuid,text) from public, anon;
grant execute on function public.touch_workout_progress(text,boolean,boolean,jsonb),
  public.friend_workout_progress(uuid,text) to authenticated;
notify pgrst, 'reload schema';
