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
import { captionLines, storyIssues } from './lib/story-facts.mjs';
import { endOfDay, storyWords, validateStoryItem } from './lib/story-item.mjs';
import { judgeStory, storyEvidence } from './lib/story-judge.mjs';
import { archive, AT, POST, posted, STILL, story, type Story } from './lib/story-test-item.ts';
import { loadStrategyParams, mergeParams } from './lib/strategy-params.mjs';
import { imageMediaOf } from './lib/video-library.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';

const issues = (item: Story, options: object = {}) => storyIssues(item, { archive: archive(), posted: posted(), ...options } as never).join('\n');
const withSlide = (item: Story, change: object): Story => { const slide = { ...item.slides[0], ...change }; return { ...item, slides: [slide], body: storyWords(slide) as string }; };

describe('the shape', () => {
  it('accepts all three kinds, each under the name of its day', async () => {
    for (const kind of ['day', 'nudge', 'pick'] as const) {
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
    ['no end at all', { expiresAt: undefined }, 'expiresAt'],
    ['a timing that may wait', { timing: 'evergreen' }, 'expiresAt'],
    ['an unknown target', { targets: ['tiktok'] }, 'targets'],
    ['two stills', { slides: [{}, {}] }, 'exactly one still'],
    ['another picture', { media: ['/social/a.jpg'] }, 'media'],
    ['a body that is not the still', { body: 'hello' }, 'body'],
    ['bound claims', { claims: [] }, 'claims'],
    ['no time', { scheduledAt: 'soon' }, 'scheduledAt'],
  ])('refuses %s', async (_n, change, message) => expect(validateStoryItem({ ...(await story()), ...change }).join('\n')).toContain(message));
  it('counts the day in UTC, whatever zone the time is written in', async () => {
    expect((await story('pick', { scheduledAt: '2027-03-13T20:00:00-07:00' })).pieceId).toBe('story-2027-03-14');
    expect(endOfDay('2027-12-31')).toBe('2028-01-01T00:00:00.000Z');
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
    await expect(story('day', { scheduledAt: '2027-03-14T17:00:00Z' })).rejects.toThrow('did not happen on this day');
    await expect(story('day', { scheduledAt: '2013-03-13T17:00:00Z' })).rejects.toThrow('of an earlier year');
    await expect(story('day', { story: 'vault-a' })).rejects.toThrow('did not happen on this day');
  });
  it('nudge: takes the newest post on Instagram and its own opening words', async () => {
    expect((await story('nudge')).slides[0].post).toBe(POST);
    expect((await story('nudge')).targets).toEqual(['instagram']);
    expect((await story('nudge', { title: undefined })).slides[0].title).toBe('my showgirl is on the list!! eight albums and she is one');
  });
  it.each([
    ['words the post does not open with', { title: 'eight albums' }, {}, 'must open the caption'],
    ['half a sentence', { title: 'my showgirl is' }, {}, 'must open the caption'],
    ['a post older than two days', { post: 'older-ig.json', title: 'older', scheduledAt: '2027-03-13T19:00:00Z' }, {}, 'at most 48 hours'],
    ['a post that does not exist', { post: 'gone.json' }, {}, 'there is no posted'],
    ['a post on X', { post: 'x.json', title: 'on x' }, {}, 'there is no posted'],
    ['Facebook, where the post may not be', { targets: ['facebook'] }, {}, 'Instagram only'],
    ['a post that was taken down', {}, { posted: posted({ handled: { [POST]: 'x' } }) }, 'taken down'],
    ['a post whose story was withdrawn', {}, { archive: archive().filter((s) => s.id !== 'vault-b') }, 'was withdrawn'],
    ['an era that does not exist', { eraId: 'nope' }, {}, 'no era'],
  ])('nudge: refuses %s', async (_n, brief, options, message) => { await expect(story('nudge', brief, options)).rejects.toThrow(message); });
  it('this or that: a fixed question and two real eras', async () => {
    expect((await story('pick')).body).toBe('This or that. One has to win. folklore or evermore. Reply with your pick');
    for (const brief of [{ title: 'Who wore it better?' }, { eras: ['folklore', 'folklore'] }, { eras: ['folklore', 'nope'] }]) await expect(story('pick', brief)).rejects.toThrow('PICK_LINES');
    expect(issues(withSlide(await story('pick'), { note: 'Vote in the poll' }))).toContain('the note must read');
    expect(issues(withSlide(await story('pick'), { options: ['folklore', 'Joe'] }))).toContain('PICK_LINES');
  });
  it('the alt text and the sources follow from the still', async () => {
    const item = await story();
    expect(issues({ ...item, altText: ['She was arrested'] })).toContain('the alt text must be');
    expect(issues({ ...item, sources: [] })).toContain('sources');
  });
  it('reads a caption without emoji, links, tags and credits', () => {
    expect(captionLines('one 🥹\n\n📸 via Heavy.\n#TaylorSwift\nlink in bio ✨\nlonglivets.com/?x\ntwo')).toEqual(['one', 'two']);
  });
});

describe('the draft gates and the judge', () => {
  let root: string;
  const params = mergeParams({ media: { allowedKinds: ['photo', 'story'] } });
  const check = async (item: Story, options = {}) => (await checkStoryDraft({ file: `${item.pieceId}.json`, data: item }, { allQueue: [], allFailed: [], params, root, archive: archive(), posted: posted(), ...options } as never)).join('\n');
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
  it('Tree may not approve a story, and the committed settings keep stories off', async () => {
    const q = 'social/queue/story-2027-03-13.json';
    expect(evaluateGate({ actor: 'x', pr: {}, commitAuthors: [], changes: [{ path: q, status: 'A', mode: '100644', size: 10 }], drafts: { [q]: await story() } } as never).problems.join('\n')).toContain('a story is not approved');
    const real = loadStrategyParams(path.resolve(import.meta.dirname, '../..'));
    expect([real.media.allowedKinds.includes('story'), real.stories.maxPerPlatformPerWeek]).toEqual([false, 5]);
    expect(AT.slice(0, 10)).toBe('2027-03-13');
  });
});
