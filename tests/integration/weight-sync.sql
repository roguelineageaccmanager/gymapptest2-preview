-- Exercise the response contract used when the client reconciles a batch.
begin;
set local plpgsql.check_asserts = on;
insert into auth.users(id,raw_user_meta_data)
  values ('18a532b2-dbcf-498a-b15d-e72521f4a1bf','{"age_confirmed":true}'::jsonb);
set local request.jwt.claim.sub = '18a532b2-dbcf-498a-b15d-e72521f4a1bf';
set local role authenticated;
do $test$
declare
  owner_id uuid := auth.uid();
  outcomes jsonb;
  stamp timestamptz;
begin
  perform public.save_my_weights('[{"log_date":"2025-01-01","weight_kg":70,"fresh":true}]',owner_id);
  delete from public.body_weight_logs where user_id=owner_id and log_date='2025-01-01';
  assert found, 'first weigh-in missing';

  select jsonb_object_agg(log_date::text,outcome), max(updated_at)
    into outcomes, stamp from public.save_my_weights('[
      {"log_date":"2024-02-29","weight_kg":77.55,"fresh":true},
      {"log_date":"2025-01-01","weight_kg":70,"fresh":false,"updated_at":"2025-01-01T10:00:00Z"},
      {"log_date":"1899-01-01","weight_kg":70,"fresh":true}
    ]',owner_id);
  assert outcomes = '{"2024-02-29":"saved","2025-01-01":"deleted","1899-01-01":"date"}'::jsonb;
  assert (select count(*)=1 from public.body_weight_logs where user_id=owner_id);
  assert (select weight_kg=77.55 and updated_at=stamp from public.body_weight_logs
    where user_id=owner_id and log_date='2024-02-29');

  -- A user re-entering that day can undo the deletion. An upload from a
  -- previous account on the same phone must never be treated as that edit.
  begin
    perform public.save_my_weights('[{"log_date":"2025-01-01","weight_kg":71,"fresh":true}]',
      '572e879e-75cd-45dc-8f4e-7de7d3ef2261');
    raise exception 'Accepted a different account';
  exception when insufficient_privilege then null;
  end;
  assert not exists (select 1 from public.body_weight_logs where user_id=owner_id and log_date='2025-01-01');
  perform public.save_my_weights('[{"log_date":"2025-01-01","weight_kg":72,"fresh":true}]',owner_id);
  assert (select weight_kg=72 from public.body_weight_logs where user_id=owner_id and log_date='2025-01-01');
end $test$;
rollback;
