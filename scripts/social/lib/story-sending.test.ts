// Sending a daily story: never twice, never late, never after what it rests on is gone.
// `fetch` answers only the addresses a test names, so nothing here can reach Meta.
import { describe, expect, it, vi } from 'vitest';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { facebook, instagram } from './platforms-story.mjs';
import { mediaUrlFor } from './queue.mjs';
import { adapters, dir, kinds, names, read, run, sentTo, unclear, useLane } from './reel-lane-harness.ts';
import { formatAnnotations, formatPostedNotification, formatReportMarkdown } from './run-report.mjs';
import { storyFormat } from './story-lane.mjs';
import { archive, AT, STILL, story, type Story } from './story-test-item.ts';
import { mergeParams } from './strategy-params.mjs';

useLane();
const NAME = 'story-2027-03-13';
const params = (perWeek = 5) => mergeParams({ media: { allowedKinds: ['photo', 'story'] }, stories: { maxPerPlatformPerWeek: perWeek } });
const put = async (item?: Story) => { const it = item ?? (await story()); await writeFile(path.join(dir('queue'), `${it.pieceId}.json`), JSON.stringify(it)); };
const at = (iso: string) => ({ now: new Date(iso), clock: () => Date.parse(iso) });
const go = (options: object = {}, stories = archive()) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => { if (url.includes('/stories/story-')) return new Response(new Uint8Array(STILL)); throw new Error(`unexpected ${url}`); }));
  return run({ ...at('2027-03-13T10:00:00Z'), env: { SOCIAL_STORIES_ENABLED: 'true' }, params: params(), format: storyFormat({ archive: async () => stories } as never), ...options });
};

describe('the story slot', () => {
  it('sends a story once, to Instagram only, and the record outlives it', async () => {
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'posted' });
    expect(await read('posted', `${NAME}--instagram.json`)).toMatchObject({ mediaKind: 'story', sources: ['vault-c'], body: expect.stringContaining('On this day') });
    await put(); // a run that starts again from the same queue
    await go();
    expect(sentTo).toEqual(['instagram']);
  });
  it.each([
    ['the switch is missing', { env: {} }],
    ['the switch is not exactly "true"', { env: { SOCIAL_STORIES_ENABLED: 'True' } }],
    ['only the other switches are on', { env: { SOCIAL_CAROUSEL_ENABLED: 'true', SOCIAL_VIDEO_ENABLED: 'true' } }],
    ['the kind is not allowed', { params: mergeParams({ media: { allowedKinds: ['photo', 'carousel'] } }) }],
    ['this run already posted something', { photoPosted: true }],
    ['the freeze is on', { isFrozen: async () => true }],
    ['the freeze cannot be read', { isFrozen: async () => { throw new Error('403'); } }],
    ['it is not time yet', at('2027-03-13T08:59:00Z')],
  ])('sends nothing when %s', async (_n, options) => {
    await put();
    await go(options);
    expect(sentTo).toEqual([]);
    expect([await names('queue'), await names('failed')]).toEqual([[`${NAME}.json`], []]);
  });
  it.each([['day', '2027-03-13T15:50:00Z', '2027-03-13T16:00:00Z'], ['pick', '2027-03-13T23:50:00Z', '2027-03-14T00:00:00Z']] as const)('a "%s" story is retired at its end, even one that still had tries left', async (kind, before, end) => {
    adapters.instagram.prepare.mockRejectedValue(new Error('HTTP 500'));
    await put(await story(kind));
    await go(at(before));
    const late = await go(at(end));
    expect(late).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('stale') })]);
    expect([sentTo, await names('queue')]).toEqual([[], []]);
  });
  it('allows as many a week as the settings say, and starts again on Monday', async () => {
    const day = (n: number) => `2027-03-${String(n).padStart(2, '0')}`; // the 8th is a Monday
    for (let n = 8; n <= 12; n += 1) await writeFile(path.join(dir('posted'), `story-${day(n)}--instagram.json`), JSON.stringify({ mediaKind: 'story', pieceId: `story-${day(n)}`, platform: 'instagram', scheduledAt: `${day(n)}T09:00:00Z`, postedAt: `${day(n)}T17:00:00Z` }));
    await put(await story('pick'));
    await go();
    expect(sentTo).toEqual([]);
    await go({ params: params(6) });
    expect(sentTo).toHaveLength(1);
    await put(await story('pick', { scheduledAt: '2027-03-15T09:00:00Z' }));
    await go(at('2027-03-15T18:00:00Z'));
    expect(sentTo).toHaveLength(2);
  });
  it('is not sent when its story was withdrawn after the approval', async () => {
    await put();
    expect((await go({}, archive().slice(0, 2)))[0].error).toContain('not in the archive');
    expect(sentTo).toEqual([]);
  });
  const HELD = { state: 'live', id: 'hand', url: 'u', note: 'Recognised by its time only: x' };
  const report = (o: object[]) => formatReportMarkdown(o as never) + formatAnnotations(o as never).join('\n');

  it('a story settled after midnight counts for its own day, so the next one still goes out', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await put(await story('pick'));
    await go(at('2027-03-13T23:50:00Z'));
    adapters.instagram.settle.mockResolvedValue({ state: 'live' });
    await go(at('2027-03-14T00:20:00Z'));
    expect((await read('posted', `${NAME}--instagram.json`)).postedAt).toContain('2027-03-14');
    await put(await story('pick', { scheduledAt: '2027-03-14T09:00:00Z' }));
    await go(at('2027-03-14T09:05:00Z'));
    expect(sentTo).toEqual(['instagram']);
  });
  it('a lost answer nobody can settle ends as "could not be confirmed", never as posted', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await put(await story('pick'));
    expect((await go())[0].error).toContain('UNCLEAR, the story may be live');
    expect(kinds(await go(at('2027-03-13T23:40:00Z')))).toEqual({ instagram: 'skipped' });
    const last = await go(at('2027-03-14T00:10:00Z'));
    expect(last).toEqual([expect.objectContaining({ kind: 'failed', unconfirmed: true, error: expect.stringContaining('could not be confirmed') })]);
    expect(await names('posted')).toEqual([]);
    expect(await read('failed', `${NAME}--instagram.json`)).toMatchObject({ unconfirmed: true, failureReason: expect.stringContaining('look at the account by hand') });
    const text = report(last);
    expect(text).toContain('1 COULD NOT BE CONFIRMED (instagram 1)');
    expect(text).toContain('### ❓ 1 could not be confirmed');
    expect(text).toContain('post could not be confirmed::');
    expect(text).not.toMatch(/NOT published|permanently failed|PERMANENTLY|posted \(/);
    expect(formatPostedNotification(last as never)).toBeNull();
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
    expect(await go(at('2027-03-14T00:40:00Z'))).toEqual([]);
  });
  it.each([['day', '2027-03-13T15:59:00Z', 2], ['day', '2027-03-13T16:00:00Z', 1], ['day', '2027-03-13T23:30:00Z', 1], ['pick', '2027-03-13T23:30:00Z', 2], ['pick', '2027-03-14T00:00:00Z', 1]] as const)(
    'a "%s" story whose first try is held from 08:00 UTC is sent a second time at %s: %i send(s) in all', async (kind, second, sends) => {
      adapters.instagram.publish.mockRejectedValueOnce(unclear());
      adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
      await put(await story(kind, { scheduledAt: '2027-03-13T08:00:00Z' }));
      await go(at('2027-03-13T08:00:00Z'));
      await go(at('2027-03-13T08:31:00Z'));
      await go(at(second));
      expect(adapters.instagram.publish).toHaveBeenCalledTimes(sends);
    });
  it('a "day" story that could not be confirmed at 16:05 is never tried again, and the next day still has its place', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    await put(await story('day', { scheduledAt: '2027-03-13T08:00:00Z' }));
    await go(at('2027-03-13T08:00:00Z'));
    expect(await go(at('2027-03-13T16:05:00Z'))).toEqual([expect.objectContaining({ kind: 'failed', unconfirmed: true })]);
    for (const iso of ['2027-03-13T16:40:00Z', '2027-03-14T00:40:00Z', '2027-03-14T07:00:00Z']) expect(await go(at(iso))).toEqual([]);
    await put(await story('pick', { scheduledAt: '2027-03-14T09:00:00Z' }));
    await go(at('2027-03-14T09:05:00Z'));
    expect([sentTo, adapters.instagram.publish.mock.calls.length]).toEqual([['instagram'], 2]);
  });
  it('one that could not be confirmed still uses up its place in the week', async () => {
    const old = { mediaKind: 'story', pieceId: 'story-2027-03-12', platform: 'instagram', scheduledAt: '2027-03-12T09:00:00Z', lastAttemptAt: '2027-03-13T00:10:00Z' };
    for (const [unconfirmed, sent] of [[true, 0], [false, 1]] as const) {
      await writeFile(path.join(dir('failed'), 'story-2027-03-12--instagram.json'), JSON.stringify({ ...old, unconfirmed }));
      await put(await story('pick'));
      await go({ params: params(1) });
      expect(sentTo).toHaveLength(sent);
    }
  });
  it('after a lost answer it is sent again only when two looks, 30 minutes apart, find nothing', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
    await put();
    await go();
    const tries = async (iso: string) => { const o = await go(at(iso)); return [o.map((x) => x.kind), adapters.instagram.publish.mock.calls.length]; };
    expect(await tries('2027-03-13T10:31:00Z')).toEqual([['skipped'], 1]);
    expect(await tries('2027-03-13T11:00:30Z')).toEqual([['skipped'], 1]);
    adapters.instagram.settle.mockResolvedValueOnce({ state: 'unknown', reason: 'x' }); // a list that cannot be read is no second no
    expect(await tries('2027-03-13T11:02:00Z')).toEqual([['skipped'], 1]);
    expect(await tries('2027-03-13T11:30:00Z')).toEqual([['posted'], 2]);
  });
  it('a story that shows up late in the list is never sent a second time', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    adapters.instagram.settle.mockResolvedValueOnce({ state: 'absent' }).mockResolvedValueOnce({ state: 'live', id: 'ours' });
    await put();
    await go();
    await go(at('2027-03-13T10:31:00Z'));
    expect(kinds(await go(at('2027-03-13T11:02:00Z')))).toEqual({ instagram: 'posted' });
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });
  it('one last look right before the second send: ours, if it shows up only then', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
    await put();
    await go();
    await go(at('2027-03-13T10:31:00Z'));
    adapters.instagram.find.mockResolvedValue(HELD);
    expect(kinds(await go(at('2027-03-13T11:02:00Z')))).toEqual({ instagram: 'posted' });
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });
  it('one not listed at all after its day is over is a plain failure, after a second look', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
    adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
    await put(await story('pick'));
    await go(at('2027-03-13T23:50:00Z'));
    expect(kinds(await go(at('2027-03-14T00:20:00Z')))).toEqual({ instagram: 'skipped' });
    const last = await go(at('2027-03-14T00:51:00Z'));
    expect(last).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('turned out not to be live') })]);
    expect(last[0]).not.toHaveProperty('unconfirmed');
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });
  it('a match by time alone is recorded, and the run report says so', async () => {
    adapters.instagram.find.mockResolvedValue(HELD);
    await put();
    const outcomes = await go();
    expect(kinds(outcomes)).toEqual({ instagram: 'posted' });
    expect(sentTo).toEqual([]);
    expect(report(outcomes)).toContain('Recognised by its time only');
    expect(formatPostedNotification(outcomes as never)?.body).toContain('Recognised by its time only');
    expect((await read('posted', `${NAME}--instagram.json`)).note).toContain('by its time only');
  });
  it('a story made by hand does not cover up a try that Meta refused', async () => {
    adapters.instagram.publish.mockRejectedValueOnce(new Error('Meta says (#10) no permission'));
    await put();
    expect(kinds(await go())).toEqual({ instagram: 'retrying' });
    adapters.instagram.find.mockResolvedValue(HELD);
    const outcomes = await go(at('2027-03-13T10:30:00Z'));
    expect(outcomes).toEqual([expect.objectContaining({ kind: 'failed', unconfirmed: true, error: expect.stringContaining('(#10) no permission') })]);
    expect([sentTo, await names('posted'), await names('queue')]).toEqual([[], [], []]);
  });
});

describe('the outlets', () => {
  const G = 'https://graph.facebook.com/v25.0';
  const SENT = '2027-03-13T10:00:00.000Z';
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
  it('Instagram looks at the clock again between the container and the publish', async () => {
    const calls = meta({ 'POST /ig/media_publish': { id: 'm1' }, 'POST /ig/media': { id: 'c1' }, 'GET /c1?': { status_code: 'FINISHED' } });
    let now = Date.parse('2027-03-13T15:59:00Z');
    const ctx = { ...(await ctxAt(SENT)), now: () => now };
    const handle = await instagram.prepare(ctx);
    now = Date.parse('2027-03-13T16:00:00Z');
    await expect(instagram.publish(ctx, handle)).rejects.toThrow('the day of this story is over');
    expect(calls.filter((c) => c.call.includes('media_publish'))).toEqual([]);
  });
  it('neither outlet shows anything once the day is over, however long the upload took', async () => {
    const calls = meta({ 'POST ': { id: 'x', success: true, post_id: 'x' } });
    const ctx = await ctxAt('2027-03-13T16:00:00Z');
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
    meta(lists('2027-03-13T09:30:00Z'));
    expect([await instagram.find(ctx), await facebook.find(ctx)]).toEqual([{ state: 'live', id: 'i1', url: 'u', note }, { state: 'live', id: 'f1', url: 'f', note }]);
    meta(lists('2027-03-13T08:50:00Z'));
    expect([await instagram.find(ctx), await facebook.find(ctx)]).toEqual([{ state: 'absent' }, { state: 'absent' }]);
    expect(AT).toBe(ctx.item.scheduledAt);
  });
  it("yesterday's story, sent as late as it can be and listed after midnight, is never taken for today's", async () => {
    // Also without the hours of lib/story-item.mjs: the look starts in the story's own day.
    for (const scheduledAt of ['2027-03-13T08:00:00Z', '2027-03-13T00:00:00Z']) {
      const ctx = { ...(await ctxAt(SENT)), item: { ...(await story()), scheduledAt } };
      meta({ 'GET /ig/stories?': { data: [{ id: 'i0', timestamp: '2027-03-12T23:59:30Z' }] }, 'GET /page/stories?': { data: [{ post_id: 'f0', creation_time: unix('2027-03-12T23:59:30Z') }] } });
      expect([await instagram.find(ctx), await facebook.find(ctx)]).toEqual([{ state: 'absent' }, { state: 'absent' }]);
    }
    meta({ 'GET /ig/stories?': { data: [{ id: 'i0', timestamp: '2027-03-13T00:04:00Z' }] } });
    expect(await instagram.find({ ...(await ctxAt(SENT)), item: await story('day', { scheduledAt: '2027-03-13T08:00:00Z' }) })).toEqual({ state: 'absent' });
  });
  it('of several stories it takes the first one made since the planned time', async () => {
    meta({ 'GET /ig/stories?': { data: [{ id: 'later', timestamp: '2027-03-13T09:50:00Z' }, { id: 'first', timestamp: '2027-03-13T09:31:00Z' }, { id: 'old', timestamp: '2027-03-13T08:00:00Z' }] } });
    expect((await instagram.find(await ctxAt(SENT))).id).toBe('first');
  });
  it('a list that cannot be read stops the first try too', async () => {
    meta({});
    await expect(instagram.find(await ctxAt(SENT))).rejects.toThrow();
    meta({ 'GET /page/stories?': { data: [{ post_id: 'f1' }] } });
    await expect(facebook.find(await ctxAt(SENT))).rejects.toThrow('without a time');
  });
  it('after a lost answer the upload is asked first, then the list, and only a clear no is a no', async () => {
    const handle = { containerId: 'c1', photoId: 'p1', at: SENT };
    const soon = await ctxAt('2027-03-13T10:20:00Z');
    const ig = async (status: unknown, data: object[] | Error = []) => {
      meta({ 'GET /c1?': status instanceof Error ? status : { status_code: status }, 'GET /ig/stories?': data instanceof Error ? data : { data } });
      return instagram.settle(soon, handle);
    };
    const shown = [{ id: 'i1', timestamp: '2027-03-13T10:00:05Z', permalink: 'u' }];
    const lost = new Error('hang up');
    expect(await ig('PUBLISHED', lost)).toEqual({ state: 'live', id: null, url: null });
    expect((await ig('FINISHED')).state).toBe('absent');
    expect((await ig('ERROR', shown)).state).toBe('absent'); // Meta refused ours: the one shown is another
    expect(await ig('FINISHED', shown)).toMatchObject({ state: 'unknown', reason: expect.stringContaining('made by hand') });
    expect(await ig('IN_PROGRESS', shown)).toMatchObject({ state: 'live', id: 'i1', note: expect.stringContaining('by its time only') });
    expect(await ig(lost, shown)).toMatchObject({ state: 'live', note: expect.stringContaining('by its time only') });
    for (const status of ['IN_PROGRESS', 'EXPIRED', undefined, lost]) expect((await ig(status)).state).toBe('unknown');
    expect((await ig('FINISHED', lost)).state).toBe('unknown');
    meta({ 'GET /page/stories?': { data: [] } });
    expect((await facebook.settle(soon, handle)).state).toBe('absent');
    meta({});
    expect((await facebook.settle(soon, handle)).state).toBe('unknown');
  });
  it('an empty list that no longer reaches back proves nothing', async () => {
    const handle = { containerId: 'c1', photoId: 'p1', at: SENT };
    meta({ 'GET /ig/stories?': { data: [] }, 'GET /page/stories?': { data: [] }, 'GET /c1?': { status_code: 'FINISHED' } });
    const nextDay = await ctxAt('2027-03-14T10:00:00Z');
    expect([await instagram.settle(nextDay, handle), await facebook.settle(nextDay, handle)].map((r) => r.state)).toEqual(['unknown', 'unknown']);
  });
});
