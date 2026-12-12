-- Cover the emoji catalog foreign key without scanning every progress reaction.
create index if not exists progress_photo_reactions_emoji_idx
  on public.progress_photo_reactions (emoji);
