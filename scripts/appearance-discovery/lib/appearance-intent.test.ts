import { describe, expect, it } from 'vitest';
import { buildAppearanceIntent, hasContentBeyondTitle, verifiedDescription } from './appearance-intent.mjs';
import { validateIntent } from '../../social/lib/inbox.mjs';

const NOW = new Date('2026-08-25T13:40:00Z');

const candidate = (overrides = {}) => ({
  videoId: 'dQw4w9WgXcQ',
  title: 'Taylor Swift Performs "Fortnight" Live at the VMAs',
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  channelName: 'Republic Records',
  channelWhy: "Taylor's label",
  published: '2026-08-25T12:00:00Z',
  rule: 'taylor-swift',
  description: '',
  ...overrides,
});

// This is the actual T6 acceptance property (spec AC#3): appearance-discovery
// FILE mode writes an intent and its intake issue, and zero files under
// social/queue/. discover.mjs's FILE-mode block (Tree Overhaul T6,
// 2026-09-12) calls exactly this pure function to build what it writes to
// social/inbox/ — it no longer imports or calls anything queue-shaped.
describe('buildAppearanceIntent (appearance-discovery FILE mode, Tree Overhaul T6 — no captions, no social/queue/ writes)', () => {
  it('builds a valid, schema-consistent v:1 intent with no body/caption text of any kind', () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW, issueNumber: 4321 });
    expect(validateIntent(intent)).toEqual([]);
    expect(intent.v).toBe(1);
    expect(intent.lane).toBe('appearance');
    expect(intent.source).toBe('appearance-discovery');
    expect(intent.status).toBe('open');
    expect(intent).not.toHaveProperty('body');
    expect(JSON.stringify(intent)).not.toContain('social/queue');
  });

  it('restates only the RSS metadata the feed itself already asserts — no claim about the video content', () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW, issueNumber: 4321 });
    expect(intent.facts).toEqual({
      channelName: 'Republic Records',
      videoTitle: 'Taylor Swift Performs "Fortnight" Live at the VMAs',
      publishedAt: '2026-08-25T12:00:00Z',
      videoId: 'dQw4w9WgXcQ',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });
  });

  it("links.issue points at the intake issue already filed for the same candidate", () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW, issueNumber: 4321 });
    expect(intent.links).toEqual({ pr: null, issue: 4321 });
  });

  it('defaults links.issue to null for a dry-run preview (no issue actually filed)', () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW });
    expect(intent.links).toEqual({ pr: null, issue: null });
  });

  it('sets a 48h deadline from createdAt (T6 spec: an appearance is stale almost immediately)', () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW, issueNumber: 1 });
    expect(intent.createdAt).toBe(NOW.toISOString());
    expect(intent.deadline).toBe(new Date(NOW.getTime() + 48 * 60 * 60 * 1000).toISOString());
  });

  it('ids the intent deterministically from the date and the videoId', () => {
    const intent = buildAppearanceIntent(candidate(), { now: NOW, issueNumber: 1 });
    expect(intent.id).toBe('appearance-2026-08-25-dQw4w9WgXcQ');
  });
});

// Issue #7535 — the appearance side door must not hand Tree an intent whose
// only fact is a video title. 2 of the week of 2026-12-07's 12 fast-lane
// declines (GMA 12-02, TODAY 12-06) were exactly that: "the only fact is a
// video title, and any caption would embellish it". The gate is
// `hasContentBeyondTitle`; discover.mjs writes nothing when it is false.
describe('bare-title suppression (issue #7535)', () => {
  const REAL_PROSE =
    'Robin Roberts sits down with Taylor Swift to talk about her wedding plans, the making of her new record and what she makes of AI in music.';

  it('reports no verified content for a candidate whose feed gave no description at all', () => {
    const c = candidate({ description: '' });
    expect(verifiedDescription(c)).toBe('');
    expect(hasContentBeyondTitle(c)).toBe(false);
  });

  it('reports no verified content when the description is only links, timestamps and subscribe boilerplate', () => {
    const c = candidate({
      channelName: 'TODAY',
      description:
        'SUBSCRIBE to TODAY: https://www.youtube.com/user/TODAY 00:00 Intro 01:12 Golden Globe nods | Follow us on Instagram: https://instagram.com/todayshow #TODAY #GoldenGlobes',
    });
    expect(verifiedDescription(c)).toBe('');
    expect(hasContentBeyondTitle(c)).toBe(false);
  });

  it('reports no verified content when the description merely restates the title', () => {
    const c = candidate({ description: `${candidate().title}.` });
    expect(hasContentBeyondTitle(c)).toBe(false);
  });

  it('keeps the prose segment of a real description and drops the promo tail', () => {
    const c = candidate({
      channelName: 'Good Morning America',
      description: `${REAL_PROSE} WATCH MORE: https://gma.abc/full SUBSCRIBE to GMA: https://bit.ly/gma #GMA`,
    });
    expect(verifiedDescription(c)).toBe(REAL_PROSE);
    expect(hasContentBeyondTitle(c)).toBe(true);
  });

  it("treats Taylor's own channel as first-party content even with an empty description", () => {
    expect(hasContentBeyondTitle(candidate({ rule: 'all-uploads', description: '' }))).toBe(true);
  });

  it('writes facts.videoDescription when the feed supplied verified prose, and the intent still validates', () => {
    const intent = buildAppearanceIntent(candidate({ description: REAL_PROSE }), {
      now: NOW,
      issueNumber: 4321,
    });
    expect(validateIntent(intent)).toEqual([]);
    expect(intent.facts.videoDescription).toBe(REAL_PROSE);
    expect(intent).not.toHaveProperty('body');
  });

  it('omits facts.videoDescription entirely rather than writing an empty string', () => {
    const intent = buildAppearanceIntent(candidate({ description: '   ' }), { now: NOW });
    expect(intent.facts).not.toHaveProperty('videoDescription');
    expect(validateIntent(intent)).toEqual([]);
  });

  it('restates the description verbatim — it never writes a sentence of its own', () => {
    const intent = buildAppearanceIntent(candidate({ description: REAL_PROSE }), { now: NOW });
    expect(REAL_PROSE).toContain(intent.facts.videoDescription);
  });
});
