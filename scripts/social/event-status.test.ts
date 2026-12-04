// #7389: with no Supabase credentials the event sensor reads the site's public
// feed, and a read that failed never prints a status that looks like a quiet day.
import { describe, expect, it } from 'vitest';
import { sensorFailureReason } from './check-event-transition.mjs';
import { readEventStatus } from './event-status.mjs';
import { buildEventStatus } from './lib/event-status.mjs';
import { PUBLIC_LIVE_NEWS_URL } from './lib/live-news-public.mjs';

const NOW = Date.parse('2026-12-03T15:00:00Z');
const DAY_MS = 86_400_000;
const at = (ms: number) => new Date(ms).toISOString();
/** Rows shaped like `/vault/live/tloas` (invented values). */
const item = (id: string, over: Record<string, unknown> = {}) => ({
  id, storyId: `story-${id}`, observedOn: '2026-12-01', eraId: 'tloas', headline: `Headline ${id}`, status: 'reported',
  heat: 1, sources: [{ name: 'Outlet' }], expiresAt: '2026-12-10T00:00:00Z', redlineOk: true, ...over,
});
const theory = (id: string, over: Record<string, unknown> = {}) => ({
  id, name: `Theory ${id}`, claim: 'a claim', status: 'rumor', outcome: 'open', heat: 5, expiresAt: '2026-12-20T00:00:00Z', ...over,
});
const feed = (items: unknown[], theories: unknown[] = []) => ({ items, theories, signals: [] });
const respond = (body: unknown, status = 200) => async () => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const noClient = () => {
  throw new Error('the Supabase client must not be built on the public path');
};

async function read(fetchImpl: unknown, { env = {}, createClient = noClient }: { env?: Record<string, string>; createClient?: unknown } = {}) {
  const logs: string[] = [];
  const calls: [string, RequestInit][] = [];
  const spy = async (url: string, init: RequestInit) => (calls.push([url, init]), (fetchImpl as (...a: unknown[]) => unknown)(url, init));
  const status = await readEventStatus({ env, nowMs: NOW, fetchImpl: spy, createClient, log: (line: string) => logs.push(line) });
  return { status, logs, calls };
}

describe('no credentials: the public feed is the source', () => {
  it('a quiet feed prints exactly the default status, from one GET of the era route', async () => {
    const { status, logs, calls } = await read(respond(feed([item('a'), item('b')])));
    expect(JSON.stringify(status)).toBe(JSON.stringify(buildEventStatus(undefined, NOW)));
    expect(status).toEqual({ mode: 'normal', kind: null, id: null, windingDown: false, blendTier: null, reservedBeats: 0 });
    expect(calls.map(([url]) => url)).toEqual([PUBLIC_LIVE_NEWS_URL]);
    expect(logs).toEqual(['event-status: source=public feed (2 items, 0 theories)']);
  });

  it('a live countdown is an event: far beyond 48h, near inside it, and it beats a hot theory', async () => {
    const far = await read(respond(feed([item('a'), item('cd', { countdownTargetAt: at(NOW + 5 * DAY_MS) })], [theory('hot', { heat: 9 })])));
    expect(far.status).toEqual({
      mode: 'event', kind: 'countdown', id: 'cd', target: at(NOW + 5 * DAY_MS), daysToResolution: 5, blendTier: 'far', reservedBeats: 1, windingDown: false,
    });
    const near = await read(respond(feed([item('cd', { countdownTargetAt: at(NOW + DAY_MS / 2) })])));
    expect(near.status).toMatchObject({ mode: 'event', kind: 'countdown', id: 'cd', blendTier: 'near', reservedBeats: 2 });
  });

  it('a big theory is an event when no countdown is live, hottest first', async () => {
    const { status, logs } = await read(respond(feed([item('a')], [theory('warm', { heat: 4 }), theory('hot', { heat: 7 })])));
    expect(status).toEqual({ mode: 'event', kind: 'theory', id: 'hot', heat: 7, blendTier: 'far', reservedBeats: 1, windingDown: false });
    expect(logs).toEqual(['event-status: source=public feed (1 items, 2 theories)']);
  });

  it('rows that are resolved, closed, cold or no longer live do not make an event', async () => {
    const items = [
      item('a'),
      item('resolved', { countdownTargetAt: at(NOW + DAY_MS), countdownResolvedAt: at(NOW - DAY_MS) }),
      item('past', { countdownTargetAt: at(NOW - DAY_MS) }),
      item('expired', { countdownTargetAt: at(NOW + DAY_MS), expiresAt: at(NOW - 1000) }),
      item('held', { countdownTargetAt: at(NOW + DAY_MS), redlineOk: false }),
    ];
    const theories = [theory('cold', { heat: 2 }), theory('debunked', { heat: 9, status: 'debunked' }), theory('faded', { heat: 9, status: 'faded' }), theory('gone', { heat: 9, expiresAt: at(NOW - 1000) })];
    expect((await read(respond(feed(items, theories)))).status.mode).toBe('normal');
  });
});

describe('no credentials and no readable feed: a loud failure, never a default status', () => {
  const cases: [string, unknown, RegExp][] = [
    ['non-200', respond({}, 503), /HTTP 503/],
    ['bad JSON', async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }), /Unexpected token/],
    ['no items array', respond({ theories: [] }), /no items array/],
    ['no theories array', respond({ items: [item('a')] }), /no theories array/],
    ['zero items (the route answers this when its own read fails)', respond(feed([], [theory('hot', { heat: 9 })])), /no items, same as a failed read/],
    ['network error', async () => { throw new Error('getaddrinfo ENOTFOUND'); }, /ENOTFOUND/],
  ];
  it.each(cases)('%s', async (_label, fetchImpl, why) => {
    const logs: string[] = [];
    const failure = await readEventStatus({ env: {}, nowMs: NOW, fetchImpl: fetchImpl as typeof fetch, createClient: noClient, log: (line: string) => logs.push(line) }).catch((err: Error) => err);
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toMatch(/^event sensor could not read: no Supabase credentials, public feed failed \(/);
    expect((failure as Error).message).toMatch(why);
    expect((failure as Error).message.length).toBeLessThanOrEqual(120);
    expect(logs).toEqual([]);
  });

  it('the callers get the sensor\'s own reason, not the command line', () => {
    const stderr = '[event-status] error: Error: event sensor could not read: no Supabase credentials, public feed failed (HTTP 503)\n    at loadPublicFeed (file:///x.mjs:1:1)\n';
    expect(sensorFailureReason({ message: 'Command failed: node tsx event-status.mjs\n...', stderr })).toBe('event sensor could not read: no Supabase credentials, public feed failed (HTTP 503)');
    expect(sensorFailureReason({ message: 'Command failed: node tsx event-status.mjs\nCannot find module', stderr: '' })).toBe('Command failed: node tsx event-status.mjs');
  });
});

describe('credentials set: Supabase first, as before', () => {
  const env = { NEXT_PUBLIC_SUPABASE_URL: 'https://db.example', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable' };
  const client = (seen: unknown[]) => (creds: unknown) => ({
    getCurrentItems: async (eraId: string) => (seen.push([creds, eraId]), [item('a')]),
  });

  it('reads current_item through the knowledge client and live_theory over REST, never the public feed', async () => {
    const seen: unknown[] = [];
    const { status, logs, calls } = await read(respond([{ id: 'th', heat: 6, status: 'rumor', name: 'ignored' }]), { env, createClient: client(seen) });
    expect(seen).toEqual([[{ supabaseUrl: 'https://db.example', supabaseKey: 'publishable' }, 'tloas']]);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toMatch(/^https:\/\/db\.example\/rest\/v1\/live_theory\?select=/);
    expect((calls[0][1].headers as Record<string, string>).apikey).toBe('publishable');
    expect(status).toEqual({ mode: 'event', kind: 'theory', id: 'th', heat: 6, blendTier: 'far', reservedBeats: 1, windingDown: false });
    expect(logs).toEqual(['event-status: source=supabase (1 items, 1 theories)']);
  });

  it('a failed Supabase read still throws and does not fall back', async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: string) => (calls.push(url), { ok: false, status: 500, json: async () => ({}) });
    await expect(readEventStatus({ env, nowMs: NOW, fetchImpl, createClient: client([]), log: () => {} })).rejects.toThrow('live_theory: HTTP 500');
    expect(calls).toHaveLength(1);
  });
});
