-- Shared meals also return protein, carbs and fat (per serving) so friends see the day's macros.
drop function public.member_meals(uuid, date);
create function public.member_meals(member uuid, meal_date date)
returns table(meal text, name text, kcal numeric, portions numeric, serving text, protein numeric, carbs numeric, fat numeric)
language sql stable security definer set search_path='' as $$
  select left(coalesce(e->>'meal', ''), 20), left(coalesce(e->>'name', ''), 80),
         case when jsonb_typeof(e->'kcal') = 'number' then (e->>'kcal')::numeric end,
         case when jsonb_typeof(e->'portions') = 'number' then (e->>'portions')::numeric else 1 end,
         left(coalesce(e->>'serving', ''), 40),
         case when jsonb_typeof(e->'protein') = 'number' then (e->>'protein')::numeric end,
         case when jsonb_typeof(e->'carbs') = 'number' then (e->>'carbs')::numeric end,
         case when jsonb_typeof(e->'fat') = 'number' then (e->>'fat')::numeric end
  from public.shared_meals s
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(s.days->(meal_date::text)) = 'array' then s.days->(meal_date::text) else '[]'::jsonb end) e
  where s.user_id = member and (auth.uid() = member or private.is_friend(member));
$$;
revoke all on function public.member_meals(uuid, date) from public, anon;
grant execute on function public.member_meals(uuid, date) to authenticated;
