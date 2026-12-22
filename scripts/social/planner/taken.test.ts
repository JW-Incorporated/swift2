// The planner makes no film the peer review would hold back as a repeat of another piece. 2026-12-20: a site cut
// shared one story with a swipe post that was waiting as a draft, and the day's reel could never be cleared (#7916).
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { peerContext } from '../judge-drafts.mjs';
import { DUPLICATE_LOOKBACK_DAYS, findDuplicate } from '../lib/peer-review.mjs';
import { makeWorld } from './fixture';
import { takenFrom } from './make.mjs';
import { makePlan, pieceFor } from './plan.mjs';
import { queueItem } from './record.mjs';
import { addTaken, readTaken, takenAmong, takenOrNone, takenSources } from './taken.mjs';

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
  // The shape of the review's own pool (peerContext): the queue and the open drafts as `{ name, item }`.
  const queued = [{ name: 'carousel-a', item: { mediaKind: 'carousel', sources: ['vault-fearless-a'] } }, { name: 'carousel-b', item: { mediaKind: 'carousel', sources: ['vault-fearless-b'] } }, { name: 'torn', item: null }];
  const taken = takenSources({ posted, queued, now: NOW });

  it('takes every source of a post of the last 60 days, of the queue and of an open draft, from any lane', () => {
    expect(Object.keys(taken).sort()).toEqual(['clue-a', 'vault-fearless-a', 'vault-fearless-b', 'vault-red-a', 'vault-red-b', 'vault-red-undated']);
    expect(taken['vault-fearless-b']).toBe('the waiting piece carousel-b');
    expect(taken['vault-red-a']).toBe(`a post of ${ago(59).slice(0, 10)}`);
    expect(takenAmong(['vault-x', 'vault-fearless-a'], taken)).toEqual({ id: 'vault-fearless-a', where: 'the waiting piece carousel-a' });
    expect(takenAmong(['vault-x'], taken)).toBeNull();
    expect(takenAmong(['toString', 'constructor'], taken)).toBeNull();
  });
  it('is the peer review\'s own rule and window: what it calls a repeat is taken, and nothing else', () => {
    const pool = { posted, queued, now: NOW };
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
  const DRAFT = { sources: ['vault-red-c'] };
  const ghApi = (at: string) => {
    if (at.startsWith('repos/o/r/pulls?state=open')) return [{ number: 7, head: { ref: 'tree/draft/carousel-x-2026-12-22', sha: 'abc' } }, { number: 8, head: { ref: 'feature/not-a-draft', sha: 'def' } }];
    if (at.startsWith('repos/o/r/pulls/7/files')) return [{ filename: 'social/queue/c.json', status: 'added' }, { filename: 'apps/web/public/social/c.jpg', status: 'added' }];
    if (at === 'repos/o/r/contents/social/queue/c.json?ref=abc') return { content: Buffer.from(JSON.stringify(DRAFT)).toString('base64') };
    throw new Error(`unexpected read ${at}`);
  };
  it('reads the checkout and every open draft through the peer review\'s own readers', () => {
    expect(readTaken({ root: root(), repo: 'o/r', ghApi, now: NOW })).toEqual({ 'vault-red-a': `a post of ${ago(2).slice(0, 10)}`, 'vault-red-b': 'the waiting piece b', 'vault-red-c': 'the waiting piece c' });
    expect(() => readTaken({ root: path.join(tmpdir(), 'no-such-checkout'), repo: 'o/r', ghApi, now: NOW })).toThrow(/social\/posted is empty or unreadable/);
    expect(() => readTaken({ root: root(), repo: '', ghApi, now: NOW })).toThrow(/no repository/);
    expect(() => readTaken({ root: root(), repo: 'o/r', ghApi: () => ({}), now: NOW })).toThrow(/unexpected response/);
  });
  it('has no pool of its own: what the review\'s pool builder leaves out, the planner stops avoiding', () => {
    // The pool is peerContext's, called with every open draft as "another" one and with the time of the run.
    const dir = root();
    const others = [{ name: 'c', item: DRAFT }];
    expect(readTaken({ root: dir, repo: 'o/r', ghApi, now: NOW })).toEqual(takenSources({ ...peerContext({ root: dir, others, now: NOW } as never), now: NOW }));
    const seen: Loose[] = [];
    // A pool builder that leaves a draft out because it can no longer post (the review's rule, lib/live-drafts.mjs):
    const pool = (given: Loose) => { seen.push(given); const real = peerContext(given); return { ...real, queued: real.queued.filter((e: Loose) => e.name !== 'c') }; };
    expect(Object.keys(readTaken({ root: dir, repo: 'o/r', ghApi, now: NOW, pool }))).toEqual(['vault-red-a', 'vault-red-b']);
    expect(seen[0]).toMatchObject({ root: dir, others, now: NOW });
    const drafts = vi.fn(() => others);
    readTaken({ root: dir, repo: 'o/r', now: NOW, drafts });
    expect(drafts).toHaveBeenCalledWith({ repo: 'o/r', pr: 0 });
  });
  it('never stops the planner: without the list it warns and goes on', () => {
    const warn = vi.fn();
    expect(takenOrNone(() => { throw new Error('gh is down'); }, warn)).toEqual({});
    expect(warn.mock.calls[0][0]).toMatch(/^::warning::reel planner: .*gh is down/);
    expect(takenOrNone(() => ({ a: 'x' }), warn)).toEqual({ a: 'x' });
  });
  it('is added to the memory file in a step of its own, after the install and before the plan is asked', () => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'memory-')), 'memory.json');
    writeFileSync(file, JSON.stringify({ entries: [{ id: 'a' }], madeToday: [] }));
    expect(addTaken(file, { read: () => ({ 'vault-red-a': 'a post of 2026-12-20' }) })).toEqual({ count: 1 });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ entries: [{ id: 'a' }], madeToday: [], taken: { 'vault-red-a': 'a post of 2026-12-20' } });
    expect(takenFrom(file)).toEqual({ 'vault-red-a': 'a post of 2026-12-20' });
    // GitHub down: the memory stays whole and the list is empty.
    expect(addTaken(file, { read: () => { throw new Error('gh is down'); }, warn: () => {} })).toEqual({ count: 0 });
    expect(JSON.parse(readFileSync(file, 'utf8')).entries).toEqual([{ id: 'a' }]);
    const yml = readFileSync(path.join(__dirname, '..', '..', '..', '.github', 'workflows', 'social-reel-planner.yml'), 'utf8');
    const [install, step, look] = ['- name: Install what the plan needs', '- name: What other pieces already show', '- name: Is something due?'].map((name) => yml.indexOf(name));
    expect(install).toBeGreaterThan(0);
    expect(step).toBeGreaterThan(install);
    expect(look).toBeGreaterThan(step);
    const text = yml.slice(step, look);
    expect(text).toContain('node scripts/social/planner/taken.mjs --memory "$RUNNER_TEMP/memory.json"');
    expect(text).toContain('GH_TOKEN: ${{ github.token }}');
    expect(text).toContain("if: steps.due.outputs.due == 'true'");
  });
  it('the film job reads it from the memory file, and an old file without it is no fault', () => {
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
    const taken = takenSources({ queued: others.map((item, i) => ({ name: `other-${i}`, item })), now: NOW });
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
