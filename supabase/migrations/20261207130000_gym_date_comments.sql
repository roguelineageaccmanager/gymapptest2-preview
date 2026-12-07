-- Gym date comments (7 Dec 2026). NOT applied yet: run it on the project when the owner says so.
-- A short chat under each gym date ("I'll come 30 min later", "which gym?").
-- Whoever can see a date (private.gym_date_visible: the host, and the host's
-- friends unless it is invite-only) reads and writes its comments; people
-- delete only their own. The app hides the section until this table exists.
create table if not exists public.gym_date_comments (
  id uuid primary key default gen_random_uuid(),
  date_id uuid not null references public.gym_dates(id) on delete cascade,
  -- profiles.id is the auth.users id (deleting the account removes both); this
  -- key lets the app read the author's username in the same request.
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists gym_date_comments_date_idx on public.gym_date_comments (date_id, created_at);
create index if not exists gym_date_comments_user_idx on public.gym_date_comments (user_id);

alter table public.gym_date_comments enable row level security;
-- Least privilege: nothing for anon. Inserts name only the date and the text,
-- so the author (auth.uid()) and the time (now()) always come from the server.
revoke all on public.gym_date_comments from public, anon, authenticated;
grant select, delete on public.gym_date_comments to authenticated;
grant insert (date_id, body) on public.gym_date_comments to authenticated;

drop policy if exists "Date viewers read comments" on public.gym_date_comments;
create policy "Date viewers read comments" on public.gym_date_comments
  for select to authenticated using (private.gym_date_visible(date_id));
drop policy if exists "Date viewers post own comments" on public.gym_date_comments;
create policy "Date viewers post own comments" on public.gym_date_comments
  for insert to authenticated with check (user_id = (select auth.uid()) and private.gym_date_visible(date_id));
drop policy if exists "Users remove own date comments" on public.gym_date_comments;
create policy "Users remove own date comments" on public.gym_date_comments
  for delete to authenticated using (user_id = (select auth.uid()));

-- A new or removed comment touches its date (activity_at), so friends who have
-- the date open get it through the existing gym_dates live updates. The table
-- itself stays out of the realtime publication.
drop trigger if exists gym_date_comments_touch on public.gym_date_comments;
create trigger gym_date_comments_touch after insert or delete on public.gym_date_comments
  for each row execute function private.gym_date_touch();

notify pgrst, 'reload schema';
