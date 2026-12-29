-- Preview. Resolve an encrypted gym-date notification's photo at delivery.
-- A friend request alone never grants access. Avoid any new client read policy.
create or replace function public.preview_friend_push_photo(
  sender uuid, recipient uuid, installation uuid, gym_date uuid
) returns text language sql stable security definer set search_path = '' as $$
  select pic.image_data
  from public.profile_pictures pic
  join public.gym_dates gd on gd.id = gym_date and gd.host_id = pic.user_id
  join public.gym_date_push_queue q on q.date_id = gd.id
  join public.chat_push_devices d on d.id = installation and d.user_id = recipient
  join public.chat_push_settings s on s.user_id = recipient
  where pic.user_id = sender and sender <> recipient
    and d.preview and d.date_alerts_since <= q.created_at and s.date_alerts
    and gd.cancelled_at is null and gd.starts_at + make_interval(mins => gd.duration_min) > statement_timestamp()
    and (not gd.invite_only or exists (
      select 1 from public.gym_date_invites i where i.date_id = gym_date and i.user_id = recipient
    ))
    and not private.blocked_between(sender, recipient)
    and exists (
      select 1 from public.friend_requests f where f.status = 'accepted'
        and ((f.requester_id = sender and f.target_id = recipient)
          or (f.requester_id = recipient and f.target_id = sender))
    );
$$;
revoke all on function public.preview_friend_push_photo(uuid,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.preview_friend_push_photo(uuid,uuid,uuid,uuid) to service_role;
notify pgrst, 'reload schema';
