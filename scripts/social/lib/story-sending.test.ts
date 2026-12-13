// Sending a daily story: never twice, never late, never after what it rests on is gone.
// `fetch` answers only the addresses a test names, so nothing here can reach Meta.
import { describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { facebook, instagram } from './platforms-story.mjs';
import { mediaUrlFor } from './queue.mjs';
import { adapters, dir, kinds, names, read, root, run, sentTo, unclear, useLane } from './reel-lane-harness.ts';
import { storyFormat } from './story-lane.mjs';
import { archive, AT, POST, posted, STILL, story, type Story } from './story-test-item.ts';
import { mergeParams } from './strategy-params.mjs';

useLane();
const NAME = 'story-2027-03-13';
const params = (perWeek = 5) => mergeParams({ media: { allowedKinds: ['photo', 'story'] }, stories: { maxPerPlatformPerWeek: perWeek } });
const put = async (item?: Story) => { const it = item ?? (await story()); await writeFile(path.join(dir('queue'), `${it.pieceId}.json`), JSON.stringify(it)); };
const at = (iso: string) => ({ now: new Date(iso), clock: () => Date.parse(iso) });
const go = (options: object = {}, stories = archive()) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (url.includes('/stories/story-')) return new Response(new Uint8Array(STILL)); throw new Error(`unexpected ${url}`); }));
  return run({ ...at('2027-03-13T18:00:00Z'), env: { SOCIAL_STORIES_ENABLED: 'true' }, params: params(), format: storyFormat({ root, archive: async () => stories } as never), ...options });
};

describe('the story slot', () => {
  it('sends a story to both outlets once, and the record outlives it', async () => {
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'posted', facebook: 'posted' });
    expect(await read('posted', `${NAME}--instagram.json`)).toMatchObject({ mediaKind: 'story', sources: ['vault-c'], body: expect.stringContaining('On this day') });
    await put(); // a run that starts again from the same queue
    await go();
    expect(sentTo).toHaveLength(2);
  });
  it.each([
    ['the switch is missing', { env: {} }],
    ['the switch is not exactly "true"', { env: { SOCIAL_STORIES_ENABLED: 'True' } }],
    ['only the other switches are on', { env: { SOCIAL_CAROUSEL_ENABLED: 'true', SOCIAL_VIDEO_ENABLED: 'true' } }],
    ['the kind is not allowed', { params: mergeParams({ media: { allowedKinds: ['photo', 'carousel'] } }) }],
    ['this run already posted something', { photoPosted: true }],
    ['the freeze is on', { isFrozen: async () => true }],
    ['the freeze cannot be read', { isFrozen: async () => { throw new Error('403'); } }],
    ['it is not time yet', at('2027-03-13T16:00:00Z')],
  ])('sends nothing when %s', async (_n, options) => {
    await put();
    await go(options);
    expect(sentTo).toEqual([]);
    expect([await names('queue'), await names('failed')]).toEqual([[`${NAME}.json`], []]);
  });
  it('is retired at midnight, even one that still had tries left', async () => {
    adapters.instagram.prepare.mockRejectedValue(new Error('HTTP 500'));
    await put(await story('day', { targets: ['instagram'] }));
    await go(at('2027-03-13T23:50:00Z'));
    const late = await go(at('2027-03-14T00:00:00Z'));
    expect(late).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('stale') })]);
    expect([sentTo, await names('queue')]).toEqual([[], []]);
  });
  it('allows as many a week as the settings say, and starts again on Monday', async () => {
    const day = (n: number) => `2027-03-${String(n).padStart(2, '0')}`; // the 8th is a Monday
    for (let n = 8; n <= 12; n += 1) await writeFile(path.join(dir('posted'), `story-${day(n)}--instagram.json`), JSON.stringify({ mediaKind: 'story', pieceId: `story-${day(n)}`, platform: 'instagram', postedAt: `${day(n)}T17:00:00Z` }));
    await put(await story('pick', { targets: ['instagram'] }));
    await go();
    expect(sentTo).toEqual([]);
    await go({ params: params(6) });
    expect(sentTo).toHaveLength(1);
    await put(await story('pick', { targets: ['instagram'], scheduledAt: '2027-03-15T17:00:00Z' }));
    await go(at('2027-03-15T18:00:00Z'));
    expect(sentTo).toHaveLength(2);
  });
  it('is not sent when its story was withdrawn after the approval', async () => {
    await put();
    expect((await go({}, archive().slice(0, 2)))[0].error).toContain('not in the archive');
    expect(sentTo).toEqual([]);
  });
  it.each([['stands', '{}', ['instagram']], ['was taken down', JSON.stringify({ [POST]: 'x' }), []]])('a nudge whose post %s', async (_n, handled, sent) => {
    await writeFile(path.join(dir('posted'), POST), JSON.stringify(posted().records.get(POST)));
    await writeFile(path.join(root, 'social/withdrawn-handled.json'), handled);
    await put(await story('nudge'));
    const outcomes = await go();
    expect(sentTo).toEqual(sent);
    if (!sent.length) expect(outcomes[0].error).toContain('the post was taken down');
  });
  it('a lost answer is never sent again, and is counted as sent when nobody can say', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await put(await story('day', { targets: ['instagram'] }));
    expect((await go())[0].error).toContain('UNCLEAR, the story may be live');
    await go(at('2027-03-13T19:00:00Z'));
    adapters.instagram.settle.mockResolvedValue({ state: 'live', note: 'Counted as sent without proof: x' } as never);
    expect(kinds(await go(at('2027-03-14T01:00:00Z')))).toEqual({ instagram: 'posted' });
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
    expect((await read('posted', `${NAME}--instagram.json`)).note).toContain('without proof');
  });
});

describe('the outlets', () => {
  const G = 'https://graph.facebook.com/v25.0';
  const SENT = '2027-03-13T18:00:00.000Z';
  const ctxAt = async (iso: string) => ({ item: await story(), env: { IG_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: 'ig', FB_PAGE_ID: 'page' }, sleep: async () => {}, now: () => Date.parse(iso) });
  function meta(answers: Record<string, unknown>) {
    const calls: { call: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: { method?: string; body?: string } = {}) => {
      const call = `${init.method ?? 'GET'} ${String(url).replace(G, '')}`;
      calls.push({ call, body: init.body ? JSON.parse(init.body) : {} });
      const key = Object.keys({ 'GET /page?': 1, ...answers }).find((k) => call.startsWith(k));
      const out = key === 'GET /page?' ? { access_token: 'pt' } : key && answers[key];
      if (out instanceof Error) throw out;
      if (out instanceof Response) return out.clone();
      if (!out) throw new Error(`unexpected ${call}`);
      return Response.json(out);
    }));
    return calls;
  }
  const unix = (iso: string) => String(Date.parse(iso) / 1000);

  it('Instagram: a STORIES container with the picture and nothing else, then one publish', async () => {
    const calls = meta({ 'POST /ig/media_publish': { id: 'm1' }, 'POST /ig/media': { id: 'c1' }, 'GET /c1?': { status_code: 'FINISHED' }, 'GET /m1?': { permalink: 'u' } });
    const ctx = await ctxAt(SENT);
    const handle = await instagram.prepare(ctx);
    expect(handle).toEqual({ containerId: 'c1', at: SENT });
    expect(calls.find((c) => c.call === 'POST /ig/media')?.body).toEqual({ media_type: 'STORIES', image_url: mediaUrlFor(ctx.item.media[0]) });
    expect(await instagram.publish(ctx, handle)).toEqual({ id: 'm1', url: 'u' });
  });
  it('Facebook: an unseen photo, then one photo story', async () => {
    const calls = meta({ 'POST /page/photos': { id: 'p1' }, 'POST /page/photo_stories': { success: true, post_id: 's1' } });
    const ctx = await ctxAt(SENT);
    const handle = await facebook.prepare(ctx);
    expect(calls.find((c) => c.call === 'POST /page/photos')?.body).toEqual({ url: mediaUrlFor(ctx.item.media[0]), published: false, alt_text_custom: ctx.item.altText[0] });
    expect(await facebook.publish(ctx, handle)).toEqual({ id: 's1' });
    expect(calls.at(-1)?.body).toEqual({ photo_id: 'p1' });
  });
  it('neither outlet shows anything once the day is over, however long the upload took', async () => {
    const calls = meta({ 'POST ': { id: 'x', success: true, post_id: 'x' } });
    const ctx = await ctxAt('2027-03-14T00:00:00Z');
    for (const send of [() => instagram.publish(ctx, { containerId: 'c1' }), () => facebook.publish(ctx, { photoId: 'p1' })]) {
      const err = await send().catch((e: Error & { ambiguous?: boolean }) => e) as Error & { ambiguous?: boolean };
      expect(err.message).toContain('the day of this story is over');
      expect(err.ambiguous).toBeUndefined();
    }
    expect(calls.filter((c) => c.call.startsWith('POST'))).toEqual([]);
  });
  it.each([['no answer', new Error('hang up'), true], ['a server error', new Response('x', { status: 502 }), true], ['a yes without an id', Response.json({ success: true }), true], ['a refusal', Response.json({ error: {} }, { status: 400 }), undefined]])('Facebook after %s', async (_n, answer, ambiguous) => {
    meta({ 'POST /page/photo_stories': answer });
    const err = await facebook.publish(await ctxAt(SENT), { photoId: 'p1' }).catch((e: Error) => e);
    expect((err as { ambiguous?: boolean }).ambiguous || undefined).toBe(ambiguous);
  });
  it('any story since the planned time counts as ours; an older one does not', async () => {
    const ctx = await ctxAt(SENT);
    const lists = (iso: string) => ({ 'GET /ig/stories?': { data: [{ id: 'i1', timestamp: iso, permalink: 'u' }] }, 'GET /page/stories?': { data: [{ post_id: 'f1', creation_time: unix(iso), url: 'f' }] } });
    const note = expect.stringContaining('by its time only');
    meta(lists('2027-03-13T17:30:00Z'));
    expect([await instagram.find(ctx), await facebook.find(ctx)]).toEqual([{ state: 'live', id: 'i1', url: 'u', note }, { state: 'live', id: 'f1', url: 'f', note }]);
    meta(lists('2027-03-13T09:00:00Z'));
    expect([await instagram.find(ctx), await facebook.find(ctx)]).toEqual([{ state: 'absent' }, { state: 'absent' }]);
    expect(AT).toBe(ctx.item.scheduledAt);
  });
  it('a list that cannot be read stops the first try too', async () => {
    meta({});
    await expect(instagram.find(await ctxAt(SENT))).rejects.toThrow();
    meta({ 'GET /page/stories?': { data: [{ post_id: 'f1' }] } });
    await expect(facebook.find(await ctxAt(SENT))).rejects.toThrow('without a time');
  });
  it('after a lost answer: the list, then the container, and only a clear no is a no', async () => {
    const empty = { 'GET /ig/stories?': { data: [] }, 'GET /page/stories?': { data: [] } };
    const handle = { containerId: 'c1', photoId: 'p1', at: SENT };
    const soon = await ctxAt('2027-03-13T18:20:00Z');
    meta({ ...empty, 'GET /c1?': { status_code: 'PUBLISHED' } });
    expect((await instagram.settle(soon, handle)).state).toBe('live');
    meta({ ...empty, 'GET /c1?': { status_code: 'FINISHED' } });
    expect([(await instagram.settle(soon, handle)).state, (await facebook.settle(soon, handle)).state]).toEqual(['absent', 'absent']);
    meta({ ...empty, 'GET /c1?': { status_code: 'IN_PROGRESS' } });
    expect((await instagram.settle(soon, handle)).state).toBe('unknown');
    meta({});
    expect((await facebook.settle(soon, handle)).state).toBe('unknown');
  });
  it('when the list no longer reaches back, or cannot be read after the day, it counts as sent and says so', async () => {
    const handle = { containerId: 'c1', photoId: 'p1', at: SENT };
    meta({ 'GET /ig/stories?': { data: [] }, 'GET /page/stories?': { data: [] }, 'GET /c1?': { status_code: 'EXPIRED' } });
    const nextDay = await ctxAt('2027-03-14T18:00:00Z');
    for (const outlet of [instagram, facebook]) expect(await outlet.settle(nextDay, handle as never)).toMatchObject({ state: 'live', id: null, note: expect.stringContaining('without proof') });
    meta({});
    expect(await facebook.settle(await ctxAt('2027-03-14T01:00:00Z'), handle)).toMatchObject({ state: 'live', note: expect.stringContaining('without proof') });
  });
});
