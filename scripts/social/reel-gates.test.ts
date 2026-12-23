// A reel through the gates before the poster: its shape, the draft checks, what the approval signs, the judge.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkDraft, checkReelDraft } from './check-drafts.mjs';
import { judgeItem } from './judge-drafts.mjs';
import { rewriteItem } from './rewrite-drafts.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';
import { buildJudgeRecord, checkJudge } from './lib/judge-rubric.mjs';
import { contentHash, contentHashPayload, mediaDigest, mediaUrlFor } from './lib/queue.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { judgedContent, validateReelItem } from './lib/reel-item.mjs';
import { clueSourceText } from './lib/clue-source.mjs';
import { SERIES } from './lib/blank-spaces-series.mjs';
import { chapterText, ownerOnlyProof } from './lib/owner-only-proof.mjs';
import { judgeReel, readSources, reelEvidence } from './lib/reel-judge.mjs';
import { mergeParams, validateStrategyParams } from './lib/strategy-params.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';

/** Not accepted, whatever the constant says on the day this runs. */
vi.mock('./lib/reel-policy.mjs', async (original) => ({ ...(await original<typeof import('./lib/reel-policy.mjs')>()), REEL_PLAN_ACCEPTED: false }));

const ALLOWED = mergeParams({ media: { allowedKinds: ['photo', 'reel'] } });
const critique = { v: 1, scores: { onStrategy: 4, onVoice: 4, specific: 4, mediaEarnsItsPlace: 4, notEmbarrassed: 4 }, total: 20, rationale: 'a tour of the site', rulesChecked: ['L001'], revision: 1 };
const sound = (overrides = {}) => reelItem({ critique, ...overrides });
const scores = { onVoice: 5, specific: 4, formula: 5, notEmbarrassed: 4 };

let root: string;
const savedEnv = { ...process.env };
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'reel-path-'));
  for (const d of ['queue', 'posted', 'failed']) await mkdir(path.join(root, 'social', d), { recursive: true });
  await mkdir(path.join(root, 'apps/web/public/social/library/reels'), { recursive: true });
  await writeFile(path.join(root, 'apps/web/public/social/library/reels/twelve-worlds.jpg'), 'poster');
});
afterEach(async () => {
  vi.unstubAllGlobals();
  process.env = { ...savedEnv };
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

describe('the item', () => {
  it('a sound one has no findings', () => expect(validateReelItem(sound(), { file: 'twelve-worlds.json' })).toEqual([]));
  it.each([
    ['another file name', {}, 'other.json', /must be named/],
    ['a double hyphen in the id', { reelId: 'a--instagram' }, undefined, /reelId/],
    ['an unknown target', { targets: ['x'] }, undefined, /targets/],
    ['no sources', { sources: [] }, undefined, /sources/],
    ['no on-screen text', { onScreenText: [] }, undefined, /onScreenText/],
    ['a dated piece without a date', { timing: 'dated' }, undefined, /expiresAt/],
    ['a file over 8 MB', { video: { ...sound().video, bytes: 8 * 1024 * 1024 + 1 } }, undefined, /8 MB/],
    ['a path as its video', { media: ['/social/library/reels/twelve-worlds.mp4'] }, undefined, /poster still/],
  ])('refuses %s', (_n, change, file, why) => expect(validateReelItem(sound(change), { file }).join(' ')).toMatch(why));
});

describe('draft gates', () => {
  const check = (item: ReturnType<typeof sound>, extra = {}) => checkReelDraft({ file: 'twelve-worlds.json', data: item }, { allQueue: [], params: ALLOWED, ...extra });
  it('needs no X or Instagram sibling', async () => expect(await check(sound({ campaign: 'launch:worlds' }))).toEqual([]));
  it('is refused while reels are not an allowed kind, and the shipped settings are sound', async () => {
    expect(validateStrategyParams(JSON.parse(await readFile(path.resolve('social/strategy-params.json'), 'utf8')))).toEqual([]);
    expect((await check(sound(), { params: mergeParams({ media: { allowedKinds: ['photo'] } }) })).join(' ')).toContain('not allowed yet');
  });
  it('refuses the same video under another name', async () => {
    const posted = [{ file: 'old--instagram.json', data: sound({ reelId: 'old' }) }];
    expect((await check(sound(), { allPosted: posted })).join(' ')).toContain('goes out once');
  });
  it.each([['posted', 'allPosted'], ['given up, so perhaps live', 'allFailed'], ['queued', 'allQueue']])('refuses the caption of a reel that is %s', async (_n, where) => {
    const other = sound({ reelId: 'other', video: { ...reelItem().video, sha256: 'b'.repeat(64) }, body: ` ${sound().body}\n` });
    const extra = { allFailed: [], [where]: [{ file: 'other.json', data: other }] };
    expect((await check(sound(), extra)).join(' ')).toContain('every reel needs its own');
    expect(await check(sound({ body: 'a whole other world for every era, and i keep getting lost 🧡' }), extra)).toEqual([]);
  });
  it('a reel does not complete a photo pair', async () => {
    const photo = { platform: 'x', body: 'a photo', campaign: 'launch:worlds', scheduledAt: new Date().toISOString(), media: [] };
    const base = { openerContext: [], recentIg: [], allPosted: [] };
    const target = { file: 'p-x.json', data: photo };
    const alone = await checkDraft(target, { ...base, allQueue: [] } as never);
    const withReel = await checkDraft(target, { ...base, allQueue: [{ file: 'twelve-worlds.json', data: sound({ campaign: 'launch:worlds', platform: 'instagram' }) }] } as never);
    expect(withReel).toEqual(alone);
  });
});

describe('what is signed', () => {
  it('leaves the signed payload of every other item as it was', () => {
    const photo = { platform: 'x', body: 'b', media: [], scheduledAt: 's', reelId: 'ignored', sources: ['ignored'] };
    expect(Object.keys(contentHashPayload(photo))).toEqual(['platform', 'body', 'media', 'altText', 'scheduledAt', 'campaign']);
  });
  it.each([
    ['the video', { video: { ...reelItem().video, sha256: 'f'.repeat(64) } }],
    ['a target', { targets: ['instagram'] }],
    ['the expiry', { expiresAt: '2030-01-01T00:00:00Z' }],
    ['the source stories', { sources: ['other'] }],
    ['the on-screen text', { onScreenText: ['other'] }],
  ])('changes with %s', (_n, change) => {
    const item = sound();
    expect(contentHash({ ...item, ...change })).not.toBe(contentHash(item));
  });
  it('Tree\'s approval workflow refuses a reel until the owner decides, and any video file', () => {
    const gate = (file: string) => evaluateGate({
      actor: 'sffan15-sys', commitAuthors: ['sffan15-sys'],
      pr: { state: 'open', base: 'main', cross: false, headRef: 'tree/draft/2026-12-13', headSha: 'a'.repeat(40), author: 'sffan15-sys' },
      changes: [{ status: 'A', path: 'social/queue/twelve-worlds.json', mode: '100644', size: 900 }, { status: 'A', path: file, mode: '100644', size: 130 }],
      drafts: { 'social/queue/twelve-worlds.json': sound({ media: [file.replace('apps/web/public', '')] }) },
    } as never);
    const still = gate('apps/web/public/social/library/reels/twelve-worlds.jpg');
    expect(still.ok).toBe(false);
    expect(still.problems).toEqual([expect.stringContaining('nobody has decided yet')]);
    expect(gate('apps/web/public/social/library/reels/twelve-worlds.mp4').problems.join(' ')).toContain('outside social/queue');
  });
  it('reads nothing outside the social media folder', async () => {
    await writeFile(path.join(root, 'secret.txt'), 'secret');
    await writeFile(path.join(root, 'apps/web/public/other.jpg'), 'other');
    const read = mediaReader(root);
    expect(read('/social/library/reels/twelve-worlds.jpg')?.toString()).toBe('poster');
    for (const out of ['/social/../../../../secret.txt', '/social/../other.jpg', '/other.jpg', '../../../secret.txt', '/social', '']) expect(read(out)).toBeNull();
    expect(mediaDigest(sound({ media: ['/social/../../../../secret.txt'] }), read)).toBeNull();
  });
  it('the poster comes from the LFS host', () => expect(mediaUrlFor('/social/library/reels/a.jpg')).toContain('media.githubusercontent.com'));
});

describe('the judge', () => {
  const checks = { framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: 'because' };
  const answer = (change = {}) => vi.fn(async () => ({ status: 'ok', data: { ...scores, ...checks, ...change } }));
  const evidence = async () => ({ sheets: [Buffer.from('a'), Buffer.from('b')], sourceText: 'STORY red-era-opens:\nTitle: red\n\nSTORY tloas-cover:\nTitle: cover', bytes: REEL_BYTES });

  it('gets both frame sheets, the caption, the on-screen text and the stories', async () => {
    const claude = answer();
    expect(await judgeReel(sound(), { claude, evidence } as never)).toMatchObject({ status: 'ok', scores });
    const call = (claude.mock.calls as unknown[][])[0][0] as { images: unknown[]; user: string };
    expect(call.images).toHaveLength(2);
    for (const part of [sound().body, 'twelve worlds', 'STORY red-era-opens']) expect(call.user).toContain(part);
  });
  it('gives no score, and does not ask, when the evidence cannot be read', async () => {
    const claude = answer();
    const result = await judgeReel(sound(), { claude, evidence: async () => { throw new Error('no frames'); } } as never);
    expect(result).toMatchObject({ status: 'invalid', reason: expect.stringContaining('no frames') });
    expect(claude).not.toHaveBeenCalled();
  });
  it.each([
    ['a frame sheet', { sheets: [Buffer.from('a')] }, {}],
    ['an empty frame sheet', { sheets: [Buffer.from('a'), Buffer.alloc(0)] }, {}],
    ['a source story', { sourceText: 'STORY red-era-opens:\nTitle: red' }, {}],
    ['the on-screen text', {}, { onScreenText: [] }],
    ['the caption', {}, { body: ' ' }],
  ])('is not asked when %s is missing, whatever it would have answered', async (_n, change, item) => {
    const claude = answer();
    const result = await judgeReel(sound(item), { claude, evidence: async () => ({ ...(await evidence()), ...change }) } as never);
    expect(result.status).toBe('invalid');
    expect(claude).not.toHaveBeenCalled();
  });
  it.each([['framesReadable', 'notEmbarrassed'], ['claimsSupported', 'specific'], ['onScreenTextMatches', 'notEmbarrassed'], ['noSiteError', 'notEmbarrassed']])('a failed %s blocks approval', async (check, dim) => {
    const result = await judgeReel(sound(), { claude: answer({ [check]: false }), evidence } as never);
    expect(result.scores?.[dim as 'specific']).toBe(1);
  });

  it('refuses evidence that is out of bounds, differs from the draft, or has no frames', async () => {
    const good = { findings: [], video: { ...sound().video } };
    const parts = (change = {}) => ({ download: async () => REEL_BYTES, inspect: async () => structuredClone(good), sheetsOf: async () => [Buffer.from('a'), Buffer.from('b')], sources: async () => 'text', ...change }) as never;
    expect((await reelEvidence(sound(), parts())).sheets).toHaveLength(2);
    await expect(reelEvidence(sound(), parts({ sheetsOf: async () => [Buffer.from('a')] }))).rejects.toThrow(/frames/);
    await expect(reelEvidence(sound(), parts({ inspect: async () => ({ findings: ['too long'], video: good.video }) }))).rejects.toThrow(/too long/);
    await expect(reelEvidence(sound(), parts({ inspect: async () => ({ findings: [], video: { ...good.video, durationSec: 19 } }) }))).rejects.toThrow(/durationSec/);
  });
  it('reads curated and live stories, and refuses one that is gone', async () => {
    const readers = { siteText: async (id: string) => (id === 'old' ? `Title: old ${'x'.repeat(40)}` : id === 'long' ? 'x'.repeat(20_001) : id === 'stub' ? 'Title: stub' : ''), livePayload: async () => ({ items: [{ id: 'l1', storyId: 's1', headline: 'live one', status: 'reported', redlineOk: true }] }) };
    expect(await readSources(['old', 's1'], readers as never)).toMatch(/Title: old[\s\S]*live one\nStatus: reported/);
    // A clue film names its clue, which is no story of the vault; a theory nobody confirmed stays unreadable.
    expect(await readSources(['clue-seven-palm-trees'], readers as never)).toMatch(/^STORY clue-seven-palm-trees:\nTitle: [\s\S]*palm trees[\s\S]*What it turned out to be/);
    await expect(readSources(['clue-nobody-knows'], readers as never)).rejects.toThrow(/not on the site/);
    expect(clueSourceText('clue-x', [{ id: 'clue-x', title: 'A door', confirmed: false, plant: { what: 'a' }, payoff: { what: 'b' } }] as never)).toBe('');
    for (const id of ['long', 'stub']) await expect(readSources([id], readers as never)).rejects.toThrow(/whole story/);
    await expect(readSources(['gone'], readers as never)).rejects.toThrow(/withdrawn/);
  });

  it('reads the chapters and the checked words behind a hand-made reel, and nothing more for any other', async () => {
    const parts = { download: async () => REEL_BYTES, inspect: async () => ({ findings: [], video: { ...sound().video } }), sheetsOf: async () => [Buffer.from('a'), Buffer.from('b')], sources: async () => 'the stories' };
    const read = async (change = {}) => (await reelEvidence(sound(change), parts as never)).sourceText;
    expect(await read()).toBe('the stories');
    expect(await read({ reelId: 'blank-spaces-2026-12-15' })).toMatch(/^the stories\n\n[\s\S]*single-2013[^\n]*she was single, 2013-01-07 to 2015-03-01\n[^\n]*Shake It Off, Blank Space, Bad Blood/);
    for (const [reelId, { name }] of Object.entries(SERIES)) expect(ownerOnlyProof(sound({ reelId }) as never)).toMatch(new RegExp(`${name ? `with ${name}` : 'she was single'}, [\\s\\S]*Sources: `));
  });

  it('takes what stands behind a hand-made reel from main only, whatever else its draft says', async () => {
    const own = { proof: { says: 'x', quote: 'PLANTED' }, chapters: ['rel-alwyn'], claims: ['PLANTED'], evidence: 'PLANTED', sourceText: 'PLANTED', why: 'PLANTED' };
    const draft = { reelId: 'blank-spaces-2026-12-15' };
    expect(ownerOnlyProof(sound({ ...draft, ...own }) as never)).toBe(ownerOnlyProof(sound(draft) as never));
    const parts = { download: async () => REEL_BYTES, inspect: async () => ({ findings: [], video: { ...sound().video } }), sheetsOf: async () => [Buffer.from('a'), Buffer.from('b')], sources: async () => 'the stories' };
    const read = async (change: object) => (await reelEvidence(sound(change), parts as never)).sourceText;
    expect(await read({ ...draft, ...own })).toBe(await read(draft));
    expect(await read(own)).toBe('the stories');
  });

  it('tells the judge what the map holds, and names a chapter it does not know', () => {
    expect(ownerOnlyProof(sound({ reelId: 'blank-spaces' }) as never)).toMatch(/10 relationships, 8 single stretches and 39 songs[\s\S]*The list the film shows: Calvin Harris 2015-03-01 to 2016-06-01; Tom Hiddleston[\s\S]*Travis Kelce 2023-09-24 to today\n[\s\S]*Sources: CBS News/);
    expect(() => chapterText('single-1999')).toThrow(/"single-1999" is not a chapter of "Blank Spaces"/);
  });

  it('a score does not survive a new video, new on-screen text or a new caption', async () => {
    const { item } = await judgeItem(sound(), { reelJudge: async () => ({ status: 'ok', scores, reasons: {} }) } as never);
    expect(checkJudge(item, { required: true })).toEqual([]);
    for (const change of [{ video: { ...item.video, sha256: 'e'.repeat(64) } }, { onScreenText: ['new'] }, { body: 'new' }]) {
      expect(checkJudge({ ...item, ...change }, { required: true }).join(' ')).toContain('re-run the judge');
    }
  });
  // docs/decisions.md 2026-12-23: a refused reel made by hand gets new words from captions/by-hand.mjs (tested there).
  // What stays: nothing is written without the piece's sources, and nothing once it carries an approval.
  it('a refused reel is given no new words when its sources cannot be read, or once it is approved', async () => {
    const item = sound({ critique: { ...critique, judge: buildJudgeRecord({ model: 'claude-opus-5-5', scores: { ...scores, onVoice: 2 }, body: judgedContent(sound()), at: new Date().toISOString() }) } });
    const claude = vi.fn();
    const byHandContext = { sources: async () => { throw new Error('source story "x" is not on the site'); }, around: async () => ({ allQueue: [], allPosted: [], allFailed: [], openerContext: [] }) };
    const unread = await rewriteItem(item, { claude, byHandContext } as never);
    expect(unread.outcome).toMatchObject({ status: 'unavailable', reason: expect.stringContaining('could not be read') });
    expect(unread.item).toBe(item);
    expect((await rewriteItem({ ...item, approval: { v: 4 } } as never, { claude, byHandContext } as never)).outcome.status).toBe('skipped');
    expect(claude).not.toHaveBeenCalled();
  });
});
