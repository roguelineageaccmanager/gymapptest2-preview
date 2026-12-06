create function private.global_rank_page(after_id uuid) returns table(user_id uuid, username text, rank_score integer)
language sql stable security definer set search_path='' as $$
 select p.id,p.username,s.rank_score from public.profiles p
 left join public.leaderboard_stats s on s.user_id=p.id and p.share_scores
 where auth.uid() is not null and (after_id is null or p.id>after_id)
 and not exists(select 1 from public.friend_blocks b where (b.blocker_id=auth.uid() and b.blocked_id=p.id) or (b.blocked_id=auth.uid() and b.blocker_id=p.id))
 order by p.id limit 200
$$;
create function public.global_rank_board(after_id uuid default null) returns table(user_id uuid, username text, rank_score integer)
language sql stable security invoker set search_path='' as $$select * from private.global_rank_page(after_id) order by user_id$$;
revoke all on function private.global_rank_page(uuid), public.global_rank_board(uuid) from public, anon;
grant execute on function private.global_rank_page(uuid), public.global_rank_board(uuid) to authenticated;
notify pgrst,'reload schema';
