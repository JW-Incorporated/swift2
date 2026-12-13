// A reel through the gates around the lane: the item's shape, what the approval
// signs, the judge, the approve gate, the poster's own entry point, the store
// and the rehearsal. Nothing here can reach a platform: fetch throws on any
// address a test did not name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkDraft, checkReelDraft } from './check-drafts.mjs';
import { judgeItem } from './judge-drafts.mjs';
import { rewriteItem } from './rewrite-drafts.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';
import { buildJudgeRecord, checkJudge } from './lib/judge-rubric.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { approvalStatus, contentHash, contentHashPayload, mediaDigest, mediaUrlFor, signApproval } from './lib/queue.mjs';
import { judgedContent, validateReelItem } from './lib/reel-item.mjs';
import { judgeReel, readSources, reelEvidence } from './lib/reel-judge.mjs';
import { expiredAssets, reelUrl } from './lib/reel-store.mjs';
import { mergeParams, validateStrategyParams } from './lib/strategy-params.mjs';
import { rehearsalAdapters, rehearse } from './rehearse-reel.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';

const KEY = 'test-signing-key-do-not-use-in-prod';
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
  it('is refused while reels are not an allowed kind, which is how it ships', async () => {
    const shipped = JSON.parse(await readFile(path.resolve('social/strategy-params.json'), 'utf8'));
    expect(shipped.media.allowedKinds).not.toContain('reel');
    expect(validateStrategyParams(shipped)).toEqual([]);
    expect((await check(sound(), { params: mergeParams(shipped) })).join(' ')).toContain('not allowed yet');
  });
  it('refuses the same video under another name', async () => {
    const posted = [{ file: 'old--instagram.json', data: sound({ reelId: 'old' }) }];
    expect((await check(sound(), { allPosted: posted })).join(' ')).toContain('goes out once');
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
  it('the approve gate takes the poster and never a video file', () => {
    const gate = (file: string) => evaluateGate({
      actor: 'sffan15-sys', commitAuthors: ['sffan15-sys'],
      pr: { state: 'open', base: 'main', cross: false, headRef: 'tree/draft/2026-12-13', headSha: 'a'.repeat(40), author: 'sffan15-sys' },
      changes: [{ status: 'A', path: 'social/queue/twelve-worlds.json', mode: '100644', size: 900 }, { status: 'A', path: file, mode: '100644', size: 130 }],
      drafts: { 'social/queue/twelve-worlds.json': sound({ media: [file.replace('apps/web/public', '')] }) },
    } as never);
    expect(gate('apps/web/public/social/library/reels/twelve-worlds.jpg').ok).toBe(true);
    expect(gate('apps/web/public/social/library/reels/twelve-worlds.mp4').ok).toBe(false);
  });
  it('the poster comes from the LFS host', () => expect(mediaUrlFor('/social/library/reels/a.jpg')).toContain('media.githubusercontent.com'));
});

describe('the judge', () => {
  const checks = { framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: 'because' };
  const answer = (change = {}) => vi.fn(async () => ({ status: 'ok', data: { ...scores, ...checks, ...change } }));
  const evidence = async () => ({ sheets: [Buffer.from('a'), Buffer.from('b')], sourceText: 'STORY red-era-opens:\nTitle: red', bytes: REEL_BYTES });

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
  it('gives no score when the judge says it cannot see the frames', async () => {
    expect((await judgeReel(sound(), { claude: answer({ framesReadable: false }), evidence } as never)).status).toBe('invalid');
  });
  it.each([['claimsSupported', 'specific'], ['onScreenTextMatches', 'notEmbarrassed'], ['noSiteError', 'notEmbarrassed']])('a failed %s blocks approval', async (check, dim) => {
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
    const readers = { siteText: async (id: string) => (id === 'old' ? 'Title: old' : ''), livePayload: async () => ({ items: [{ id: 'l1', storyId: 's1', headline: 'live one', status: 'reported', redlineOk: true }] }) };
    expect(await readSources(['old', 's1'], readers as never)).toMatch(/Title: old[\s\S]*live one\nStatus: reported/);
    await expect(readSources(['gone'], readers as never)).rejects.toThrow(/withdrawn/);
  });

  it('a score does not survive a new video, new on-screen text or a new caption', async () => {
    const { item } = await judgeItem(sound(), { reelJudge: async () => ({ status: 'ok', scores, reasons: {} }) } as never);
    expect(checkJudge(item, { required: true })).toEqual([]);
    for (const change of [{ video: { ...item.video, sha256: 'e'.repeat(64) } }, { onScreenText: ['new'] }, { body: 'new' }]) {
      expect(checkJudge({ ...item, ...change }, { required: true }).join(' ')).toContain('re-run the judge');
    }
  });
  it('a refused reel is not given new words by the rewriter', async () => {
    const item = sound({ critique: { ...critique, judge: buildJudgeRecord({ model: 'claude-opus-5-5', scores: { ...scores, onVoice: 2 }, body: judgedContent(sound()), at: new Date().toISOString() }) } });
    const claude = vi.fn();
    expect((await rewriteItem(item, { claude } as never)).outcome.status).toBe('skipped');
    expect(claude).not.toHaveBeenCalled();
  });
});

describe('the store', () => {
  it('names the file after its hash and never takes an address from the item', () => {
    const item = sound({ video: { ...reelItem().video, url: 'https://evil.example/x.mp4' } });
    expect(reelUrl(item)).toBe(`https://github.com/JW-Incorporated/swift2/releases/download/social-reels/twelve-worlds-${reelItem().video.sha256.slice(0, 12)}.mp4`);
  });
  it('deletes only videos older than 30 days', () => {
    const day = 86_400_000;
    const asset = (name: string, age: number) => ({ name, createdAt: new Date(Date.now() - age * day).toISOString() });
    expect(expiredAssets([asset('old.mp4', 31), asset('new.mp4', 29), asset('old.txt', 90), { name: 'odd.mp4', createdAt: '' }])).toEqual(['old.mp4']);
  });
});

describe('the poster', () => {
  async function seed(change = {}) {
    const item = sound({ targets: ['instagram'], ...change });
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: new Date().toISOString(), pr: 1, message: 'm', contentHash: contentHash(item), mediaDigest: mediaDigest(item, mediaReader(root)) };
    await writeFile(path.join(root, 'social/queue/twelve-worlds.json'), JSON.stringify({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }));
  }
  const tamper = async (change: Record<string, unknown>) => {
    const file = path.join(root, 'social/queue/twelve-worlds.json');
    await writeFile(file, JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), ...change }));
  };
  async function post(env: Record<string, string> = {}, freeze: () => Response = () => Response.json({ name: 'SOCIAL_FREEZE', value: 'false' })) {
    process.env = { ...savedEnv, SOCIAL_ROOT: root, SOCIAL_APPROVAL_KEY: KEY, SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_FREEZE: '', GITHUB_STEP_SUMMARY: '', IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FREEZE_READ_TOKEN: 'pat', GITHUB_REPOSITORY: 'o/r', ...env };
    await writeFile(path.join(root, 'social/strategy-params.json'), JSON.stringify({ media: { allowedKinds: ['photo', 'reel'] } }));
    const calls: string[] = [];
    const G = 'https://graph.facebook.com/v25.0';
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string } = {}) => {
      const call = `${init.method ?? 'GET'} ${url}`;
      calls.push(call);
      if (call === 'GET https://api.github.com/repos/o/r/actions/variables/SOCIAL_FREEZE') return freeze();
      if (call.startsWith('HEAD ')) return new Response('', { headers: { 'content-type': 'image/jpeg' } });
      if (call === `GET ${reelUrl(sound())}`) return new Response(REEL_BYTES);
      if (call.startsWith(`GET ${G}/ig/media?`)) return Response.json({ data: [] });
      if (call === `POST ${G}/ig/media`) return Response.json({ id: 'c1', uri: 'https://rupload.facebook.com/u' });
      if (call === 'POST https://rupload.facebook.com/u') return Response.json({ success: true });
      if (call.startsWith(`GET ${G}/c1?`)) return Response.json({ status_code: 'FINISHED' });
      if (call === `POST ${G}/ig/media_publish`) return Response.json({ id: 'm1' });
      if (call.startsWith(`GET ${G}/m1?`)) return Response.json({ permalink: 'https://ig/m1' });
      throw new Error(`unexpected ${call}`);
    }));
    vi.resetModules();
    const outcomes = await (await import('./post-queue.mjs')).main();
    return { outcomes, calls };
  }

  it('posts an approved reel, once', async () => {
    await seed();
    const { outcomes } = await post();
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'posted', platform: 'instagram', url: 'https://ig/m1' })]);
    expect(await readdir(path.join(root, 'social/queue'))).toEqual([]);
    expect(await readdir(path.join(root, 'social/posted'))).toEqual(['twelve-worlds--instagram.json']);
  });
  it.each([
    ['SOCIAL_FREEZE is set', { SOCIAL_FREEZE: 'true' }],
    ['the video switch is off', { SOCIAL_VIDEO_ENABLED: '' }],
    ['the signing key is wrong', { SOCIAL_APPROVAL_KEY: 'other' }],
  ])('touches no platform when %s', async (_n, env) => {
    await seed();
    expect((await post(env)).calls).toEqual([]);
  });
  it.each([
    ['was set after the run started', () => Response.json({ name: 'SOCIAL_FREEZE', value: 'true' })],
    ['may not be read', () => new Response('', { status: 403 })],
    ['is not found', () => new Response('', { status: 404 })],
  ])('does not publish when the freeze %s', async (_n, freeze) => {
    await seed();
    const { outcomes, calls } = await post({}, freeze);
    expect(calls.some((c) => c.includes('media_publish'))).toBe(false);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'skipped', error: expect.stringContaining('SOCIAL_FREEZE') })]);
    expect(await readdir(path.join(root, 'social/queue'))).toEqual(['twelve-worlds.json']);
  });
  it.each([
    ['another video', { video: { ...reelItem().video, sha256: 'd'.repeat(64) } }],
    ['another target', { targets: ['instagram', 'tiktok'] }],
  ])('refuses an approved reel that then got %s', async (_n, change) => {
    await seed();
    await tamper(change);
    const { outcomes, calls } = await post();
    expect(calls).toEqual([]);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'unapproved' })]);
  });
  it('refuses an approved reel whose poster changed', async () => {
    await seed();
    await writeFile(path.join(root, 'apps/web/public/social/library/reels/twelve-worlds.jpg'), 'another poster');
    expect((await post()).outcomes).toEqual([expect.objectContaining({ kind: 'unapproved' })]);
  });
  async function seedPhoto() {
    const photo: Record<string, unknown> = { platform: 'instagram', body: 'a photo', media: ['/social/a.jpg'], mediaKind: 'photo', campaign: 'launch:worlds', scheduledAt: new Date(Date.now() - 1000).toISOString() };
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: new Date().toISOString(), pr: 1, message: 'm', contentHash: contentHash(photo), mediaDigest: mediaDigest(photo, () => Buffer.from('x')) };
    await mkdir(path.join(root, 'apps/web/public/social'), { recursive: true });
    await writeFile(path.join(root, 'apps/web/public/social/a.jpg'), 'x');
    expect(approvalStatus({ ...photo, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }, { approvers: [], key: KEY, readMedia: mediaReader(root) }).ok).toBe(true);
    await writeFile(path.join(root, 'social/queue/p.json'), JSON.stringify({ ...photo, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }));
  }
  it('a posted reel does not use up the photo slot or count as a photo', async () => {
    const record = { ...sound(), platform: 'instagram', campaign: 'launch:worlds', postedAt: new Date().toISOString() };
    await writeFile(path.join(root, 'social/posted/twelve-worlds--instagram.json'), JSON.stringify(record));
    await seedPhoto();
    const { calls, outcomes } = await post();
    expect(calls).toContain('HEAD https://www.longlivets.com/social/a.jpg');
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'posted', file: 'p.json' })]);
  });
  it('with the switch off, a reel in the queue changes nothing about the photo run', async () => {
    const photoRun = async () => {
      await seedPhoto();
      const { calls, outcomes } = await post({ SOCIAL_VIDEO_ENABLED: '' });
      const record = JSON.parse(await readFile(path.join(root, 'social/posted/p.json'), 'utf8'));
      await rm(path.join(root, 'social/posted/p.json'));
      for (const key of ['postedAt', 'scheduledAt', 'approval']) delete record[key];
      return { calls, record, outcomes: outcomes.filter((o: { file: string }) => o.file === 'p.json') };
    };
    const alone = await photoRun();
    await seed();
    expect(alone.outcomes).toHaveLength(1);
    expect(await photoRun()).toEqual(alone);
  });
});

describe('the rehearsal', () => {
  const evidence = async () => ({ bytes: REEL_BYTES, sheets: [Buffer.from('a'), Buffer.from('b')], sourceText: 't' });
  const real = () => {
    const outlet = () => ({ missing: vi.fn(() => []), find: vi.fn(async () => ({ state: 'absent' })), prepare: vi.fn(async () => ({ ref: 1 })), publish: vi.fn(), settle: vi.fn(), rehearse: vi.fn() });
    return { instagram: outlet(), facebook: outlet(), tiktok: outlet() };
  };
  const go = async (options = {}, change = {}) => {
    const file = path.join(root, 'social/queue/twelve-worlds.json');
    await writeFile(file, JSON.stringify(sound(change)));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(REEL_BYTES)));
    const adapters = real();
    const problems = await rehearse(file, { root, adapters, evidence, isFrozen: async () => false, log: () => {}, env: {}, ...options } as never);
    for (const a of Object.values(adapters)) expect(a.publish).not.toHaveBeenCalled();
    expect(await readdir(path.join(root, 'social/posted'))).toEqual([]);
    expect(await readdir(path.join(root, 'social/queue'))).toEqual(['twelve-worlds.json']);
    return { problems, adapters };
  };

  it('runs the whole path with the switches off, and publishes nothing', async () => {
    const { problems, adapters } = await go();
    expect(problems).toEqual([]);
    expect(adapters.instagram.prepare).not.toHaveBeenCalled();
  });
  it('with --upload goes up to the last step of every outlet', async () => {
    const { problems, adapters } = await go({ upload: true });
    expect(problems).toEqual([]);
    for (const a of Object.values(adapters)) expect(a.prepare).toHaveBeenCalledTimes(1);
    expect(adapters.tiktok.rehearse).toHaveBeenCalledTimes(1);
  });
  it('uses the cover on the draft branch, and says when the freeze cannot be read', async () => {
    const { problems, adapters } = await go({ upload: true, ref: 'tree/draft/x', isFrozen: async () => { throw new Error('HTTP 403'); } });
    expect(problems).toEqual([expect.stringContaining('HTTP 403')]);
    expect((adapters.instagram.prepare.mock.calls as unknown[][])[0][0]).toMatchObject({ coverUrl: expect.stringContaining('/swift2/tree/draft/x/apps/web/public/social/library/reels/') });
  });
  it('names what is wrong', async () => {
    const { problems } = await go({ evidence: async () => { throw new Error('no such story'); } }, { sources: [] });
    expect(problems.join(' ')).toMatch(/sources[\s\S]*no such story/);
  });
  it('has no way to the real publish', () => {
    const a = real();
    for (const upload of [true, false]) for (const [name, r] of Object.entries(rehearsalAdapters(a, { upload }))) {
      expect(r.publish).not.toBe(a[name as 'instagram'].publish);
    }
  });
});
