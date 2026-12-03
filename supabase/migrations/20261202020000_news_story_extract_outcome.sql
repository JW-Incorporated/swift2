-- Extract outcome per story (#7346, docs/decisions.md 2026-12-02): what the extract stage last did
-- with a story and why, so "why did this story not publish?" is one query instead of a log join.
-- Additive, nullable and idempotent; the worker skips the write (schema-pending) until this exists.
alter table public.news_story add column if not exists extract_outcome text;
alter table public.news_story add column if not exists extract_detail text;
-- No foreign key: current_item.story_id already references news_story, so one here would make a
-- two-table cycle that the backup restore cannot order. The pointer may outlive its item; left-join it.
alter table public.news_story add column if not exists merged_into_item uuid;
alter table public.news_story add column if not exists extract_sources int;
alter table public.news_story add column if not exists extract_hosts int;
alter table public.news_story add column if not exists extract_at timestamptz;

alter table public.news_story drop constraint if exists news_story_extract_outcome_check;
alter table public.news_story add constraint news_story_extract_outcome_check check (
  extract_outcome is null or extract_outcome in (
    'item_written', 'merged', 'held', 'skipped', 'below_tier_floor', 'deferred', 'attached_to_video', 'discarded'
  )
);
