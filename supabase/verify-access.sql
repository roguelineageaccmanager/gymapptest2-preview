-- Stops the deploy that applies it if the live database has row-level
-- security policies (by name), callable functions (by signature), API-readable
-- views or live-update tables that these migrations don't define. Policies
-- with these names were re-created by the migrations before this one.
-- Policies combine with OR, so one extra permissive policy made in the
-- dashboard (e.g. "Enable read access for all users") would quietly undo the
-- privacy rules. If this fails, look at what it lists and drop it, or add it
-- here on purpose.
do $$
declare
  extra text;
begin
  select string_agg(p.tablename || ': ' || p.policyname, '; ') into extra
  from pg_policies p
  where p.schemaname = 'public'
    and (p.tablename, p.policyname) not in (values
    ('announcements', 'Members read announcements'),
    ('announcements', 'Admins publish announcements'),
    ('announcements', 'Admins edit their announcements'),
    ('announcements', 'Admins delete their announcements'),
    ('private_food_diaries', 'owner can access private food diary'),
    ('progress_collaborators', 'Viewable photos show accepted tags or your own invitations'),
    ('progress_collaborators', 'Photo owners invite accepted friends'),
    ('progress_collaborators', 'Only the invited friend accepts a pending tag'),
    ('progress_collaborators', 'Photo owners and invited friends can remove tags'),
    ('progress_comments', 'Photo viewers read comments'),
    ('progress_comments', 'Photo viewers post own comments'),
    ('progress_comments', 'Users remove own comments'),
    ('progress_photo_reactions', 'Photo viewers read reactions'),
    ('progress_photo_reactions', 'Photo viewers add own reactions'),
    ('progress_photo_reactions', 'Users remove own photo reactions'),
    ('plan_revisions', 'Owners read plan revisions'),
    ('chat_push_devices', 'Owners read push devices'),
    ('chat_push_devices', 'Owners remove push devices'),
    ('chat_push_settings', 'Owners read chat push settings'),
    ('chat_push_settings', 'Owners insert chat push settings'),
    ('chat_push_settings', 'Owners update chat push settings'),
    ('progress_photos', 'Owners and friends read progress photos'),
    ('progress_photos', 'Owners post progress photos'),
    ('progress_photos', 'Owners remove progress photos'),
    ('profile_pictures', 'Owners and friends read profile pictures'),
    ('profile_pictures', 'Owners insert profile pictures'),
    ('profile_pictures', 'Owners update profile pictures'),
    ('profile_pictures', 'Owners remove profile pictures'),
    ('shared_meals', 'own shared meals'),
    ('profile_banners', 'Owners and friends read profile banners'),
    ('profile_banners', 'Owners insert profile banners'),
    ('profile_banners', 'Owners update profile banners'),
    ('profile_banners', 'Owners remove profile banners'),
    ('shared_themes', 'Owners and recipients read themes'),
    ('shared_themes', 'Owners share with accepted friends'),
    ('shared_themes', 'Owners and recipients remove themes'),
    ('community_messages', 'Users read own chat rows'),
    ('community_messages', 'Users remove own messages'),
    ('body_weight_logs', 'Users delete their own body weight'),
    ('body_weight_logs', 'Users read their own body weight'),
    ('body_weight_logs', 'Users record their own body weight'),
    ('body_weight_logs', 'Users update their own body weight'),
    ('friend_blocks', 'Users block others'),
    ('friend_blocks', 'Users see their blocks'),
    ('friend_blocks', 'Users unblock others'),
    ('friend_requests', 'Participants read friend requests'),
    ('friend_requests', 'Participants remove friend requests'),
    ('friend_requests', 'Recipient accepts request'),
    ('friend_requests', 'Users send friend requests'),
    ('gym_date_comments', 'Date viewers post own comments'),
    ('gym_date_comments', 'Date viewers read comments'),
    ('gym_date_comments', 'Users remove own date comments'),
    ('gym_date_invites', 'Host and invitee read invites'),
    ('gym_date_invites', 'Host or invitee remove invites'),
    ('gym_date_invites', 'Hosts invite their friends'),
    ('gym_date_rsvps', 'Friends read replies'),
    ('gym_date_rsvps', 'Users change their reply while open'),
    ('gym_date_rsvps', 'Users remove their reply'),
    ('gym_date_rsvps', 'Users reply to open dates they can see'),
    ('gym_dates', 'Host and invited friends read gym dates'),
    ('gym_dates', 'Hosts edit their gym dates'),
    ('gym_dates', 'Users host their own gym dates'),
    ('leaderboard_stats', 'Owner or friends read published stats'),
    ('leaderboard_stats', 'Users publish their own aggregate stats'),
    ('leaderboard_stats', 'Users remove their published stats'),
    ('leaderboard_stats', 'Users update their own aggregate stats'),
    ('profiles', 'Users create their profile'),
    ('profiles', 'Users read related profiles'),
    ('profiles', 'Users update their profile'),
    ('shared_workouts', 'Owner or accepted friends read shared workouts'),
    ('shared_workouts', 'Owners remove their shared workouts'),
    ('shared_workouts', 'Users share their selected workouts'),
    ('workout_data', 'Users create their own workout data'),
    ('workout_data', 'Users read their own workout data'),
    ('workout_data', 'Users remove their own workout data'),
    ('workout_data', 'Users update their own workout data'),
    ('workout_plans', 'Users create their own workout plan'),
    ('workout_plans', 'Users read their own workout plan'),
    ('workout_plans', 'Users remove their own workout plan'),
    ('workout_plans', 'Users update their own workout plan'));
  if extra is not null then
    raise exception 'Unexpected row-level security policies: %', extra;
  end if;

  -- Exact signatures, so an overload left over from SQL-editor work is caught too.
  select string_agg(p.oid::regprocedure::text, '; ') into extra
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
    and regexp_replace(p.oid::regprocedure::text, '^public\.', '') not in (
      'register_preview_push(uuid,text,text,boolean,boolean,boolean,text,text,text)',
      'save_private_food_diary(uuid,bigint,jsonb)', 'shared_workout_profiles()', 'shared_workout_plan(uuid)',
      'progress_photo_comments(uuid,timestamp with time zone,uuid)', 'edit_community_message(uuid,text)', 'set_community_reaction(uuid,text,boolean)', 'community_reactions_for(uuid[])', 'progress_photo_reactions_for(uuid[])', 'friend_next_workouts(date)', 'change_username(text)', 'delete_my_account()', 'find_profile(text)', 'friend_summaries()', 'friend_summaries(uuid[])', 'global_rank_board(uuid)', 'friend_activity()', 'touch_activity(text)', 'touch_activity(text,boolean)', 'touch_workout_progress(text,boolean,boolean,jsonb)', 'friend_workout_progress(uuid,text)', 'set_activity_sharing(boolean)', 'member_workout_split(uuid)', 'member_calendar(uuid,date)', 'gym_date_counts(uuid[])', 'my_blocks()', 'save_my_weights(jsonb)',
      'announcement_admin()', 'app_owner()', 'app_roles()', 'member_calendar_days(uuid,date)', 'member_meals(uuid,date)', 'owner_members(text)', 'owner_set_ban(uuid,boolean)', 'owner_remove_member(uuid)', 'change_display_name(text,uuid)', 'change_username(text,uuid)', 'save_my_weights(jsonb,uuid)', 'register_chat_push(uuid,text,text)', 'community_themes()', 'send_chat_reply(uuid,text,uuid)', 'community_chat_v4(timestamp with time zone,uuid)', 'community_members(uuid[])', 'send_community_message(uuid,text)', 'community_chat(timestamp with time zone,uuid)');
  if extra is not null then
    raise exception 'Unexpected functions callable through the API: %', extra;
  end if;

  select string_agg(c.relname, '; ') into extra
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if extra is not null then
    raise exception 'Tables without row-level security: %', extra;
  end if;

  -- Views and other relations bypass row-level security unless built for it; the app needs none.
  select string_agg(c.relname, '; ') into extra
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('v', 'm', 'f')
    and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'));
  if extra is not null then
    raise exception 'Views readable through the API: %', extra;
  end if;

  -- Live updates may carry only gym dates (replies would reveal who joined).
  select string_agg(t.tablename, '; ') into extra
  from pg_publication_tables t
  where t.pubname = 'supabase_realtime' and t.schemaname = 'public' and t.tablename <> 'gym_dates';
  if extra is not null then
    raise exception 'Unexpected tables in live updates: %', extra;
  end if;
end;
$$;
