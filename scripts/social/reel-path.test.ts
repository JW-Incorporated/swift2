// An approved reel through the poster's own entry point, and the rehearsal.
// Nothing here can reach a platform: fetch throws on any address a test did not name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { answerFreezeQuestions } from './lib/live-freeze.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { approvalStatus, contentHash, mediaDigest, signApproval } from './lib/queue.mjs';
import { reelUrl } from './lib/reel-store.mjs';
import { rehearsalAdapters, rehearse } from './rehearse-reel.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';

/** The owner's yes, for tests only. */
const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('./lib/reel-policy.mjs', async (original) => {
  const real = await original<typeof import('./lib/reel-policy.mjs')>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => { plan.accepted = true; });

const KEY = 'test-signing-key-do-not-use-in-prod';
const critique = { v: 1, scores: { onStrategy: 4, onVoice: 4, specific: 4, mediaEarnsItsPlace: 4, notEmbarrassed: 4 }, total: 20, rationale: 'a tour of the site', rulesChecked: ['L001'], revision: 1 };
const sound = (overrides = {}) => reelItem({ critique, ...overrides });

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
  async function post(env: Record<string, string> = {}, freeze: () => Promise<boolean> = async () => false) {
    process.env = { ...savedEnv, SOCIAL_ROOT: root, SOCIAL_APPROVAL_KEY: KEY, SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_FREEZE: '', GITHUB_STEP_SUMMARY: '', IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FREEZE_READER_DIR: path.join(root, 'freeze'), ...env };
    await writeFile(path.join(root, 'social/strategy-params.json'), JSON.stringify({ media: { allowedKinds: ['photo', 'reel'] } }));
    const calls: string[] = [];
    const G = 'https://graph.facebook.com/v25.0';
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string } = {}) => {
      const call = `${init.method ?? 'GET'} ${url}`;
      calls.push(call);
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
    // The reader that a step of its own runs in the workflow.
    await mkdir(path.join(root, 'freeze'), { recursive: true });
    let done = false;
    const reader = answerFreezeQuestions({ dir: path.join(root, 'freeze'), read: freeze, stop: () => done });
    const outcomes = await (await import('./post-queue.mjs')).main();
    done = true;
    await reader;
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
  it('touches no platform while the owner has not accepted the plan, whatever the stamp says', async () => {
    await seed();
    plan.accepted = false;
    const { outcomes, calls } = await post();
    expect(calls).toEqual([]);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'unapproved' })]);
  });
  it.each([
    ['was set after the run started', async () => true],
    ['cannot be read', async () => { throw new Error('GitHub answered 403'); }],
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
  it.each([
    ['no targets', { targets: undefined }],
    ['an unknown target', { targets: ['instagram', 'myspace'] }],
    ['targets of the wrong type', { targets: 'instagram' }],
    ['no video facts', { video: null }],
    ['sources of the wrong type', { sources: 7 }],
  ])('a reel with %s fails alone, with an alert, and the next one goes out', async (_n, change) => {
    const bad = sound({ reelId: 'broken', media: ['/social/library/reels/twelve-worlds.jpg'], timing: 'news', ...change });
    const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: new Date().toISOString(), pr: 1, message: 'm', contentHash: contentHash(bad), mediaDigest: mediaDigest(bad, mediaReader(root)) };
    await writeFile(path.join(root, 'social/queue/broken.json'), JSON.stringify({ ...bad, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }));
    await seed();
    const { outcomes } = await post();
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'failed', file: 'broken.json', error: expect.stringContaining('cannot be posted') }), expect.objectContaining({ kind: 'posted', platform: 'instagram' })]);
    expect(await readdir(path.join(root, 'social/queue'))).toEqual([]);
    expect(await readdir(path.join(root, 'social/failed'))).toEqual(['broken.json']);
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
    plan.accepted = false;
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
  it('tries every way Instagram can take a video, says which works, and fails only when none does', async () => {
    const lines: string[] = [];
    const adapters = { ...real(), instagram: { ...real().instagram, routes: ['upload', 'address'], prepareBy: vi.fn(async (route: string) => { if (route === 'upload') throw new Error('not for this app'); return { ref: 2 }; }) } };
    const wrapped = rehearsalAdapters(adapters, { upload: true, log: (l: string) => lines.push(l) } as never);
    expect(await wrapped.instagram.prepare({})).toEqual({ ref: 2 });
    expect(lines.join('\n')).toMatch(/by upload: does not work \(not for this app\)[\s\S]*by address: works/);
    adapters.instagram.prepareBy.mockRejectedValue(new Error('no'));
    await expect(wrapped.instagram.prepare({})).rejects.toThrow(/no way/);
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
