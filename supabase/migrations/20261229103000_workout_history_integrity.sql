-- The sync client compares updated_at in the UPDATE predicate and retries
-- after a miss. A phone clock can repeat a value or move backwards. Assign a
-- new server revision to each write without changing any stored session time.
create or replace function private.stamp_workout_history() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and isfinite(old.updated_at) and new.updated_at <= old.updated_at then
    new.updated_at := old.updated_at + interval '1 microsecond';
  end if;
  return new;
end $$;
revoke all on function private.stamp_workout_history() from public, anon, authenticated;
drop trigger if exists workout_history_revision on public.workout_data;
create trigger workout_history_revision before insert or update on public.workout_data
  for each row execute function private.stamp_workout_history();

-- Switching equipment mid-workout snapshots the original setup on completed
-- warm-ups. Accept the saved fields from cleanSet, never draft-only flags.
create or replace function private.warmup_exercise(known jsonb,item jsonb,field_name text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  value jsonb := item->field_name;
  prior jsonb := known->field_name;
  entry jsonb;
  setup jsonb;
  previous jsonb;
  idx integer;
  aligned boolean := false;
begin
  if not (item ? field_name) then
    if known ? field_name then return jsonb_set(item,array[field_name],prior); end if;
    return item;
  end if;
  if field_name='warmupSets' then
    if jsonb_typeof(value) is distinct from 'number' or value::text !~ '^([0-9]|1[0-2])$' then
      raise exception 'Warm-up count must be between zero and twelve.' using errcode='23514';
    end if;
    return item;
  end if;
  if jsonb_typeof(value) is distinct from 'array' then raise exception 'Invalid warm-up sets.' using errcode='23514'; end if;
  if jsonb_array_length(value)>12 then raise exception 'Too many warm-up sets.' using errcode='23514'; end if;
  if jsonb_typeof(prior)='array' then aligned := jsonb_array_length(prior)=jsonb_array_length(value); end if;
  for idx in 0..jsonb_array_length(value)-1 loop
    entry := value->idx;
    if jsonb_typeof(entry) is distinct from 'object' or
       jsonb_typeof(entry->'w') is distinct from 'string' or jsonb_typeof(entry->'r') is distinct from 'string' or
       jsonb_typeof(entry->'done') is distinct from 'boolean' or length(entry->>'w')>12 or length(entry->>'r')>12 or
       (entry ? 'note' and (jsonb_typeof(entry->'note') is distinct from 'string' or length(entry->>'note')>240)) or
       entry-array['w','r','done','note','setup']<>'{}'::jsonb then
      raise exception 'Invalid warm-up set.' using errcode='23514';
    end if;
    if entry ? 'setup' then
      setup := entry->'setup';
      if jsonb_typeof(setup) is distinct from 'object' or
         jsonb_typeof(setup->'attachment') is distinct from 'string' or length(setup->>'attachment')>32 or
         jsonb_typeof(setup->'unilateral') is distinct from 'boolean' or
         (setup ? 'straps' and jsonb_typeof(setup->'straps') is distinct from 'boolean') or
         (setup ? 'side' and setup->'side' not in ('"L"'::jsonb,'"R"'::jsonb)) or
         (setup ? 'grip' and (jsonb_typeof(setup->'grip') is distinct from 'string' or length(setup->>'grip')>32)) or
         setup-array['attachment','unilateral','grip','straps','side']<>'{}'::jsonb then
        raise exception 'Invalid warm-up setup.' using errcode='23514';
      end if;
    end if;
    -- Older clients may send just w/r/done. Restore omitted metadata only
    -- for a matching row, never across a re-ordered or resized block.
    if aligned then
      previous := prior->idx;
      if (previous - array['setup','note']) = (entry - array['setup','note']) then
        if previous ? 'setup' and not (entry ? 'setup') then
          value := jsonb_set(value,array[idx::text,'setup'],previous->'setup');
        elsif previous ? 'setup' and entry ? 'setup' and
              (previous->'setup') - array['grip','straps'] = setup - array['grip','straps'] and
              (not (setup ? 'grip') or setup->'grip' = previous->'setup'->'grip') then
          value := jsonb_set(value,array[idx::text,'setup'],(previous->'setup') || setup);
        end if;
        if previous ? 'note' and not (entry ? 'note') then
          value := jsonb_set(value,array[idx::text,'note'],previous->'note');
        end if;
      end if;
    end if;
  end loop;
  return jsonb_set(item,array[field_name],value);
end $$;
revoke all on function private.warmup_exercise(jsonb,jsonb,text) from public, anon, authenticated;
