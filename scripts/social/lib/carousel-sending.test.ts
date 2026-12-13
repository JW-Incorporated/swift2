// Sending a carousel: never twice, never half, never late, never a withdrawn story.
// `fetch` answers only the addresses a test names, so nothing here can reach Meta.
import { describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { carouselFormat } from './carousel-lane.mjs';
import { archive, carouselItem, picture } from './carousel-test-item.ts';
import { facebook, instagram } from './platforms-carousel.mjs';
import { mediaUrlFor } from './queue.mjs';
import { dir, kinds, later, names, read, root, run, sentTo, unclear, adapters, useLane } from './reel-lane-harness.ts';
import { mergeParams } from './strategy-params.mjs';

useLane();
const NAME = 'carousel-first-nights';
const params = (perWeek = 1) => mergeParams({ media: { allowedKinds: ['photo', 'carousel'] }, carousels: { maxPerPlatformPerWeek: perWeek } });
const put = (item = carouselItem()) => writeFile(path.join(dir('queue'), `${item.pieceId}.json`), JSON.stringify(item));
const slides = (change = (_i: number, b: Buffer) => b) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const i = carouselItem().media.findIndex((m) => mediaUrlFor(m) === url);
    if (i < 0) throw new Error(`unexpected ${url}`);
    return new Response(new Uint8Array(change(i, picture(i))));
  }));
const go = (options = {}, stories = archive()) => {
  if (!vi.isMockFunction(globalThis.fetch) || !(globalThis.fetch as unknown as { named?: boolean }).named) slides();
  return run({ env: { SOCIAL_CAROUSEL_ENABLED: 'true' }, params: params(), format: carouselFormat({ archive: async () => stories } as never), ...options });
};
const named = (change: (i: number, b: Buffer) => Buffer) => { slides(change); (globalThis.fetch as unknown as { named: boolean }).named = true; };

describe('the carousel slot', () => {
  it('sends a piece to both outlets once, and keeps its stories in the record', async () => {
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(await names('posted')).toEqual([`${NAME}--facebook.json`, `${NAME}--instagram.json`]);
    expect((await read('posted', `${NAME}--instagram.json`)).sources).toEqual(['vault-a', 'vault-b', 'vault-c']);
    expect(await names('queue')).toEqual([]);
    await put(); // a run that starts again from the same queue
    await go();
    expect(sentTo).toHaveLength(2);
  });
  it.each([
    ['the switch is missing', { env: {} }],
    ['the switch is not exactly "true"', { env: { SOCIAL_CAROUSEL_ENABLED: 'TRUE' } }],
    ['only the video switch is on', { env: { SOCIAL_VIDEO_ENABLED: 'true' } }],
    ['the kind is not allowed', { params: mergeParams({ media: { allowedKinds: ['photo', 'reel'] } }) }],
    ['this run already posted something', { photoPosted: true }],
    ['the freeze is on', { isFrozen: async () => true }],
    ['the freeze cannot be read', { isFrozen: async () => { throw new Error('403'); } }],
  ])('sends nothing when %s', async (_n, options) => {
    await put();
    await go(options);
    expect(sentTo).toEqual([]);
    expect(await names('queue')).toEqual([`${NAME}.json`]);
    expect(await names('failed')).toEqual([]);
  });
  it.each([
    ['withdrawn', (a: ReturnType<typeof archive>) => a.slice(1)],
    ['corrected', (a: ReturnType<typeof archive>) => { a[2].title = 'The Red Tour opens in Dallas'; return a; }],
  ])('does not send a piece whose story was %s after the approval', async (_n, change) => {
    await put();
    const outcomes = await go({}, change(archive()));
    expect(sentTo).toEqual([]);
    expect(kinds(outcomes)).toEqual({ instagram: 'failed', facebook: 'failed' });
    expect(outcomes[0].error).toContain('a story changed after the approval');
  });
  it('does not send an alt text that is not derived from its slide', async () => {
    await put(carouselItem({ altText: carouselItem().altText.map((t, i) => (i === 1 ? 'She was arrested at Willow Island' : t)) }));
    expect((await go())[0].error).toContain('slide 2: the alt text must be');
    expect(sentTo).toEqual([]);
  });
  it('waits when the archive cannot be read, and fails when a slide is another picture', async () => {
    await put();
    expect(kinds(await go({ format: carouselFormat({ archive: async () => { throw new Error('no seed'); } } as never) }))).toEqual({ instagram: 'waiting', facebook: 'waiting' });
    named((i, b) => (i === 3 ? Buffer.from('other') : b));
    expect((await go())[0].error).toContain('slide 4 is not the approved picture');
    expect(sentTo).toEqual([]);
  });
  it('allows one a week, a second only when the settings say so, and a new one on Monday', async () => {
    const monday = new Date('2026-12-14T12:00:00Z');
    const at = (days: number) => new Date(monday.getTime() + days * 86_400_000);
    const second = carouselItem({ pieceId: 'carousel-second', scheduledAt: monday.toISOString(), media: carouselItem().media.map((m) => m), targets: ['instagram'] });
    await put(carouselItem({ targets: ['instagram'], scheduledAt: monday.toISOString() }));
    await go({ now: monday, clock: () => monday.getTime() });
    await put(second);
    for (const [days, max, sent] of [[0.2, 2, 1], [3, 1, 1], [6, 1, 1], [7, 1, 2]] as const) {
      await go({ now: at(days), clock: () => at(days).getTime(), params: params(max) });
      expect(sentTo).toHaveLength(sent);
    }
  });
  it('one outlet down does not hold the other, and the first is not sent again', async () => {
    adapters.facebook.prepare.mockRejectedValueOnce(new Error('HTTP 500'));
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'posted', facebook: 'retrying' });
    expect(kinds(await go())).toEqual({ facebook: 'posted' });
    expect(sentTo).toEqual(['instagram', 'facebook']);
  });
  it('a lost answer is looked up, never sent again blindly', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await put(carouselItem({ targets: ['instagram'] }));
    expect((await go())[0].error).toContain('UNCLEAR, the carousel may be live');
    await go();
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
    adapters.instagram.settle.mockResolvedValue({ state: 'live', id: 'm1', url: 'https://ig/m1' });
    expect(kinds(await go(later(20)))).toEqual({ instagram: 'posted' });
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });
  it('a reel posted today does not use the slot', async () => {
    await writeFile(path.join(root, 'social/posted/r--instagram.json'), JSON.stringify({ mediaKind: 'reel', reelId: 'r', platform: 'instagram', postedAt: new Date().toISOString() }));
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'posted', facebook: 'posted' });
  });
});

describe('the outlets', () => {
  const G = 'https://graph.facebook.com/v25.0';
  const item = carouselItem();
  const ctx = { item, env: { IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: 'page' }, sleep: async () => {} };
  type Call = { call: string; body: Record<string, unknown> };
  /** `answer(call, n)`: n counts the earlier calls to the same address. */
  function meta(answer: (call: string, n: number, body: Record<string, unknown>) => unknown) {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
      const call = `${init.method ?? 'GET'} ${String(url).replace(G, '')}`;
      const body = init.body ? JSON.parse(init.body) : {};
      const out = answer(call, calls.filter((c) => c.call === call).length, body);
      calls.push({ call, body });
      if (out instanceof Error) throw out;
      if (out instanceof Response) return out;
      if (out === undefined) throw new Error(`unexpected ${call}`);
      return Response.json(out);
    }));
    return calls;
  }
  const refused = () => Response.json({ error: { message: 'no' } }, { status: 400 });

  it('Instagram: every slide in order with its alt text, then one container with the caption', async () => {
    const calls = meta((call, n) => (call === 'POST /ig/media' ? { id: `c${n + 1}` } : call.includes('?fields=status_code') ? { status_code: 'FINISHED' } : undefined));
    expect(await instagram.prepare(ctx)).toEqual({ containerId: 'c6' });
    const posts = calls.filter((c) => c.call.startsWith('POST')).map((c) => c.body);
    expect(posts.slice(0, 5)).toEqual(item.media.map((m, i) => ({ image_url: mediaUrlFor(m), is_carousel_item: true, alt_text: item.altText[i] })));
    expect(posts[5]).toEqual({ media_type: 'CAROUSEL', children: ['c1', 'c2', 'c3', 'c4', 'c5'], caption: item.body });
  });
  it('one refused slide stops the piece on both outlets before anything is visible', async () => {
    const ig = meta((call, n) => (call === 'POST /ig/media' ? (n === 2 ? refused() : { id: `c${n}` }) : undefined));
    await expect(instagram.prepare(ctx)).rejects.toThrow('slide 3 of 5');
    expect(ig.some((c) => c.body.media_type === 'CAROUSEL' || c.call.includes('publish'))).toBe(false);
    const fb = meta((call, n) => (call === 'POST /page/photos' ? (n === 2 ? refused() : { id: `p${n}` }) : call.startsWith('GET /page?') ? { access_token: 'pt' } : undefined));
    await expect(facebook.prepare(ctx)).rejects.toThrow('slide 3 of 5');
    expect(fb.filter((c) => c.call === 'POST /page/photos').every((c) => c.body.published === false)).toBe(true);
    expect(fb.some((c) => c.call === 'POST /page/feed')).toBe(false);
  });
  it('Facebook: one post shows all photos', async () => {
    const calls = meta((call) => (call === 'POST /page/feed' ? { id: 'page_1' } : call.startsWith('GET /page?') ? { access_token: 'pt' } : undefined));
    expect(await facebook.publish(ctx, { photoIds: ['p1', 'p2'] })).toEqual({ id: 'page_1', url: 'https://www.facebook.com/page_1' });
    expect(calls.at(-1)?.body).toEqual({ message: item.body, attached_media: [{ media_fbid: 'p1' }, { media_fbid: 'p2' }] });
  });
  it.each([
    ['no answer', () => new Error('socket hang up'), true],
    ['an error of the server', () => new Response('oops', { status: 502 }), true],
    ['a clear refusal', refused, false],
  ])('after %s, only a clear refusal may be tried again', async (_n, answer, ambiguous) => {
    meta((call) => (call.startsWith('GET /page?') ? { access_token: 'pt' } : answer()));
    for (const send of [() => facebook.publish(ctx, { photoIds: ['p1'] }), () => instagram.publish(ctx, { containerId: 'c' })]) {
      const err = await send().catch((e: Error & { ambiguous?: boolean }) => e);
      expect(Boolean((err as { ambiguous?: boolean }).ambiguous)).toBe(ambiguous);
    }
  });
  it('finds a live piece by its caption, and calls nothing absent that it could not read', async () => {
    const when = new Date().toISOString();
    meta((call) => (call.startsWith('GET /page?') ? { access_token: 'pt' } : call.startsWith('GET /ig/media?') ? { data: [{ id: 'photo', caption: item.body, media_type: 'IMAGE', timestamp: when }, { id: 'm1', caption: item.body, permalink: 'u', media_type: 'CAROUSEL_ALBUM', timestamp: when }] } : { data: [{ id: 'f1', message: item.body, permalink_url: 'f', created_time: when }] }));
    expect(await instagram.find(ctx)).toEqual({ state: 'live', id: 'm1', url: 'u' });
    expect(await facebook.settle(ctx)).toEqual({ state: 'live', id: 'f1', url: 'f' });
    meta(() => refused());
    expect((await facebook.settle(ctx)).state).toBe('unknown');
    expect((await instagram.settle(ctx, { containerId: 'c' })).state).toBe('unknown');
  });
});
