-- Friend calendar shows which workout was logged (e.g. "Push") instead of "Trained",
-- and an app owner can ban, unban or remove accounts.

-- Same access rule as member_calendar, plus the names of the logged workouts.
create function public.member_calendar_days(member uuid, month_start date)
returns table(workout_date date, workouts integer, names text[])
language sql stable security definer set search_path='' as $$
  select day, jsonb_array_length(entries),
         array(select left(coalesce(e->>'day', ''), 40) from jsonb_array_elements(entries) e)
  from public.workout_data d
  cross join lateral (
    select month_start + offset_day as day,
           case when jsonb_typeof(d.logs->((month_start + offset_day)::text))='array'
             then d.logs->((month_start + offset_day)::text) else '[]'::jsonb end as entries
    from generate_series(0, 30) as offset_day
  ) dates
  where d.user_id=member and (auth.uid()=member or private.is_friend(member))
    and extract(day from month_start)=1
    and day < month_start + interval '1 month'
    and jsonb_array_length(entries)>0
  order by day;
$$;
revoke all on function public.member_calendar_days(uuid,date) from public,anon;
grant execute on function public.member_calendar_days(uuid,date) to authenticated;

-- Owners are added by hand in the SQL editor; nobody can add themselves through the API.
create table private.app_owners (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table private.app_owners enable row level security;
revoke all on private.app_owners from public,anon,authenticated;

create function private.is_app_owner() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from private.app_owners o where o.user_id=auth.uid());
$$;
revoke all on function private.is_app_owner() from public,anon;
grant execute on function private.is_app_owner() to authenticated;

create function public.app_owner() returns boolean
language sql stable security definer set search_path='' as $$
  select private.is_app_owner();
$$;
revoke all on function public.app_owner() from public,anon;
grant execute on function public.app_owner() to authenticated;

-- Members for the owner panel, newest first, optionally filtered by username or display name.
create function public.owner_members(search text default '')
returns table(id uuid, username text, display_name text, created_at timestamptz, banned boolean, owner boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if not private.is_app_owner() then
    raise exception 'Only the app owner can do this' using errcode='42501';
  end if;
  return query
    select p.id, p.username, p.display_name, p.created_at,
           coalesce(u.banned_until > now(), false),
           exists (select 1 from private.app_owners o where o.user_id=p.id)
    from public.profiles p join auth.users u on u.id=p.id
    where coalesce(search,'')='' or p.username ilike '%'||left(search,40)||'%' or p.display_name ilike '%'||left(search,40)||'%'
    order by p.created_at desc
    limit 100;
end;
$$;
revoke all on function public.owner_members(text) from public,anon;
grant execute on function public.owner_members(text) to authenticated;

-- Ban: Supabase Auth refuses sign-in and token refresh while banned_until is in the future.
-- Removing the sessions signs the account out everywhere at once.
create function public.owner_set_ban(target uuid, ban boolean)
returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_app_owner() then
    raise exception 'Only the app owner can do this' using errcode='42501';
  end if;
  if target=auth.uid() or exists (select 1 from private.app_owners o where o.user_id=target) then
    raise exception 'Owners cannot be banned' using errcode='42501';
  end if;
  update auth.users set banned_until = case when ban then 'infinity'::timestamptz else null end where id=target;
  if not found then raise exception 'Account not found' using errcode='P0002'; end if;
  if ban then delete from auth.sessions where user_id=target; end if;
end;
$$;
revoke all on function public.owner_set_ban(uuid,boolean) from public,anon;
grant execute on function public.owner_set_ban(uuid,boolean) to authenticated;

-- Remove: deletes the account and all its data, exactly like delete_my_account does for oneself.
create function public.owner_remove_member(target uuid)
returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_app_owner() then
    raise exception 'Only the app owner can do this' using errcode='42501';
  end if;
  if target=auth.uid() or exists (select 1 from private.app_owners o where o.user_id=target) then
    raise exception 'Owners cannot be removed' using errcode='42501';
  end if;
  delete from auth.audit_log_entries a
  where a.payload ->> 'actor_id' = target::text
     or a.payload -> 'traits' ->> 'user_id' = target::text
     or a.payload ->> 'actor_username' = (select email from auth.users where id = target);
  delete from private.friend_request_log where requester_id = target;
  delete from private.profile_lookups where user_id = target;
  delete from auth.flow_state where user_id = target;
  delete from auth.users where id = target;
  if not found then raise exception 'Account not found' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.owner_remove_member(uuid) from public,anon;
grant execute on function public.owner_remove_member(uuid) to authenticated;
