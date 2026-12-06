-- Gym dates no longer ask for the gym's name (owner's request, 6 Dec 2026):
-- everyone trains at the same place. Old dates keep the name they had.
alter table public.gym_dates alter column gym drop not null;
alter table public.gym_dates drop constraint if exists gym_dates_gym_check;
alter table public.gym_dates add constraint gym_dates_gym_check
  check (gym is null or char_length(btrim(gym)) between 1 and 60);
notify pgrst, 'reload schema';
