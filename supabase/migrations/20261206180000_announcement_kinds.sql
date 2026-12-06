-- Announcements come in two kinds: general "news" and app "update" posts.
-- An update post can carry the version it announces (e.g. 1.4.0), so the app
-- can show the newest one on top and tell people a new version is out.
-- Who has read what stays on each phone; nothing about reading is stored here.
alter table public.announcements
  add column if not exists kind text not null default 'news' check (kind in ('news', 'update')),
  add column if not exists version text check (version is null or version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){1,2}$');
create index if not exists announcements_kind_latest on public.announcements(kind, created_at desc, id desc);
notify pgrst, 'reload schema';
