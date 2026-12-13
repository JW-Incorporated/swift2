-- Retire the empty "Republic Records — press feed" source (data-only).
-- republicrecords.com is now a Shopify store whose News blog has no posts: its
-- feed answers 200 and lists nothing, and the site offers no other feed
-- (checked 2026-12-12). Since an empty answer counts as a working source, the
-- row also kept the status page from ever showing the press feeds as down.
-- Primary mode selects config.primary and bypasses is_enabled (see
-- 20261015000000_news_sources_primary.sql), so both are cleared.
--
-- Same one-shot shape as 20261202000000_news_source_retire_umg.sql: the
-- retiredAt key keeps an operator's later re-enable from being reset.
update public.news_source
set is_enabled = false,
    config = config || '{"primary":false,"retiredAt":"2026-12-12"}'::jsonb
where name = 'Republic Records — press feed'
  and not (config ? 'retiredAt');
