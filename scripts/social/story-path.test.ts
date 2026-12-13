// An approved daily story through the poster's own entry point, and what a story in the
// queue changes for photos, reels and carousels: nothing. Nothing here can reach a platform:
// fetch throws on any address a test did not name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildCarousel } from './carousel/build.mjs';
import { picture } from './lib/carousel-test-item.ts';
import { answerFreezeQuestions } from './lib/live-freeze.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { approvalStatus, contentHash, mediaDigest, mediaUrlFor, signApproval } from './lib/queue.mjs';
import { shownStamp } from './lib/reel-item.mjs';
import { REEL_APPROVERS } from './lib/reel-policy.mjs';
import { reelUrl } from './lib/reel-store.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';
import { STILL, story, type Story } from './lib/story-test-item.ts';

/** The owner's yes, for tests only. */
vi.mock('./lib/reel-policy.mjs', async (original) => ({ ...(await original<typeof import('./lib/reel-policy.mjs')>()), REEL_PLAN_ACCEPTED: true }));

const KEY = 'test-signing-key-do-not-use-in-prod';
const G = 'https://graph.facebook.com/v25.0';
const NOW = '2027-03-16T09:30:00.000Z'; // the clock of every test: a story has its hours
const NAME = `story-${NOW.slice(0, 10)}`;
const ON = { SOCIAL_STORIES_ENABLED: 'true' };
const savedEnv = { ...process.env };
type Item = Record<string, unknown> & { media: string[] };
let root: string;
let still: Story;
let carousel: Item;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(NOW) + 1000 });
  root = await mkdtemp(path.join(tmpdir(), 'story-path-'));
  for (const d of ['social/queue', 'social/posted', 'social/failed', 'freeze', 'apps/web/public/social/library/reels', 'apps/web/public/social/library/stories', 'apps/web/public/social/library/carousels/carousel-x']) await mkdir(path.join(root, d), { recursive: true });
  still = await story('pick', { scheduledAt: NOW });
  const facts = ['vault-fearless-the-fearless-tour-opens-to-a-sold-out-crowd-in-30-seconds', 'vault-speak-now-the-speak-now-world-tour-opens-in-singapore', 'vault-red-the-red-tour-opens-with-ed-sheeran-in-omaha'].map((id) => ({ story: id }));
  const brief = { pieceId: 'carousel-x', cover: { title: 'Three opening nights' }, facts, end: { title: 'Which one were you there for?' }, body: 'three opening nights i love', scheduledAt: NOW, targets: ['instagram'] };
  carousel = (await buildCarousel(brief, { render: async (slides: unknown[]) => slides.map((_, i) => picture(i)) } as never)).item as unknown as Item;
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  process.env = { ...savedEnv };
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

const ls = (d: string) => readdir(path.join(root, 'social', d));
async function queue(file: string, item: Item, bytes: (i: number) => Buffer) {
  for (const [i, m] of item.media.entries()) await writeFile(path.join(root, 'apps/web/public', m), bytes(i));
  const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: NOW, pr: 1, message: 'm', contentHash: contentHash(item), mediaDigest: mediaDigest(item, mediaReader(root)) };
  await writeFile(path.join(root, 'social/queue', file), JSON.stringify({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }));
}
const queueStory = () => queue(`${NAME}.json`, still, () => STILL);
const queuePhoto = () => queue('p.json', { platform: 'instagram', body: 'a photo', media: ['/social/a.jpg'], mediaKind: 'photo', campaign: 'launch:worlds', scheduledAt: NOW }, () => Buffer.from('x'));
const queueReel = () => queue('twelve-worlds.json', reelItem({ targets: ['instagram'], scheduledAt: NOW }) as never, () => Buffer.from('poster'));
const queueCarousel = () => queue('carousel-x.json', carousel, picture);

/** `during` sees every call before it is answered. */
async function post(env: Record<string, string> = {}, during: (call: string) => void = () => {}) {
  process.env = { ...savedEnv, SOCIAL_ROOT: root, SOCIAL_APPROVAL_KEY: KEY, SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_CAROUSEL_ENABLED: 'true', SOCIAL_STORIES_ENABLED: '', SOCIAL_FREEZE: '', GITHUB_STEP_SUMMARY: '', IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: '', FREEZE_READER_DIR: path.join(root, 'freeze'), ...env };
  await writeFile(path.join(root, 'social/strategy-params.json'), JSON.stringify({ media: { allowedKinds: ['photo', 'reel', 'carousel', 'story'] } }));
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string; body?: unknown } = {}) => {
    const call = `${init.method ?? 'GET'} ${url}`;
    during(call);
    calls.push(`${call} ${typeof init.body === 'string' ? init.body : ''}`);
    if (call === `GET ${mediaUrlFor(still.media[0])}`) return new Response(new Uint8Array(STILL));
    const slide = carousel.media.findIndex((m) => call === `GET ${mediaUrlFor(m)}`);
    if (slide >= 0) return new Response(new Uint8Array(picture(slide)));
    if (call.startsWith('HEAD ')) return new Response('', { headers: { 'content-type': 'image/jpeg' } });
    if (call === `GET ${reelUrl(reelItem())}`) return new Response(REEL_BYTES);
    if (call.startsWith(`GET ${G}/ig/media?`) || call.startsWith(`GET ${G}/ig/stories?`)) return Response.json({ data: [] });
    if (call === `POST ${G}/ig/media`) return Response.json({ id: 'c1', uri: 'https://rupload.facebook.com/u' });
    if (call === 'POST https://rupload.facebook.com/u') return Response.json({ success: true });
    if (call.startsWith(`GET ${G}/c1?`)) return Response.json({ status_code: 'FINISHED' });
    if (call === `POST ${G}/ig/media_publish`) return Response.json({ id: 'm1' });
    if (call.startsWith(`GET ${G}/m1?`)) return Response.json({ permalink: 'https://ig/m1' });
    throw new Error(`unexpected ${call}`);
  }));
  vi.resetModules();
  let done = false;
  const reader = answerFreezeQuestions({ dir: path.join(root, 'freeze'), read: async () => false, stop: () => done });
  const outcomes = (await (await import('./post-queue.mjs')).main()) as { kind: string; file: string; error?: string }[];
  done = true;
  await reader;
  return { outcomes, calls };
}

describe('the poster', () => {
  it('posts an approved story, once', async () => {
    await queueStory();
    const { outcomes, calls } = await post(ON);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'posted', file: `${NAME}--instagram.json`, url: 'https://ig/m1' })]);
    expect(calls.filter((c) => c.includes('media_publish'))).toHaveLength(1);
    expect(calls.find((c) => c.startsWith(`POST ${G}/ig/media `))).toContain('"media_type":"STORIES"');
    await queueStory();
    expect((await post(ON)).calls).toEqual([]);
    await queuePhoto(); // a story of today does not use up the photo slot
    expect((await post()).outcomes).toEqual([expect.objectContaining({ kind: 'posted', file: 'p.json' })]);
  });

  it('refuses a word changed after the approval, and fails a broken one alone', async () => {
    await queueStory();
    const file = path.join(root, `social/queue/${NAME}.json`);
    const item = JSON.parse(await readFile(file, 'utf8'));
    item.slides[0].title = 'Another question';
    await writeFile(file, JSON.stringify(item));
    expect(await post(ON)).toMatchObject({ calls: [], outcomes: [{ kind: 'unapproved' }] });
    still = { ...still, slides: null as never };
    await queueStory();
    await queueReel();
    expect((await post(ON)).outcomes.map((o) => o.kind)).toEqual(['failed', 'posted']);
  });

  it('drops a story nobody approved once its day is over, without a record or an alarm', async () => {
    const put = (item: object) => writeFile(path.join(root, `social/queue/${NAME}.json`), JSON.stringify(item));
    await put(still);
    vi.setSystemTime('2027-03-16T23:59:00Z');
    expect((await post(ON)).outcomes).toEqual([expect.objectContaining({ kind: 'unapproved' })]);
    vi.setSystemTime('2027-03-17T00:00:00Z');
    expect(await post(ON)).toEqual({ outcomes: [], calls: [] });
    expect([await ls('queue'), await ls('failed'), process.exitCode || 0]).toEqual([[], [], 0]);
    await put({ ...still, approval: { v: 4 } }); // somebody did approve it, and the stamp does not hold: that is a failure
    expect((await post(ON)).outcomes).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('when its day ended') })]);
    expect(await ls('failed')).toEqual([`${NAME}.json`]);
  });

  it('an "On this day" nobody approved is dropped at 16:00, not at midnight', async () => {
    const day = await story('day');
    expect(day).toMatchObject({ pieceId: 'story-2027-03-13', expiresAt: '2027-03-13T16:00:00.000Z' });
    await writeFile(path.join(root, 'social/queue/story-2027-03-13.json'), JSON.stringify(day));
    vi.setSystemTime('2027-03-13T15:59:00Z');
    expect((await post(ON)).outcomes).toEqual([expect.objectContaining({ kind: 'unapproved' })]);
    vi.setSystemTime('2027-03-13T16:00:00Z');
    expect(await post(ON)).toEqual({ outcomes: [], calls: [] });
    expect([await ls('queue'), await ls('failed')]).toEqual([[], []]);
  });

  it('sends nothing when its end comes while the run is at work, and retires it in the next one', async () => {
    await queueStory();
    vi.setSystemTime('2027-03-16T23:58:00Z');
    const { outcomes, calls } = await post(ON, (call) => { if (call.startsWith(`GET ${G}/c1?`)) vi.setSystemTime('2027-03-17T00:00:00Z'); });
    expect(calls.some((c) => c.startsWith(`POST ${G}/ig/media `))).toBe(true); // the picture was already uploaded
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'retrying' })]);
    expect(await ls('reel-state')).toEqual([`${NAME}--instagram.json`]);
    expect(JSON.parse(await readFile(path.join(root, 'social/reel-state', `${NAME}--instagram.json`), 'utf8'))).toMatchObject({ state: 'retrying' });
    vi.setSystemTime('2027-03-17T00:20:00Z');
    const next = await post(ON);
    expect(next.outcomes).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('stale') })]);
    expect([...calls, ...next.calls].filter((c) => c.includes('media_publish'))).toEqual([]);
    expect([await ls('queue'), await ls('posted')]).toEqual([[], []]);
  });

  it.each(['soon', '', null, 42])('sends nothing when the end reads %j, approved or not', async (expiresAt) => {
    still = { ...still, expiresAt } as never;
    await writeFile(path.join(root, `social/queue/${NAME}.json`), JSON.stringify(still));
    expect(await post(ON)).toEqual({ outcomes: [expect.objectContaining({ kind: 'unapproved' })], calls: [] });
    await queueStory();
    const { outcomes, calls } = await post(ON);
    expect(calls).toEqual([]);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('expiresAt') })]);
  });

  it('a story with any kind of stamp never stops the run: the photo next to it goes out', async () => {
    for (const approval of [{ v: 5, kind: 'reel-video', video: 'x' }, { v: 4, kind: 'tree-auto' }, { v: 3 }, 'yes']) {
      await writeFile(path.join(root, `social/queue/${NAME}.json`), JSON.stringify({ ...still, approval }));
      await queuePhoto();
      const kinds = (await post(ON)).outcomes.map((o) => [o.file, o.kind]);
      expect(kinds).toContainEqual(['p.json', 'posted']);
      expect(kinds).toContainEqual([`${NAME}.json`, 'unapproved']);
      await rm(path.join(root, 'social/posted/p.json'));
    }
  });

  it("the owner's stamp on a story signs the still: another one breaks the signature", () => {
    const unsigned = { ...shownStamp(still as never), by: REEL_APPROVERS[0], at: NOW, pr: 1, message: 'm', sha: 'a'.repeat(40), contentHash: contentHash(still) };
    const approval = { ...unsigned, sig: signApproval(unsigned, KEY) };
    const status = (stamp: object) => approvalStatus({ ...still, approval: stamp } as never, { approvers: REEL_APPROVERS, key: KEY });
    expect(status(approval)).toMatchObject({ ok: true });
    expect(signApproval({ ...unsigned, still: 'b'.repeat(64) }, KEY)).not.toBe(approval.sig);
    expect(status({ ...approval, still: 'b'.repeat(64) })).toMatchObject({ ok: false });
  });

  it.each([
    ['a photo', queuePhoto, 'p.json', 'p.json'],
    ['a reel', queueReel, 'twelve-worlds.json', 'twelve-worlds--instagram.json'],
    ['a carousel', queueCarousel, 'carousel-x.json', 'carousel-x--instagram.json'],
  ])('with the switch off or on, a waiting story changes nothing about %s', async (_n, put, queued, sent) => {
    const go = async (env = {}) => {
      await put();
      const { calls, outcomes } = await post(env);
      const file = path.join(root, 'social/posted', sent);
      const record = (await readFile(file, 'utf8')).replace(/"postedAt": "[^"]+"/, '');
      await rm(file);
      expect(await ls('queue')).not.toContain(queued);
      return { calls, record, outcomes: outcomes.filter((o) => !o.file.startsWith(NAME)) };
    };
    const alone = await go();
    expect(alone.outcomes).toHaveLength(1);
    await queueStory();
    expect(await go()).toEqual(alone);
    expect(await go(ON)).toEqual(alone); // it waits for a later run
    expect(await ls('queue')).toEqual([`${NAME}.json`]);
  });
});
