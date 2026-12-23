// What may be on a daily story: its shape, its words, its look and the draft gates.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkStoryDraft } from './check-drafts.mjs';
import { judgeItem } from './judge-drafts.mjs';
import { contentHash, mediaUrlFor } from './lib/queue.mjs';
import { validateQueueItem } from './lib/queue-schema.mjs';
import { hasOwnLane } from './lib/reel-item.mjs';
import { storyIssues } from './lib/story-facts.mjs';
import { endOf, storyWords, validateStoryItem } from './lib/story-item.mjs';
import { judgeStory, storyEvidence } from './lib/story-judge.mjs';
import { archive, AT, STILL, story, type Story } from './lib/story-test-item.ts';
import { loadStrategyParams, mergeParams } from './lib/strategy-params.mjs';
import { imageMediaOf } from './lib/video-library.mjs';
import { storyPage } from './story/page.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';
import { treeReelRefusal } from './lib/reel-approval.mjs';

const issues = (item: Story, options: object = {}) => storyIssues(item, { archive: archive(), ...options } as never).join('\n');
const withSlide = (item: Story, change: object): Story => { const slide = { ...item.slides[0], ...change }; return { ...item, slides: [slide], body: storyWords(slide) as string }; };

describe('the shape', () => {
  it('accepts both kinds, each under the name of its day', async () => {
    for (const kind of ['day', 'pick'] as const) {
      const item = await story(kind);
      expect(validateStoryItem(item, { file: 'story-2027-03-13.json' })).toEqual([]);
      expect(validateQueueItem(item, { file: 'story-2027-03-13.json' } as never)).toEqual([]);
      expect(issues(item)).toBe('');
      expect(item).not.toHaveProperty('approval');
    }
  });
  it.each([
    ['another name than its day', { pieceId: 'story-2027-03-14' }, 'pieceId'],
    ['a life beyond its day', { expiresAt: '2027-03-15T00:00:00.000Z' }, 'expiresAt'],
    ['the old end of the day, for "on this day"', { expiresAt: '2027-03-14T00:00:00.000Z' }, '2027-03-13T16:00:00.000Z'],
    ['no end at all', { expiresAt: undefined }, 'expiresAt'],
    ['a timing that may wait', { timing: 'evergreen' }, 'expiresAt'],
    ['an unknown target', { targets: ['tiktok'] }, 'targets'],
    ['Facebook, which is off until the first live story has been looked at', { targets: ['instagram', 'facebook'] }, 'targets'],
    ['a kind that does not exist', { slides: [{ kind: 'nudge' }] }, 'of kind day, pick'],
    ['two stills', { slides: [{}, {}] }, 'exactly one still'],
    ['another picture', { media: ['/social/a.jpg'] }, 'media'],
    ['a body that is not the still', { body: 'hello' }, 'body'],
    ['bound claims', { claims: [] }, 'claims'],
    ['no time', { scheduledAt: 'soon' }, 'scheduledAt'],
  ])('refuses %s', async (_n, change, message) => expect(validateStoryItem({ ...(await story()), ...change }).join('\n')).toContain(message));
  it.each([
    ['day', '08:00:00', '12:00:00', ['00:00:00', '07:59:59', '12:00:01', '23:00:00']],
    ['pick', '08:00:00', '20:00:00', ['00:00:00', '07:59:59', '20:00:01']],
  ] as const)('a "%s" story is planned from %s to %s UTC only', async (kind, from, to, outside) => {
    for (const time of [from, to]) expect(validateStoryItem(await story(kind, { scheduledAt: `2027-03-13T${time}Z` }))).toEqual([]);
    for (const time of outside) await expect(story(kind, { scheduledAt: `2027-03-13T${time}Z` })).rejects.toThrow('must be planned between 8:00');
  });
  it('counts the day in UTC, whatever zone the time is written in', async () => {
    expect((await story('pick', { scheduledAt: '2027-03-13T23:00:00-11:00' })).pieceId).toBe('story-2027-03-14');
    expect([endOf('2027-12-31', 'pick'), endOf('2027-12-31', 'day')]).toEqual(['2028-01-01T00:00:00.000Z', '2027-12-31T16:00:00.000Z']);
  });
  it('signs every word and the picture, comes from the LFS host, and is no photo post', async () => {
    const item = await story();
    for (const change of [{ title: 'x' }, { sha256: 'f'.repeat(64) }]) expect(contentHash({ ...item, slides: [{ ...item.slides[0], ...change }] })).not.toBe(contentHash(item));
    expect(contentHash({ ...item, expiresAt: 'x' })).not.toBe(contentHash(item));
    expect(mediaUrlFor(item.media[0])).toContain('media.githubusercontent.com');
    expect([hasOwnLane(item), imageMediaOf(item)]).toEqual([true, []]);
  });
});

describe('the words', () => {
  it('on this day: only a story of this very day, copied', async () => {
    const item = await story();
    expect(issues(withSlide(item, { title: 'The Red Tour sells out' }))).toContain('headline is not');
    expect(issues(withSlide(item, { kicker: 'March 13, 2012' }))).toContain('the date must read');
    expect(issues(item, { archive: archive().slice(0, 2) })).toContain('not in the archive');
    const held = archive(); held[2].hold = 'unconfirmed (rumor)';
    expect(issues(item, { archive: held })).toContain('unconfirmed');
    await expect(story('day', { scheduledAt: '2027-03-14T09:00:00Z' })).rejects.toThrow('did not happen on this day');
    await expect(story('day', { scheduledAt: '2013-03-13T09:00:00Z' })).rejects.toThrow('of an earlier year');
    await expect(story('day', { story: 'vault-a' })).rejects.toThrow('did not happen on this day');
  });
  it('this or that: a fixed question and two real eras', async () => {
    expect((await story('pick')).body).toBe('This or that. One has to win. folklore or evermore. Reply with your pick');
    for (const brief of [{ title: 'Who wore it better?' }, { eras: ['folklore', 'folklore'] }, { eras: ['folklore', 'nope'] }]) await expect(story('pick', brief)).rejects.toThrow('PICK_LINES');
    expect(issues(withSlide(await story('pick'), { note: 'Vote in the poll' }))).toContain('PICK_LINES');
    expect(issues(withSlide(await story('pick'), { options: ['folklore', 'Joe'] }))).toContain('PICK_LINES');
  });
  it('the call to reply is plain text: nothing that looks like a button', async () => {
    const html = storyPage((await story('pick')).slides as never);
    expect(html).toContain('<div class="note">Reply with your&nbsp;pick</div>');
    expect(html).not.toContain('class="pill"');
    expect((await story('pick', { title: 'Which era are you in today?' })).altText[0]).toContain('today? folklore or evermore');
  });
  it('the alt text and the sources follow from the still', async () => {
    const item = await story();
    expect(issues({ ...item, altText: ['She was arrested'] })).toContain('the alt text must be');
    expect(issues({ ...item, sources: [] })).toContain('sources');
    const alt = (eras: string[]) => story('pick', { eras }).then((s) => s.altText[0]);
    expect(await alt(['tloas', 'red'])).toMatch(/^Slide in the colors of The Life of a Showgirl era\. It reads: /);
    expect(await alt(['red', 'tloas'])).toMatch(/^Slide in the colors of the Red era\. It reads: /);
  });
});

describe('the draft gates and the judge', () => {
  let root: string;
  const params = mergeParams({ media: { allowedKinds: ['photo', 'story'] } });
  /** Checked the day before the story goes out: by the real clock it is "too late" from its own day on. */
  const check = async (item: Story, options = {}) => (await checkStoryDraft({ file: `${item.pieceId}.json`, data: item }, { allQueue: [], allFailed: [], params, root, archive: archive(), now: Date.parse(AT) - 86_400_000, ...options } as never)).join('\n');
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'story-'));
    await mkdir(path.join(root, 'apps/web/public/social/library/stories'), { recursive: true });
    await writeFile(path.join(root, 'apps/web/public', (await story()).media[0]), STILL);
  });
  afterEach(() => rm(root, { recursive: true, force: true }));
  it('pass a sound draft and refuse the rest', async () => {
    const item = await story();
    expect(await check(item)).toBe('');
    expect(await check(item, { params: mergeParams(null) })).toContain('not allowed yet');
    expect(await check(item, { requireJudge: true })).toContain('judge');
    expect(await check(item, { archive: [] })).toContain('not in the archive');
    expect(await check(item, { allPosted: [{ file: 'old.json', data: item }] })).toContain('a day has one story');
    expect(await check(item, { allFailed: [{ file: 'old.json', data: { ...item, pieceId: 'story-2027-03-01', scheduledAt: '2027-03-01T17:00:00Z' } }] })).toContain('the same words');
    await writeFile(path.join(root, 'apps/web/public', item.media[0]), 'other');
    expect(await check(item)).toContain('is not the picture');
  });
  it('the judge sees the approved still and what it rests on', async () => {
    const { default: sharp } = await import('sharp');
    const real = await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#333' } }).jpeg().toBuffer();
    const item = await story('day', {}, { render: async () => [real] });
    const evidence = await storyEvidence(item, { read: async () => real, sources: async () => 'STORY vault-c:\nx' } as never);
    expect(evidence.sheets).toHaveLength(2);
    await expect(storyEvidence(item, { read: async () => STILL, sources: async () => '' } as never)).rejects.toThrow('not the approved picture');
    const ok = { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5, onVoice_reason: '', specific_reason: '', formula_reason: '', notEmbarrassed_reason: '', framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: '' };
    const claude = vi.fn(async () => ({ status: 'ok', data: ok }));
    const judged = await judgeItem(item, { storyJudge: (i: Story, o: object) => judgeStory(i, { ...o, evidence: async () => evidence } as never), claude } as never);
    expect(judged.outcome.status).toBe('ok');
    expect(claude).toHaveBeenCalledTimes(1);
  });
  it('the first stories are the owner\'s, and the committed settings allow stories', async () => {
    const q = 'social/queue/story-2027-03-13.json';
    expect(evaluateGate({ actor: 'x', pr: {}, commitAuthors: [], changes: [{ path: q, status: 'A', mode: '100644', size: 10 }], drafts: { [q]: await story() } } as never).problems.join('\n')).not.toContain('a story is not approved');
    expect(treeReelRefusal({ kind: 'story', posted: [], key: 'k', judgeKey: 'j' } as never)).toEqual({ wait: true, reason: expect.stringContaining('he approves the first 5 stories') });
    const real = loadStrategyParams(path.resolve(import.meta.dirname, '../..'));
    expect([real.media.allowedKinds.includes('story'), real.stories.maxPerPlatformPerWeek]).toEqual([true, 5]);
    expect(AT.slice(0, 10)).toBe('2027-03-13');
  });
});
