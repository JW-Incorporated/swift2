// The planner makes no film the peer review would hold back as a repeat of another piece. 2026-12-20: a site cut
// shared one story with a swipe post that was waiting as a draft, and the day's reel could never be cleared (#7916).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DUPLICATE_LOOKBACK_DAYS, findDuplicate } from '../lib/peer-review.mjs';
import { makeWorld } from './fixture';
import { takenFrom } from './make.mjs';
import { makePlan, pieceFor } from './plan.mjs';
import { queueItem } from './record.mjs';
import { readTaken, takenAmong, takenOrNone, takenSources } from './taken.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const NOW = Date.parse('2026-12-22T09:00:00Z');
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();
const VIDEO = { sha256: 'a'.repeat(64), bytes: 1, durationSec: 13, width: 1080, height: 1920 };

describe('takenSources', () => {
  const posted = [
    { platform: 'instagram', postedAt: ago(59), body: 'a night https://www.longlivets.com/?item=vault-red-a&utm_source=instagram' },
    { platform: 'instagram', postedAt: ago(61), sources: ['vault-red-old'] },
    { platform: 'facebook', mediaKind: 'reel', postedAt: ago(3), sources: ['clue-a', 'vault-red-b'] },
    { platform: 'x', sources: ['vault-red-undated'] },
  ];
  const queued = [{ mediaKind: 'carousel', sources: ['vault-fearless-a'] }];
  const drafts = [{ ref: 'PR #7897 social/queue/x.json', data: { mediaKind: 'carousel', sources: ['vault-fearless-b'] } }, { ref: 'PR #7900 social/queue/y.json', data: null }];
  const taken = takenSources({ posted, queued, drafts, now: NOW });

  it('takes every source of a post of the last 60 days, of the queue and of an open draft, from any lane', () => {
    expect(Object.keys(taken).sort()).toEqual(['clue-a', 'vault-fearless-a', 'vault-fearless-b', 'vault-red-a', 'vault-red-b', 'vault-red-undated']);
    expect(taken['vault-fearless-b']).toBe('the open draft PR #7897');
    expect(taken['vault-red-a']).toBe(`a post of ${ago(59).slice(0, 10)}`);
    expect(takenAmong(['vault-x', 'vault-fearless-a'], taken)).toEqual({ id: 'vault-fearless-a', where: 'a piece in the queue' });
    expect(takenAmong(['vault-x'], taken)).toBeNull();
    expect(takenAmong(['toString', 'constructor'], taken)).toBeNull();
  });
  it('is the peer review\'s own rule and window: what it calls a repeat is taken, and nothing else', () => {
    const pool = { posted, queued: [...queued.map((item, i) => ({ name: `q${i}`, item })), ...drafts.filter((d) => d.data).map((d) => ({ name: d.ref, item: d.data }))], now: NOW };
    for (const id of ['vault-red-a', 'vault-red-b', 'clue-a', 'vault-fearless-a', 'vault-fearless-b', 'vault-red-old', 'vault-free']) {
      const hit = findDuplicate({ mediaKind: 'reel', body: 'new words entirely', sources: [id] }, pool).hit;
      expect(Boolean(hit), id).toBe(Boolean(takenAmong([id], taken)));
    }
    expect(DUPLICATE_LOOKBACK_DAYS).toBe(60);
  });
});

describe('readTaken and what is left for the film job', () => {
  const root = () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'taken-'));
    for (const name of ['posted', 'queue']) mkdirSync(path.join(dir, 'social', name), { recursive: true });
    writeFileSync(path.join(dir, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'instagram', postedAt: ago(2), sources: ['vault-red-a'] }));
    writeFileSync(path.join(dir, 'social', 'queue', 'b.json'), JSON.stringify({ sources: ['vault-red-b'] }));
    return dir;
  };
  const gh = (args: string[]) => {
    if (args[0] === 'pr') return JSON.stringify([{ number: 7, headRefOid: 'abc', labels: [{ name: 'social-draft' }], files: [{ path: 'social/queue/c.json' }, { path: 'apps/web/public/social/c.jpg' }] }]);
    if (args[0] === 'api') return JSON.stringify({ content: Buffer.from(JSON.stringify({ sources: ['vault-red-c'] })).toString('base64') });
    throw new Error(`unexpected gh ${args.join(' ')}`);
  };
  it('reads the checkout and every open draft', () => {
    expect(Object.keys(readTaken({ root: root(), repo: 'o/r', gh, now: NOW })).sort()).toEqual(['vault-red-a', 'vault-red-b', 'vault-red-c']);
    expect(() => readTaken({ root: path.join(tmpdir(), 'no-such-checkout'), repo: 'o/r', gh, now: NOW })).toThrow(/social\/posted is missing/);
  });
  it('never stops the planner: without the list it warns and goes on', () => {
    const warn = vi.fn();
    expect(takenOrNone(() => { throw new Error('gh is down'); }, warn)).toEqual({});
    expect(warn.mock.calls[0][0]).toMatch(/^::warning::reel planner: .*gh is down/);
    expect(takenOrNone(() => ({ a: 'x' }), warn)).toEqual({ a: 'x' });
  });
  it('the film job reads it from the file due.mjs left, and an old file without it is no fault', () => {
    expect(takenFrom('m.json', () => ({ entries: [], taken: { 'vault-red-a': 'a post' } }))).toEqual({ 'vault-red-a': 'a post' });
    for (const left of [{ entries: [] }, { taken: null }, { taken: ['vault-red-a'] }, { taken: 'all' }]) expect(takenFrom('m.json', () => left)).toEqual({});
    expect([takenFrom(undefined), takenFrom('none')]).toEqual([{}, {}]);
  });
});

describe('the plan', () => {
  const FROM = '2026-12-14';
  const plan = async (taken?: Record<string, string>) => {
    const { slots } = await makePlan({ from: FROM, today: FROM, days: 14, earlier: [], world: { ...makeWorld(), ...(taken ? { taken } : {}) } as never });
    return (slots as Loose[]).filter((s) => s.piece).map((s) => ({ kind: s.kind as string, key: s.piece.candidate.key as string, item: queueItem(s.piece, VIDEO as never, {}) as Loose }));
  };
  it('makes nothing that shares a source with what another lane shows, and still fills its days', async () => {
    const first = await plan();
    const others = first.filter((p) => p.kind !== 'week').map((p) => p.item);
    for (const kind of ['site-cut', 'clue']) expect(first.map((p) => p.kind)).toContain(kind);
    const taken = takenSources({ queued: others, now: NOW });
    const second = await plan(taken);
    expect(second.length).toBeGreaterThanOrEqual(4);
    for (const { key, item } of second) {
      expect(takenAmong(item.sources, taken), key).toBeNull();
      expect(findDuplicate(item, { queued: others.map((other, i) => ({ name: `other-${i}`, item: other })), now: NOW }).hit ?? '', key).not.toMatch(/^same source/);
    }
    // Without the list the same days would have brought the same pieces.
    expect((await plan()).map((p) => p.key)).toEqual(first.map((p) => p.key));
  }, 120_000);
  it('says so for an anniversary and for a run through the Clue Web, before any film is made', async () => {
    const world = (taken: Record<string, string>) => ({ ...makeWorld(), taken }) as never;
    const day = { kind: 'on-this-day', key: 'on-this-day-a-night', date: FROM, stories: [{ id: 'vault-red-a' }] };
    expect(await pieceFor(day, [], world({ 'vault-red-a': 'the open draft PR #7897' }))).toEqual({ why: 'another piece shows it already' });
    const web = { kind: 'site-cut', key: 'site-web-clues-1', date: FROM, structures: ['web'], eras: [], stories: [], pool: [], web: { taps: ['The Lover house'], open: ['clue-orange-door-showgirl'], trail: 'The Snake' } };
    for (const id of ['egg-loverhouse-mv', 'clue-orange-door-showgirl', 'egg-snake-lwymmd']) expect(await pieceFor(web, [], world({ [id]: 'a post of 2026-12-18' })), id).toEqual({ why: 'another piece shows it already' });
    // The stories behind its clues are not on screen, so they do not hold it back: it gets as far as its own rules.
    expect((await pieceFor({ ...web, needs: 2 }, [], world({ 'vault-red-a': 'x' }))).why).toBe('too few rested stories');
  });
});
