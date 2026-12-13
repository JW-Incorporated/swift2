-- The Hollywood Reporter's YouTube channel becomes a news-worker source, like the eleven in
-- 20261202010000_news_sources_video_channels.sql (docs/decisions.md 2026-12-12). It hosts the Women in
-- Entertainment gala and posted Taylor's award speech in full; no live item could show it because the
-- channel was not on the list. Data-only. Channel id verified 2026-12-12 against the public feed and the
-- oEmbed author of 9HydaC6soW0, and committed in packages/shared/src/youtube-channels.mjs.
--
-- Same shape and same reasons as that file: title-scoped mention filter, normal cycle only,
-- last_polled_at = now() for the 48h grace, insert-only so an operator's edits are never reset.
insert into public.news_source (name, source_type, tier, config, is_enabled, last_polled_at)
select
  'The Hollywood Reporter — YouTube channel',
  'rss',
  'established',
  jsonb_build_object(
    'url', 'https://www.youtube.com/feeds/videos.xml?channel_id=UCZ8Sxmkweh65HetaZfR8YuA',
    'channelId', 'UCZ8Sxmkweh65HetaZfR8YuA',
    'requiredMention', 'Taylor Swift',
    'mentionScope', 'title'
  ),
  true,
  now()
where not exists (
  select 1 from public.news_source s
  where s.name = 'The Hollywood Reporter — YouTube channel' or s.config ->> 'channelId' = 'UCZ8Sxmkweh65HetaZfR8YuA'
);
