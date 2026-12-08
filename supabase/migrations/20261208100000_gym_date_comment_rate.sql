-- Rate limit for gym date comments (8 Dec 2026), like photo comments: at most 10 a
-- minute and 300 a day per person. The author and time still come from the server.
create table if not exists private.gym_date_comment_rate(
  user_id uuid not null references public.profiles(id) on delete cascade,
  posted_at timestamptz not null
);
create index if not exists gym_date_comment_rate_user on private.gym_date_comment_rate(user_id, posted_at desc);
revoke all on private.gym_date_comment_rate from public, anon, authenticated;

create or replace function private.guard_gym_date_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Sign in to comment.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 442));
  delete from private.gym_date_comment_rate where user_id = new.user_id and posted_at < now() - interval '1 day';
  if (select count(*) from private.gym_date_comment_rate where user_id = new.user_id and posted_at > now() - interval '1 minute') >= 10
     or (select count(*) from private.gym_date_comment_rate where user_id = new.user_id) >= 300 then
    raise exception 'Wait a moment before posting more comments.' using errcode = '54000';
  end if;
  insert into private.gym_date_comment_rate values (new.user_id, clock_timestamp());
  new.body := btrim(new.body);
  new.created_at := clock_timestamp();
  return new;
end $$;
revoke all on function private.guard_gym_date_comment() from public, anon, authenticated;

drop trigger if exists guard_gym_date_comment on public.gym_date_comments;
create trigger guard_gym_date_comment before insert on public.gym_date_comments
  for each row execute function private.guard_gym_date_comment();
