-- Daily limit for AI food photo scans (supabase/functions/food-vision).
-- Only the server function (service role) counts; people can't read or change it.
create table if not exists public.food_vision_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null default (timezone('utc', now()))::date,
  scans integer not null default 0,
  primary key (user_id, day)
);
alter table public.food_vision_usage enable row level security;
revoke all on public.food_vision_usage from public, anon, authenticated;
grant all on public.food_vision_usage to service_role;

-- Adds one scan for today and says whether it is within the limit.
create or replace function public.claim_food_vision(p_user uuid, p_limit integer default 40)
returns boolean
language plpgsql security definer set search_path='' as $$
declare used integer;
begin
  insert into public.food_vision_usage(user_id, day, scans) values (p_user, (timezone('utc', now()))::date, 1)
  on conflict (user_id, day) do update set scans = public.food_vision_usage.scans + 1
  returning scans into used;
  delete from public.food_vision_usage where day < (timezone('utc', now()))::date - 7;
  return used <= greatest(1, least(coalesce(p_limit, 40), 200));
end $$;
revoke all on function public.claim_food_vision(uuid, integer) from public, anon, authenticated;
grant execute on function public.claim_food_vision(uuid, integer) to service_role;
notify pgrst, 'reload schema';
