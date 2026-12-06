-- Opt-in meal sharing with friends.
-- A person who turns on "Share meals with friends" uploads their recent meals
-- (one row per person: { "YYYY-MM-DD": [{meal, name, kcal, portions, serving}] }).
-- Turning it off deletes the row. Only the owner can write or read the table
-- directly; friends read one day at a time through member_meals().
create table public.shared_meals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  days jsonb not null default '{}'::jsonb check (jsonb_typeof(days) = 'object' and octet_length(days::text) <= 200000),
  updated_at timestamptz not null default now()
);
alter table public.shared_meals enable row level security;
revoke all on public.shared_meals from public, anon;
grant select, insert, update, delete on public.shared_meals to authenticated;

create policy "own shared meals" on public.shared_meals
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- One day's shared meals of yourself or a friend; empty when they don't share.
create function public.member_meals(member uuid, meal_date date)
returns table(meal text, name text, kcal numeric, portions numeric, serving text)
language sql stable security definer set search_path='' as $$
  select left(coalesce(e->>'meal', ''), 20), left(coalesce(e->>'name', ''), 80),
         case when jsonb_typeof(e->'kcal') = 'number' then (e->>'kcal')::numeric end,
         case when jsonb_typeof(e->'portions') = 'number' then (e->>'portions')::numeric else 1 end,
         left(coalesce(e->>'serving', ''), 40)
  from public.shared_meals s
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(s.days->(meal_date::text)) = 'array' then s.days->(meal_date::text) else '[]'::jsonb end) e
  where s.user_id = member and (auth.uid() = member or private.is_friend(member));
$$;
revoke all on function public.member_meals(uuid, date) from public, anon;
grant execute on function public.member_meals(uuid, date) to authenticated;
