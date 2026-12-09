-- The account's full diary is private. Sharing continues to use shared_meals.
create table public.private_food_diaries (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null default 1,
  diary jsonb not null check (jsonb_typeof(diary) = 'object' and octet_length(diary::text) <= 10000000)
);

alter table public.private_food_diaries enable row level security;
revoke all on public.private_food_diaries from public, anon, authenticated;
grant select, insert, update on public.private_food_diaries to authenticated;
create policy "owner can access private food diary" on public.private_food_diaries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.save_private_food_diary(expected_user uuid, expected_revision bigint, next_diary jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if expected_user is null or expected_user is distinct from auth.uid() then
    raise exception 'The signed-in account changed' using errcode = '42501';
  end if;
  if expected_revision is null then
    insert into public.private_food_diaries (user_id, diary) values (expected_user, next_diary)
      on conflict (user_id) do nothing;
  else
    update public.private_food_diaries set diary = next_diary, revision = revision + 1
      where user_id = expected_user and revision = expected_revision;
  end if;
  return found;
end;
$$;
revoke all on function public.save_private_food_diary(uuid, bigint, jsonb) from public, anon;
grant execute on function public.save_private_food_diary(uuid, bigint, jsonb) to authenticated;
