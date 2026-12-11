create table public.progress_collaborators (
  photo_id uuid primary key references public.progress_photos(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  invited_id uuid not null references public.profiles(id) on delete cascade,
  accepted boolean not null default false,
  check (owner_id <> invited_id)
);

create index progress_collaborators_owner on public.progress_collaborators(owner_id);
create index progress_collaborators_invited on public.progress_collaborators(invited_id);

alter table public.progress_collaborators enable row level security;
revoke all on public.progress_collaborators from public, anon, authenticated;
grant select, delete on public.progress_collaborators to authenticated;
grant insert (photo_id, owner_id, invited_id), update (accepted) on public.progress_collaborators to authenticated;

create policy "Viewable photos show accepted tags or your own invitations"
on public.progress_collaborators for select to authenticated
using (
  (accepted or owner_id = (select auth.uid()) or invited_id = (select auth.uid()))
  and exists (select 1 from public.progress_photos p where p.id = photo_id)
);

create policy "Photo owners invite accepted friends"
on public.progress_collaborators for insert to authenticated
with check (
  owner_id = (select auth.uid()) and not accepted and private.is_friend(invited_id)
  and exists (select 1 from public.progress_photos p where p.id = photo_id and p.user_id = (select auth.uid()))
);

create policy "Only the invited friend accepts a pending tag"
on public.progress_collaborators for update to authenticated
using (invited_id = (select auth.uid()) and not accepted and private.is_friend(owner_id))
with check (invited_id = (select auth.uid()) and accepted and private.is_friend(owner_id));

create policy "Photo owners and invited friends can remove tags"
on public.progress_collaborators for delete to authenticated
using (owner_id = (select auth.uid()) or invited_id = (select auth.uid()));

notify pgrst, 'reload schema';
