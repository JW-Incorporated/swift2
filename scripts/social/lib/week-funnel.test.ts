// The owner's weekly block about reels, swipe posts and stories. GitHub is a fake.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { retiredComment } from '../retire-stale-drafts.mjs';
import { JUDGE_DIMENSIONS } from './judge-rubric.mjs';
import { mergeParams } from './strategy-params.mjs';
import { weekBlock } from './week-funnel.mjs';

const NOW = Date.parse('2026-12-14T10:05:00Z'); // a Monday
const ALL = { SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_CAROUSEL_ENABLED: 'true', SOCIAL_STORIES_ENABLED: 'true', GITHUB_REPOSITORY: 'o/r' };
const REELS = { SOCIAL_VIDEO_ENABLED: 'true', GITHUB_REPOSITORY: 'o/r' };
const params = mergeParams({ media: { allowedKinds: ['photo', 'reel', 'carousel', 'story'] } });
const judge = (low?: string) => ({ critique: { judge: { sig: 'x', scores: Object.fromEntries(JUDGE_DIMENSIONS.map((d: string) => [d, d === low ? 2 : 5])) } } });
const approval = { approval: { v: 5 } };
const reel = (reelId: string, over = {}) => ({ mediaKind: 'reel', reelId, ...judge(), ...over });
const story = (day: string, over = {}) => ({ mediaKind: 'story', pieceId: `story-${day}`, slides: [{ title: 'The Red Tour opens' }], ...judge(), ...over });

type Draft = { ref: string; state?: string; at?: string; item?: object | null; files?: string[]; tidied?: boolean };
function setUp({ drafts = [], made = [], posted = [], failed = [] }: { drafts?: Draft[]; made?: string[]; posted?: object[]; failed?: object[] }) {
  const root = mkdtempSync(path.join(tmpdir(), 'week-'));
  for (const [dir, list] of [['posted', [{ platform: 'x', postedAt: '2026-12-10T00:00:00Z' }, ...posted]], ['failed', failed]] as const) {
    mkdirSync(path.join(root, 'social', dir), { recursive: true });
    list.forEach((data, i) => writeFileSync(path.join(root, 'social', dir, `${i}.json`), JSON.stringify(data)));
  }
  const gh = vi.fn((args: string[]) => {
    const call = args.join(' ');
    if (args[0] === 'pr') return JSON.stringify(drafts.map((d, i) => ({ number: i + 1, headRefName: `tree/draft/${d.ref}`, state: d.state ?? 'MERGED', createdAt: d.at ?? '2026-12-09T10:00:00Z', files: (d.files ?? []).map((p) => ({ path: p })) })));
    if (call.includes('/runs?')) return JSON.stringify({ total_count: 1, workflow_runs: [{ id: 5, status: 'completed', conclusion: 'success', head_branch: 'main', head_repository: { full_name: 'o/r' }, created_at: '2026-12-09T09:00:00Z' }] });
    if (call.includes('/artifacts')) return JSON.stringify({ artifacts: made.map((id) => ({ name: `reel-made-${id}` })) });
    const comments = /issues\/(\d+)\/comments/.exec(call);
    if (comments) return JSON.stringify(drafts[Number(comments[1]) - 1].tidied ? [{ body: retiredComment('open 49h'), user: { type: 'Bot' } }] : []);
    const { item } = drafts[Number(/pull\/(\d+)\/head/.exec(call)![1]) - 1];
    if (!item) throw new Error('HTTP 404');
    return JSON.stringify({ content: Buffer.from(JSON.stringify(item)).toString('base64') });
  });
  return { gh, block: (over = {}) => weekBlock({ root, params, env: REELS, now: NOW, gh, log: () => {}, ...over } as never) as string };
}
const out = (item: object, platform: string, postedAt = '2026-12-11T18:00:00Z') => ({ ...item, platform, postedAt, url: `https://example.com/${platform}` });

describe('the weekly block', () => {
  it('says nothing, and asks nobody, about a format that is off', () => {
    const { gh, block } = setUp({ drafts: [{ ref: 'reel-a', item: reel('a') }, { ref: 'story-2026-12-10', item: story('2026-12-10') }] });
    expect(block({ env: {} })).toBe('');
    expect(block({ params: mergeParams(null) })).toBe('');
    expect(gh).not.toHaveBeenCalled();
    expect(block()).toContain('Reels: 1 made');
    expect(block()).not.toMatch(/Stor|Swipe/);
  });

  it('counts each step, gives the links, and says why a piece was turned down', () => {
    const { block } = setUp({
      drafts: [
        { ref: 'reel-week-2026-12-06', item: reel('week-2026-12-06', approval) },
        { ref: 'reel-too-vague', state: 'OPEN', item: reel('too-vague', judge('specific')) },
        { ref: 'reel-his-no', state: 'CLOSED', item: null },
        { ref: 'reel-no-answer', state: 'CLOSED', item: reel('no-answer'), tidied: true },
        { ref: 'reel-in-the-queue', item: reel('in-the-queue', approval) },
        { ref: 'reel-last-week', item: reel('last-week', approval), at: '2026-12-06T23:59:59Z' },
        { ref: 'reel-today', item: reel('today'), state: 'OPEN', at: '2026-12-14T09:00:00Z' },
        { ref: '2026-12-09', item: { mediaKind: 'photo' }, files: ['social/queue/photo-ig.json'] },
      ],
      made: ['week-2026-12-06', 'left-behind'],
      posted: [out(reel('week-2026-12-06'), 'instagram'), out(reel('week-2026-12-06'), 'facebook'), out(reel('old'), 'instagram', '2026-12-06T18:00:00Z')],
      failed: [{ ...reel('week-2026-12-06'), platform: 'tiktok', failedAt: '2026-12-11T18:00:00Z', failureReason: 'failed 3 time(s): HTTP 500 at api/v2' }],
    });
    const feedback = [{ action: 'reject', pr: 3, file: 'social/queue/his-no.json', reason: 'wrong `photo` @everyone' }];
    const text = block({ feedback });
    expect(text).toBe([
      '**Reels, December 7 to December 13**',
      'Reels: 6 made, 4 passed the judge, 2 approved, 1 posted, 1 still on the way',
      '- Posted: "week 2026-12-06" on [Instagram](https://example.com/instagram), [Facebook](https://example.com/facebook)',
      '- Turned down or not sent: "too vague" (the judge: too vague or not backed up); "his no" (you said no: wrong photo everyone); "no answer" (nobody approved it within two days); "left behind" (it was made but never became a draft); "week 2026-12-06", not on TikTok (the platform did not take it)',
    ].join('\n'));
  });

  it('starts with the format that made pieces and posted none; one block for all of them', () => {
    const { block } = setUp({
      drafts: [
        { ref: 'story-2026-12-10', state: 'CLOSED', item: story('2026-12-10'), tidied: true },
        { ref: 'by-hand', item: reel('by-hand', approval), files: ['social/queue/by-hand.json', 'apps/web/public/social/library/reels/by-hand.jpg'] },
      ],
      posted: [out(reel('by-hand'), 'instagram')],
    });
    const lines = block({ env: ALL }).split('\n');
    expect(lines.slice(0, 2)).toEqual(['**Stories are not getting out: 1 made, none posted.**', '**Reels, Swipe posts, Stories, December 7 to December 13**']);
    expect(lines).toContain('Swipe posts: 0 made, 0 passed the judge, 0 approved, 0 posted');
    expect(lines.filter((l) => l.startsWith('**'))).toHaveLength(2);
  });

  it('does not count a closed draft as approved, even when its item carries an approval', () => {
    const { block } = setUp({ drafts: [{ ref: 'reel-closed', state: 'CLOSED', item: reel('closed', approval) }] });
    expect(block()).toContain('Reels: 1 made, 1 passed the judge, 0 approved, 0 posted');
  });

  it('gives no link to a story, which is gone after a day', () => {
    const { block } = setUp({ posted: [out(story('2026-12-10'), 'instagram')] });
    expect(block({ env: ALL })).toContain('- Posted: "The Red Tour opens" on Instagram');
  });

  it.each([
    ['GitHub does not answer', { gh: () => { throw new Error('HTTP 502'); } }],
    ['the list of drafts is cut off', { gh: () => JSON.stringify(Array.from({ length: 300 }, () => ({}))) }],
    ['the records are not there', { root: path.join(tmpdir(), 'no-such-folder') }],
  ])('says so instead of showing zeros when %s', (_name, over) => {
    const text = setUp({}).block(over);
    expect(text).toContain('could not be read');
    expect(text).not.toMatch(/\d/);
  });
});
