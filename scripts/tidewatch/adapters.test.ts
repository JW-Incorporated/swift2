import { describe, expect, it } from 'vitest';
import { mapLead, mapTheory } from './adapters/community.mjs';
import { mapMerch, mapMoment, mapReply, mapSocialPost } from './adapters/files.mjs';
import { mapIssue } from './adapters/issues.mjs';
import { mapNews } from './adapters/news.mjs';
import debut from '../../supabase/seed/content/debut.mjs';
import { MOMENT_LEGACY_KEYS } from '../lib/moment-legacy-keys.mjs';

const at = '2026-10-15T18:00:00.000Z';

describe('Tidewatch adapters', () => {
  it('maps clustered and unclustered news rows', () => {
    const rows = mapNews({
      stories: [{ id: 's1', canonical_title: 'Album news', summary: 'Confirmed.', first_seen_at: at }],
      rawItems: [
        { id: 'r1', source_id: 'src', external_id: 'e1', story_id: 's1', url: 'https://news.test/a', title: 'Album news', snippet: 'One.', created_at: at },
        { id: 'r2', source_id: 'src', external_id: 'e2', story_id: null, url: 'https://news.test/b', title: 'Fresh lead', snippet: 'Two.', created_at: at },
      ],
    });
    expect(rows.map((row) => row.item.item_key)).toEqual(['news:s1', 'news-raw:src:e2']);
    expect(rows[0].item.story_id).toBe('s1');
  });

  it('maps appearance and ordinary intake issues', () => {
    const appearance = mapIssue({ number: 12, title: 'intake: YouTube appearance — interview', body: '**Watch URL:** https://youtu.be/abc123XYZ', url: 'https://github.test/12', createdAt: at });
    const intake = mapIssue({ number: 13, title: 'intake: award', body: 'A lead', url: 'https://github.test/13', createdAt: at });
    expect(appearance.item).toMatchObject({ item_key: 'yt:abc123XYZ', source: 'youtube' });
    expect(intake.item).toMatchObject({ item_key: 'issue:13', source: 'intake' });
  });

  it('maps Reddit and Facebook leads without retaining Facebook text', () => {
    const reddit = mapLead({ id: 'l1', platform: 'reddit', community: 'TaylorSwift', kind: 'hot_thread', thread_id: 't3_a', url: 'https://reddit.test/a', title: 'Thread', context: 'Our summary', created_at: at });
    const facebook = mapLead({ id: 'l2', platform: 'facebook', community: 'Swift Group', kind: 'hot_thread', locator: 'Member name: verbatim text', title: 'Private member title', context: 'Verbatim quote', created_at: at });
    expect(reddit.item).toMatchObject({ item_key: 'lead:reddit:t3_a', excerpt: 'Our summary' });
    expect(facebook.item.item_key).toMatch(/^fb:swift-group:/);
    expect(facebook.item.excerpt).toBeNull();
  });

  it('maps theory candidates', () => {
    const row = mapTheory({ id: 't1', theory_key: 'orange-door', claim: 'The orange door signals a release.', evidence_summary: 'Fans connected two visuals.', sample_urls: ['https://reddit.test/t'], created_at: at });
    expect(row.item).toMatchObject({ item_key: 'theory:orange-door', source: 'theory' });
  });

  it('maps merch and social posts', () => {
    expect(mapMerch({ sourceId: '99', item: 'Cardigan', brand: 'Official', retailer: 'store.test', url: 'https://store.test/P/1?utm_source=x' }, 'official', at).item.item_key).toBe('merch:official:https://store.test/P/1');
    expect(mapSocialPost({ platform: 'x', platformPostId: '42', body: 'Hello', postedAt: at, url: 'https://x.test/42' }, 'post.json').item.item_key).toBe('post:x:42');
  });

  it('keeps the reply kind in otherwise-identical reply keys', () => {
    expect(mapReply(['ig-comment:77', at]).item.item_key).toBe('reply:instagram:ig-comment:77');
    expect(mapReply(['ig-mention:77', at]).item.item_key).toBe('reply:instagram:ig-mention:77');
  });

  it('keeps the stored key of a moment that got its slug on 2026-12-12', () => {
    const rows = debut.items.filter((row) => row.slug in MOMENT_LEGACY_KEYS).slice(0, 2);
    const keys = rows.map((row) => mapMoment(row, debut.eraSlug, at).item.item_key);
    expect(keys).toEqual(rows.map((row) => `moment:${debut.eraSlug}:${MOMENT_LEGACY_KEYS[row.slug][0]}`));
    expect(new Set(keys).size).toBe(2);
    // The stored key was cut at 60 characters of the headline; neither the slug nor a new headline moves it.
    const renamed = { slug: 'new-romantics-the-deluxe-track-called-one-of-the-decades-best', title: 'A new headline' };
    expect(mapMoment(renamed, '1989', at).item.item_key).toBe(
      'moment:1989:new-romantics-the-deluxe-track-rolling-stone-later-called-on',
    );
  });

  it('keys every other moment by era and slug, stamped or not', () => {
    expect(mapMoment({ slug: 'showgirl-four-million-week', title: 'Any' }, 'the-life-of-a-showgirl', at).item.item_key).toBe(
      'moment:the-life-of-a-showgirl:showgirl-four-million-week',
    );
    expect(mapMoment({ title: 'A brand-new story, not stamped yet' }, 'red', at).item.item_key).toBe(
      'moment:red:a-brand-new-story-not-stamped-yet',
    );
  });

  it('never files a row with no slug of its own under an older story\'s stored key', () => {
    const legacy = 'an-eighth-record-breaking-wembley-show-closes-the-european-leg';
    const stored = `moment:tortured-poets:${MOMENT_LEGACY_KEYS[legacy][0]}`;
    const row = { title: 'An eighth, record-breaking Wembley show closes the European leg' };
    expect(mapMoment({ ...row, slug: legacy }, 'tortured-poets', at).item.item_key).toBe(stored);
    expect(mapMoment(row, 'tortured-poets', at).item.item_key).not.toBe(stored);
    // In a seed tree the row goes by a slug no other story has.
    expect(mapMoment(row, 'tortured-poets', at, { slug: `${legacy}-2024` }).item.item_key).toBe(
      `moment:tortured-poets:${legacy}-2024`,
    );
  });

  it('keeps the stored key when a story is renamed, through the ledger alias', () => {
    const legacy = 'an-eighth-record-breaking-wembley-show-closes-the-european-leg';
    const renamed = { slug: 'wembley-finale', title: 'Any' };
    expect(
      mapMoment(renamed, 'tortured-poets', at, { aliases: { [legacy]: 'wembley-finale' } }).item.item_key,
    ).toBe(`moment:tortured-poets:${MOMENT_LEGACY_KEYS[legacy][0]}`);
  });
});
