// The media kit: only committed numbers, a draft stamp below the floor, and nothing a partner
// should not read. Spec: docs/specs/2026-12-24-sponsor.md.
import { describe, expect, it } from 'vitest';
import { metricsFrom } from './metrics.mjs';
import { buildMediaKit, engagement30d, followerChange, output30d, readiness, siteFromEvidence } from './media-kit.mjs';
import { renderMediaKitHtml, renderMediaKitMarkdown } from './media-kit-render.mjs';
import { readPrograms, readProperty } from './read.mjs';

const snap = (date: string, followers: Record<string, number | null>) => ({ date, followers });
const SNAPSHOTS = [snap('2026-09-01', { instagram: 900, facebook: 10, x: 1 }), snap('2026-11-20', { instagram: 1100, facebook: 11, x: 1 }), snap('2026-12-24', { instagram: 1250, facebook: 11, x: 1 })];
const POSTED = [
  { platform: 'instagram', postedAt: '2026-12-20T10:00:00Z', facebookPostId: '9' },
  { platform: 'instagram', mediaKind: 'story', postedAt: '2026-12-21T10:00:00Z' },
  { platform: 'x', postedAt: '2026-12-01T10:00:00Z' },
  { platform: 'x', postedAt: '2026-10-01T10:00:00Z' },
];
const POST_METRICS = [
  { platform: 'instagram', postedAt: '2026-12-20T10:00:00Z', views: 300, reach: 250, like_count: 5, comments_count: 1, shares: null, saved: 2 },
  { platform: 'instagram', postedAt: '2026-12-22T10:00:00Z', views: 100, reach: null, like_count: 1, comments_count: 0, shares: null, saved: null },
  { platform: 'instagram', postedAt: '2026-10-01T10:00:00Z', views: 99999, like_count: 999 },
];
const property = readProperty();
const programs = readPrograms();
const kitFor = (snapshots = SNAPSHOTS, extra = {}) =>
  buildMediaKit({ metrics: metricsFrom({ snapshots, postMetrics: POST_METRICS }), snapshots, posted: POSTED, postMetrics: POST_METRICS, property, programs, ...extra });

describe('the facts', () => {
  it('counts follower change only when the series reaches back that far', () => {
    expect(followerChange(SNAPSHOTS, 'instagram', 30)).toBe(150);
    expect(followerChange(SNAPSHOTS, 'instagram', 90)).toBe(350);
    expect(followerChange(SNAPSHOTS, 'instagram', 365)).toBeNull();
    expect(followerChange(SNAPSHOTS, 'tiktok', 30)).toBeNull();
  });

  it('counts 30 days of posts: a cross-post to the Page counts, a story and an old post do not', () => {
    expect(output30d(POSTED, '2026-12-24')).toEqual({ instagram: 1, facebook: 1, x: 1 });
  });

  it('sums what the window\'s pieces reached, and keeps a field nobody reported as null', () => {
    expect(engagement30d(POST_METRICS, 'instagram', '2026-12-24')).toEqual({ pieces: 2, views: 400, reach: 250, likes: 6, comments: 1, shares: null, saves: 2 });
    expect(engagement30d(POST_METRICS, 'x', '2026-12-24')).toMatchObject({ pieces: 0, views: null });
  });

  it('reads site traffic from a weekly evidence file, and refuses a file without it', () => {
    expect(siteFromEvidence({ generatedFor: { end: '2026-12-20T23:59:59.999Z' }, traffic: { visitors: 99, pageviews: 365 } })).toEqual({ weekEnding: '2026-12-20', visitors: 99, pageviews: 365 });
    expect(siteFromEvidence({ generatedFor: { end: '2026-12-20' }, traffic: null })).toBeNull();
    expect(siteFromEvidence({ error: 'collector failed' })).toBeNull();
    expect(siteFromEvidence(null)).toBeNull();
  });
});

describe('ready or draft', () => {
  it('is a draft below the floor and says why', () => {
    const small = [snap('2026-12-24', { instagram: 4, facebook: 11, x: 1 })];
    const r = readiness(metricsFrom({ snapshots: small, postMetrics: [] }), programs.kitFloor);
    expect(r.ready).toBe(false);
    expect(r.reasons[0]).toBe('Our largest account has 11 followers; the floor for sending a kit is 1,000.');
    const kit = kitFor(small);
    expect(renderMediaKitMarkdown(kit)).toContain('**DRAFT, not for sending.**');
    expect(renderMediaKitHtml(kit)).toContain('<p class="draft">DRAFT, not for sending.');
    expect(renderMediaKitHtml(kit)).toContain('(draft)</title>');
  });

  it('is ready at the floor, with no draft stamp anywhere', () => {
    const kit = kitFor();
    expect(kit.ready).toBe(true);
    expect(kit.totalFollowers).toBe(1262);
    expect(renderMediaKitMarkdown(kit)).not.toMatch(/draft/i);
    for (const stamp of ['DRAFT', 'class="draft"', '(draft)']) expect(renderMediaKitHtml(kit)).not.toContain(stamp);
  });
});

describe('the pages', () => {
  it('are the same bytes for the same input', () => {
    expect(renderMediaKitMarkdown(kitFor())).toBe(renderMediaKitMarkdown(kitFor()));
    expect(renderMediaKitHtml(kitFor())).toBe(renderMediaKitHtml(kitFor()));
  });

  it('always say fan-made and unofficial, and show a dash for a number we do not collect', () => {
    const md = renderMediaKitMarkdown(kitFor());
    expect(md).toContain('not affiliated with, endorsed by or connected to Taylor Swift');
    expect(md).toContain('| Instagram | 1,250 | +150 | +350 | 1 | @longlivetscom |');
    expect(md).toContain('| TikTok | - | - | - | 0 | @long.live.taylor2 |');
    expect(md).toContain('| Instagram | 2 | 400 | 250 | 6 | 1 | - | 2 |');
    expect(md).toContain('Site traffic: on request.');
    expect(renderMediaKitHtml(kitFor())).toContain('not affiliated with, endorsed by or connected to Taylor Swift');
  });

  it('include the site week only when an evidence file gave one', () => {
    const md = renderMediaKitMarkdown(kitFor(SNAPSHOTS, { site: { weekEnding: '2026-12-20', visitors: 99, pageviews: 365 } }));
    expect(md).toContain('Site: 99 visitors and 365 pageviews in the week ending 2026-12-20');
  });

  it('escape a contact line in the HTML, and never turn anything but an https address into a link', () => {
    const html = renderMediaKitHtml(kitFor(SNAPSHOTS, { contact: '<script>alert(1)</script> "x"' }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &quot;x&quot;');
    expect(renderMediaKitHtml(kitFor(SNAPSHOTS, { contact: 'javascript:alert(1)' }))).not.toContain('href="javascript:');
    expect(renderMediaKitHtml(kitFor())).toContain('<a href="https://www.longlivets.com/support">');
  });

  it('have a partner section only when terms were handed in, and escape them', () => {
    expect(renderMediaKitMarkdown(kitFor())).not.toContain('How we work with partners');
    expect(renderMediaKitHtml(kitFor())).not.toContain('How we work with partners');
    const withRules = kitFor(SNAPSHOTS, { rules: ['Every paid post is labelled as paid.', 'No <b>bold</b> claims.'] });
    expect(renderMediaKitMarkdown(withRules)).toContain('## How we work with partners\n\n- Every paid post is labelled as paid.\n- No <b>bold</b> claims.\n');
    expect(renderMediaKitHtml(withRules)).toContain('<li>Every paid post is labelled as paid.</li>\n<li>No &lt;b&gt;bold&lt;/b&gt; claims.</li>');
  });

  it('carry no price, no email address and no script', () => {
    for (const page of [renderMediaKitMarkdown(kitFor()), renderMediaKitHtml(kitFor())]) {
      expect(page).not.toMatch(/\$\s?\d/);
      expect(page).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
      expect(page).not.toMatch(/<script/i);
    }
  });
});

describe('the committed files the kit is built from', () => {
  it('property.json holds public facts only: no price, no email, no partner terms, and the fan-made line', () => {
    const text = JSON.stringify({ ...property, _readme: '' });
    expect(text).not.toMatch(/\$\s?\d/);
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    expect(property.disclaimer).toMatch(/not affiliated with, endorsed by or connected to Taylor Swift/);
    expect('partnerRules' in property).toBe(false);
  });

  it('programs.json: every program has a source and a kind, and every requirement a metric the tracker knows', () => {
    const known = new Set(Object.keys(metricsFrom({ snapshots: SNAPSHOTS, postMetrics: [] }).values));
    expect(programs.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(programs.programs.length).toBeGreaterThan(5);
    for (const p of programs.programs) {
      expect(p.source, p.id).toMatch(/^https:\/\//);
      expect(['official', 'secondary'], p.id).toContain(p.sourceKind);
      expect(p.inviteOnly ? p.requirements.length === 0 : p.requirements.length > 0, p.id).toBe(true);
      for (const r of p.requirements) {
        expect(known.has(r.metric), `${p.id}: ${r.metric}`).toBe(true);
        expect(r.target, p.id).toBeGreaterThan(0);
      }
    }
    expect(known.has(programs.kitFloor.metric)).toBe(true);
  });
});
