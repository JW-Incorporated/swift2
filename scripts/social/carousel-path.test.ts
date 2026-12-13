// An approved carousel through the poster's own entry point, and what a carousel
// in the queue changes for photos and reels: nothing. Nothing here can reach a
// platform: fetch throws on any address a test did not name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildCarousel } from './carousel/build.mjs';
import { picture } from './lib/carousel-test-item.ts';
import { answerFreezeQuestions } from './lib/live-freeze.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { contentHash, mediaDigest, mediaUrlFor, signApproval } from './lib/queue.mjs';
import { reelUrl } from './lib/reel-store.mjs';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';

/** The owner's yes, for tests only: the reel next to the carousel needs it. */
vi.mock('./lib/reel-policy.mjs', async (original) => ({ ...(await original<typeof import('./lib/reel-policy.mjs')>()), REEL_PLAN_ACCEPTED: true }));

const KEY = 'test-signing-key-do-not-use-in-prod';
const G = 'https://graph.facebook.com/v25.0';
const NAME = 'carousel-opening-nights';
const NOW = new Date(Date.now() - 60_000).toISOString();
const ON = { SOCIAL_CAROUSEL_ENABLED: 'true' };
const savedEnv = { ...process.env };
let root: string;
let carousel: Record<string, unknown> & { media: string[] };

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'carousel-path-'));
  for (const d of ['social/queue', 'social/posted', 'social/failed', 'freeze', 'apps/web/public/social/library/reels', `apps/web/public/social/library/carousels/${NAME}`]) await mkdir(path.join(root, d), { recursive: true });
  // Real stories of the archive: the poster reads them again before it sends.
  const facts = ['vault-fearless-the-fearless-tour-opens-to-a-sold-out-crowd-in-30-seconds', 'vault-speak-now-the-speak-now-world-tour-opens-in-singapore', 'vault-red-the-red-tour-opens-with-ed-sheeran-in-omaha'];
  const brief = { pieceId: NAME, cover: { title: 'Three opening nights' }, facts: facts.map((story) => ({ story })), end: { title: 'Which one were you there for?' }, body: 'three opening nights i love', scheduledAt: NOW, targets: ['instagram'] };
  carousel = (await buildCarousel(brief, { render: async (slides: unknown[]) => slides.map((_, i) => picture(i)) } as never)).item as unknown as typeof carousel;
});
afterEach(async () => {
  vi.unstubAllGlobals();
  process.env = { ...savedEnv };
  process.exitCode = 0;
  await rm(root, { recursive: true, force: true });
});

const ls = (d: string) => readdir(path.join(root, 'social', d));
async function queue(file: string, item: { media: string[] } & Record<string, unknown>, bytes: (i: number) => Buffer) {
  for (const [i, m] of item.media.entries()) await writeFile(path.join(root, 'apps/web/public', m), bytes(i));
  const unsigned = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: NOW, pr: 1, message: 'm', contentHash: contentHash(item), mediaDigest: mediaDigest(item, mediaReader(root)) };
  await writeFile(path.join(root, 'social/queue', file), JSON.stringify({ ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } }));
}
const queueCarousel = () => queue(`${NAME}.json`, carousel, picture);
const queueReel = () => queue('twelve-worlds.json', reelItem({ targets: ['instagram'], scheduledAt: NOW }) as never, () => Buffer.from('poster'));
const queuePhoto = () => queue('p.json', { platform: 'instagram', body: 'a photo', media: ['/social/a.jpg'], mediaKind: 'photo', campaign: 'launch:worlds', scheduledAt: NOW }, () => Buffer.from('x'));

async function post(env: Record<string, string> = {}) {
  process.env = { ...savedEnv, SOCIAL_ROOT: root, SOCIAL_APPROVAL_KEY: KEY, SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_CAROUSEL_ENABLED: '', SOCIAL_FREEZE: '', GITHUB_STEP_SUMMARY: '', IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: '', FREEZE_READER_DIR: path.join(root, 'freeze'), ...env };
  await writeFile(path.join(root, 'social/strategy-params.json'), JSON.stringify({ media: { allowedKinds: ['photo', 'reel', 'carousel'] } }));
  const calls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string; body?: unknown } = {}) => {
    const call = `${init.method ?? 'GET'} ${url}`;
    calls.push(`${call} ${typeof init.body === 'string' ? init.body : ''}`);
    const slide = carousel.media.findIndex((m) => call === `GET ${mediaUrlFor(m)}`);
    if (slide >= 0) return new Response(new Uint8Array(picture(slide)));
    if (call.startsWith('HEAD ')) return new Response('', { headers: { 'content-type': 'image/jpeg' } });
    if (call === `GET ${reelUrl(reelItem())}`) return new Response(REEL_BYTES);
    if (call.startsWith(`GET ${G}/ig/media?`)) return Response.json({ data: [] });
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
  it('posts an approved carousel, once', async () => {
    await queueCarousel();
    const { outcomes, calls } = await post(ON);
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'posted', file: `${NAME}--instagram.json`, url: 'https://ig/m1' })]);
    expect(calls.filter((c) => c.includes('media_publish'))).toHaveLength(1);
    expect([await ls('queue'), await ls('posted')]).toEqual([[], [`${NAME}--instagram.json`]]);
    await queueCarousel();
    expect((await post(ON)).calls).toEqual([]);
  });

  it('a posted carousel does not use up the photo slot or count as a photo', async () => {
    const record = { ...carousel, platform: 'instagram', campaign: 'launch:worlds', postedAt: new Date().toISOString() };
    await writeFile(path.join(root, `social/posted/${NAME}--instagram.json`), JSON.stringify(record));
    await queuePhoto();
    expect((await post()).outcomes).toEqual([expect.objectContaining({ kind: 'posted', file: 'p.json' })]);
  });

  it('refuses a word changed after the approval, and fails a broken one alone', async () => {
    await queueCarousel();
    const file = path.join(root, `social/queue/${NAME}.json`);
    const item = JSON.parse(await readFile(file, 'utf8'));
    item.slides[0].title = 'Another cover';
    await writeFile(file, JSON.stringify(item));
    expect(await post(ON)).toMatchObject({ calls: [], outcomes: [{ kind: 'unapproved' }] });
    carousel = { ...carousel, slides: null };
    await queueCarousel();
    await queueReel();
    expect((await post(ON)).outcomes.map((o) => o.kind)).toEqual(['failed', 'posted']);
  });

  it.each([
    ['a photo', queuePhoto, 'p.json', 'p.json'],
    ['a reel', queueReel, 'twelve-worlds.json', 'twelve-worlds--instagram.json'],
  ])('with the switch off or on, a waiting carousel changes nothing about %s', async (_n, put, queued, posted) => {
    const go = async (env = {}) => {
      await put();
      const { calls, outcomes } = await post(env);
      const file = path.join(root, 'social/posted', posted);
      const record = (await readFile(file, 'utf8')).replace(/"postedAt": "[^"]+"/, '');
      await rm(file);
      expect(await ls('queue')).not.toContain(queued);
      return { calls, record, outcomes: outcomes.filter((o) => !o.file.startsWith(NAME)) };
    };
    const alone = await go();
    expect(alone.outcomes).toHaveLength(1);
    await queueCarousel();
    expect(await go()).toEqual(alone);
    expect(await go(ON)).toEqual(alone); // it waits for a later run
    expect(await ls('queue')).toEqual([`${NAME}.json`]);
  });
});
