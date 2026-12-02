-- Video-first slice 6 (docs/plans/2026-10-31-video-first.md): the allowlisted
-- talk-show and awards YouTube channels become news-worker sources, so a
-- Taylor-titled upload can become a live item with a verified embed
-- (apps/worker/src/extract/youtube-embed.ts). Data-only.
--
-- Every row is keyed on a channel id already committed in
-- packages/shared/src/youtube-channels.mjs (the embed allowlist), and each id
-- was re-verified against its public feed on 2026-12-02. Tier `established`:
-- broadcast-network shows and major award shows. Normal cycle only: no
-- config.primary, because the primary lane detects first-party announcements
-- and makes no LLM calls, so it could never publish these.
--
-- requiredMention + mentionScope "title" keep only uploads that name Taylor
-- Swift in the TITLE; these channels cover many people, and their descriptions
-- list every segment of an episode.
--
-- last_polled_at starts at now(). Ingest reads it as the last success and
-- treats null as stale (apps/worker/src/pipeline/ingest-stage.ts, `stale`), so
-- without the seed a new row whose first poll fails upstream is an ERROR,
-- "(no success in >48h)", and the run is red. The seed gives a new row the 48h
-- grace an established row has; ingest writes the column on success only.
-- What it does not hide: a channel that never works is a warning on every run,
-- and from its 24th consecutive failure (DEAD_SOURCE_FAILURES, last_ok_at
-- still null) the "presumed dead" WARNING, which is checked before `stale`.
-- It is an ERROR only if the 48h pass before that 24th failure. A 403 block
-- or a non-upstream failure is an error as before.
--
-- scripts/migrate.mjs re-applies this file on every run: a row is inserted only
-- when neither its name nor its channel id exists, so an operator's later
-- edits (disable, re-tier, rename) are never reset.
insert into public.news_source (name, source_type, tier, config, is_enabled, last_polled_at)
select
  v.name,
  'rss',
  'established',
  jsonb_build_object(
    'url', 'https://www.youtube.com/feeds/videos.xml?channel_id=' || v.channel_id,
    'channelId', v.channel_id,
    'requiredMention', 'Taylor Swift',
    'mentionScope', 'title'
  ),
  true,
  now()
from (values
  ('GRAMMYs — YouTube channel', 'UCq4isO8ZYOZfmvGJ-_1UdIA'),
  ('MTV — YouTube channel', 'UCxAICW_LdkfFYwTqTHHE0vg'),
  ('American Music Awards — YouTube channel', 'UCycaNdMyMxurN4v8LZkMZ5g'),
  ('The Tonight Show Starring Jimmy Fallon — YouTube channel', 'UC8-Th83bH_thdKZDJCrn88g'),
  ('Late Night with Seth Meyers — YouTube channel', 'UCVTyTA7-g9nopHeHbeuvpRA'),
  ('The Late Show with Stephen Colbert — YouTube channel', 'UCMtFAi84ehTSYSE9XoHefig'),
  ('Saturday Night Live — YouTube channel', 'UCqFzWxSCi39LnW1JKFR3efg'),
  ('The Graham Norton Show — YouTube channel', 'UC4PziMH5MvvsmqM0VCZTy-g'),
  ('TODAY — YouTube channel', 'UChDKyKQ59fYz3JO2fl0Z6sg'),
  ('Good Morning America — YouTube channel', 'UCH1oRy1dINbMVp3UFWrKP0w'),
  ('Jimmy Kimmel Live — YouTube channel', 'UCa6vGFO9ty8v5KZJXQxdhaw')
) as v(name, channel_id)
where not exists (
  select 1 from public.news_source s
  where s.name = v.name or s.config ->> 'channelId' = v.channel_id
);
