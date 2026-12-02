-- Retire the dead "Universal Music Group — press feed" source (data-only).
-- universalmusic.com now answers 403 from a bot wall on every feed path, so
-- the row has failed every news-worker cycle since mid-November 2026 (#7062).
-- Primary mode selects config.primary and bypasses is_enabled (see
-- 20261015000000_news_sources_primary.sql), so both are cleared.
--
-- scripts/migrate.mjs re-applies every migration on every run. The retiredAt
-- key makes this a one-shot: an operator who re-enables the row later is
-- never reset.
update public.news_source
set is_enabled = false,
    config = config || '{"primary":false,"retiredAt":"2026-12-02"}'::jsonb
where name = 'Universal Music Group — press feed'
  and not (config ? 'retiredAt');
