import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { reelFindings } from '../studio/check-reel.mjs';
import { filmFaults } from './check.mjs';
import { makeWorld, story } from './fixture';
import { memory } from './memory.mjs';
import { LoadError } from '../studio/loads.mjs';
import { MAX_ATTEMPTS, checkOutage, makeDue, makePiece } from './make.mjs';
import { makePlan, weekOf } from './plan.mjs';
import { STARTING_WEEK, WEEK_TOTAL, readMix } from './mix.mjs';
import { queueItem } from './record.mjs';
import { drawnFindings } from './scenes.mjs';
import { sealOf } from './written.mjs';
import { NO_BROWSER } from '../studio/render-reel.mjs';
import { DAY_SCRIPTS } from './written/on-this-day.mjs';

// The plan's records are plain JSON to these tests.
type Loose = ReturnType<typeof JSON.parse>;
type Slot = { date: string; kind: string; waiting?: boolean; piece?: Loose };
const FROM = '2026-12-14';
const plan = async (extra = {}) => (await makePlan({ from: FROM, today: FROM, days: 14, earlier: [], world: makeWorld(), ...extra })) as { slots: Slot[] };
const ids = (slots: Slot[]) => slots.map((s) => `${s.date} ${s.piece?.reel.id ?? 'waiting'} ${s.piece?.reel.track ?? ''}`);

describe('the plan', () => {
  it('is the same for the same input, and every piece passes the studio', async () => {
    const [a, b] = [await plan(), await plan()];
    expect(ids(a.slots)).toEqual(ids(b.slots));
    expect(a.slots.filter((s) => s.piece).length).toBeGreaterThanOrEqual(6);
    const { archive } = makeWorld();
    for (const { piece } of a.slots) if (piece) expect(reelFindings(piece.reel, archive)).toEqual([]);
  });

  it('never repeats a story, a subject, a tune or the last openings and moods', async () => {
    const pieces = (await plan()).slots.flatMap((s) => s.piece ?? []);
    const entries = pieces.map((p: Loose) => p.entry);
    const main = entries.filter((e: Loose) => e.kind !== 'clue').flatMap((e: Loose) => e.stories);
    expect(new Set(main).size).toBe(main.length);
    expect(new Set(entries.map((e: Loose) => e.id)).size).toBe(entries.length);
    // An approved piece of the bank comes back, never right away; a tune of the studio does not.
    const tunes = pieces.map((p: Loose) => p.reel.track).filter((track: string) => !track.startsWith('bank.'));
    expect(new Set(tunes).size).toBe(tunes.length);
    entries.slice(1).forEach((e: Loose, i: number) => { expect(e.opening).not.toBe(entries[i].opening); expect(e.mood).not.toBe(entries[i].mood); });
  });

  it('keeps to the limits of a day and a week', async () => {
    const { slots } = await plan();
    expect(new Set(slots.map((s) => s.date)).size).toBe(slots.length);
    const full = (await plan()).slots;
    for (const week of new Set(full.map((s) => weekOf(s.date)))) expect(full.filter((s) => weekOf(s.date) === week).length).toBeLessThanOrEqual(WEEK_TOTAL);
  });

  it('leaves a coming week\'s round-up open, and makes none from too little news', async () => {
    const { slots } = await plan();
    expect(slots.filter((s) => s.kind === 'week')).toEqual([expect.objectContaining({ date: '2026-12-20', waiting: true }), expect.objectContaining({ date: '2026-12-27', waiting: true })]);
    const sunday = await plan({ from: '2026-12-20', today: '2026-12-20', days: 1 });
    expect(sunday.slots.some((s) => s.kind === 'week')).toBe(false);
    // Its place is not lost: another format gets the day.
    expect(sunday.slots.map((s) => [s.date, Boolean(s.piece)])).toEqual([['2026-12-20', true]]);
  });

  it('makes nothing for a day that has its piece', async () => {
    const first = await plan({ days: 2 });
    const earlier = first.slots.flatMap((s) => s.piece?.entry ?? []);
    expect(earlier.length).toBeGreaterThan(0);
    const again = await plan({ days: 2, earlier });
    expect(again.slots.filter((s) => earlier.some((e: Loose) => e.date === s.date))).toEqual([]);
  });
});

describe('the rest times', () => {
  it('looks both ways, because days are not filled in order', () => {
    const entry = { id: 'a', date: '2026-12-20', kind: 'clue', key: 'k', opening: 'door', mood: 'lantern', track: 'lantern.0.0.5.16', stories: ['s'], photos: [] };
    const past = memory([entry], '2026-12-18');
    expect(past.storyRested({ id: 's' })).toBe(false);
    expect(past.moodRested('lantern')).toBe(false);
    expect(past.tuneRested('lantern', 0, 0)).toBe(false);
    expect(memory([entry], '2027-06-18').storyRested({ id: 's' })).toBe(true);
  });
});

describe('making', () => {
  const slot = (key: string) => ({ date: FROM, kind: 'clue', piece: { candidate: { key } } });
  const world = (keys: string[]) => async (exclude: Set<string>) => ({ slots: keys.filter((k) => !exclude.has(k)).slice(0, 1).map(slot) });

  it('drops a weak piece, tries the next, and gives up after three', async () => {
    const tried: string[] = [];
    const run = (bad: number) => makeDue({ plan: world(['a', 'b', 'c', 'd', 'e']), isDue: () => true, most: 1, deadline: Infinity, log: () => {}, keep: async () => {},
      make: async (piece: Loose) => { tried.push(piece.candidate.key); if (tried.length <= bad) throw new Error('weak'); return { reelId: piece.candidate.key }; } });
    expect((await run(2)).made).toEqual([{ reelId: 'c' }]);
    tried.length = 0;
    const none = await run(9);
    expect(none.made).toEqual([]);
    expect(tried).toHaveLength(MAX_ATTEMPTS);
  });

  it('does not give a day up for stories the site does not show', async () => {
    const keys = Array.from({ length: 6 }, (_, i) => `k${i}`);
    const { made, dropped } = await makeDue({ plan: world(keys), isDue: () => true, most: 1, deadline: Infinity, log: () => {}, keep: async () => {},
      make: async (piece: Loose) => { if (piece.candidate.key !== 'k5') throw new Error(`vault-red-x has no card on its era's page: show it with "story-page"`); return { reelId: 'k5' }; } });
    expect(made).toEqual([{ reelId: 'k5' }]);
    expect(dropped).toHaveLength(5);
    expect(dropped[0].why).toMatch(/vault-red-x/);
  });

  it('spends a whole try on a font, a frame or a time limit, and a third on a photo', async () => {
    const tries = async (why: string) => {
      const { dropped } = await makeDue({ plan: world(Array.from({ length: 12 }, (_, i) => `k${i}`)), isDue: () => true, most: 1, deadline: Infinity, log: () => {}, keep: async () => {}, make: async () => { throw new Error(why); } });
      return dropped.length;
    };
    for (const why of ['scene "a": font "Display" 900 normal did not load: A network error occurred.', 'frame did not load: drawn-1/f-00007.png (x)', 'scene "a": did not load in 50 s: photo https://a/1.jpg']) expect(await tries(why), why).toBe(MAX_ATTEMPTS);
    expect(await tries('scene "a": photo did not load in vault-red-x: https://a/1.jpg (it answered 404)')).toBeGreaterThan(MAX_ATTEMPTS);
  });

  it('ends red when loads took every candidate of a place, and green when a piece was weak or one was made', async () => {
    const run = async (errors: Error[], good = false) => makeDue({ plan: world(errors.map((_, i) => `k${i}`).concat(good ? ['good'] : [])), isDue: () => true, most: 1, deadline: Infinity, log: () => {}, keep: async () => {},
      make: async (piece: Loose) => { const err = errors[Number(piece.candidate.key.slice(1))]; if (err) throw err; return { reelId: piece.candidate.key }; } });
    const lost = () => new Error('scene "a": page.goto: gone', { cause: new LoadError('font Inter') });
    const photo = () => new Error('scene "a": photo did not load: https://a/1.jpg (it answered 404)');
    const outage = await run([lost(), photo()]);
    expect(() => checkOutage(outage)).toThrow(/every candidate for .* did not load/);
    for (const fine of [await run([lost(), new Error('it is silent')]), await run([lost()], true), await run([])]) expect(() => checkOutage(fine)).not.toThrow();
  });

  it('stops at once when no browser starts, and blames no story for it', async () => {
    let tried = 0;
    const run = makeDue({ plan: world(['a', 'b']), isDue: () => true, most: 1, deadline: Infinity, log: () => {}, keep: async () => {},
      make: async () => { tried += 1; throw new Error(`${NO_BROWSER}, tried twice.`); } });
    await expect(run).rejects.toThrow(/browser did not start/);
    expect(tried).toBe(1);
  });

  it('keeps the file of a good piece and takes a refused one away', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'reel-made-'));
    const file = path.join(dir, 'x.mp4');
    const { slots } = await plan({ days: 2 });
    const run = (findings: string[]) => {
      writeFileSync(file, 'video');
      return makePiece(slots.find((s) => s.piece)!.piece, { outDir: dir, workDir: dir, render: async () => ({ files: { '.mp4': file } }) as Loose, check: async () => ({ findings, video: { width: 1080 } }) as Loose });
    };
    expect((await run([])).video).toMatchObject({ width: 1080, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(existsSync(file)).toBe(true);
    await expect(run(['it is silent'])).rejects.toThrow(/silent/);
    expect(existsSync(file)).toBe(false);
  });

  it('stops at its deadline', async () => {
    const { made } = await makeDue({ plan: world(['a']), isDue: () => true, most: 1, deadline: 5, now: () => 6, make: async () => ({}), keep: async () => {}, log: () => {} });
    expect(made).toEqual([]);
  });

  it('refuses a film that never showed its story, or showed an error page', () => {
    const reel = { scenes: { card: { scene: 'story-card', item: 'vault-red-x' } } };
    const seen = (items: string[], text = '') => ({ card: { audit: [{ items, text }] } });
    expect(filmFaults(reel, seen(['vault-red-x']))).toEqual([]);
    expect(filmFaults(reel, seen(['vault-red-y'])).join()).toMatch(/never showed/);
    expect(filmFaults(reel, seen(['vault-red-x'], 'Application error: a client-side')).join()).toMatch(/error page/);
    expect(filmFaults(reel, {}).join()).toMatch(/no record/);
  });

  it('refuses a drawn picture with a field of another kind', () => {
    expect(drawnFindings({ scene: 'drawn', kind: 'door', bg: '#000000' })).toEqual([]);
    expect(drawnFindings({ scene: 'drawn', kind: 'door', photo: 'https://example.org/a.jpg' }).join()).toMatch(/unknown field/);
  });
});

it('writes a queue item the posting side can take, with a dated piece ending that night', async () => {
  const world = makeWorld();
  world.material.vault.push(story('vault-debut-our-song', 'Our Song becomes her first No. 1', '2007-12-22', { interest: 90 }));
  const own = world.material.vault.at(-1)!;
  world.archive.stories.set(own.id, { ...world.archive.stories.values().next().value!, id: own.id, eraId: 'debut', title: own.title, body: own.title, date: '2007-12-22' });
  const script = { seal: '', ask: 'the school song, all grown up', told: 'it was Our Song that gave her a first No. 1.', lines: [['her *first* No. 1', 'title', 'her first No. 1', 'close'], ['years', 'close'], ['it was *Our Song*', 'title', 'Our Song', 'page']] };
  (DAY_SCRIPTS as Loose)[own.id] = { ...script, seal: sealOf(script, own) };
  const { slots } = (await makePlan({ from: '2026-12-22', today: '2026-12-22', days: 1, earlier: [], world })) as { slots: Slot[] };
  const item: Loose = queueItem(slots.find((s) => s.kind === 'on-this-day')!.piece, { sha256: 'a'.repeat(64), bytes: 1, durationSec: 13, width: 1080, height: 1920 } as Loose);
  expect(item).toMatchObject({ mediaKind: 'reel', format: 'on-this-day', timing: 'dated', scheduledAt: '2026-12-22T15:00:00Z', expiresAt: '2026-12-23T04:00:00Z', sources: [own.id], targets: ['instagram', 'facebook', 'tiktok'], media: [`/social/library/reels/${item.reelId}.jpg`] });
  // YouTube only with its switch on at planning time (lib/youtube-rollout.mjs), before TikTok so that opening the draft keeps the order.
  const piece = slots.find((s) => s.kind === 'on-this-day')!.piece;
  expect((queueItem(piece, item.video, { YOUTUBE_ENABLED: 'true' }) as Loose).targets).toEqual(['instagram', 'facebook', 'youtube', 'tiktok']);
  expect((queueItem(piece, item.video, { YOUTUBE_ENABLED: 'yes' }) as Loose).targets).toEqual(['instagram', 'facebook', 'tiktok']);
  expect(item.reelId).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  expect(item.onScreenText.slice(0, 2)).toEqual(['her first No. 1', '19 years ago today']);
  for (const field of ['approval', 'platform', 'critique']) expect(item).not.toHaveProperty(field);
});

describe('the weekly mix', () => {
  const load = (mix: unknown) => readMix({ load: async () => ({ loadMix: () => mix }) } as Loose);
  const shares = { 'site-cut': 0.2, 'on-this-day': 0.5, 'clue-file': 0.15, 'this-week': 0.08, 'then-now': 0.07 };

  it('divides the week by the measured shares, and takes a dropped format out', async () => {
    const { week } = await load({ shares, dropped: [], reasons: [] });
    expect(week).toMatchObject({ week: 1, 'site-cut': 1, 'on-this-day': 3, clue: 1, total: WEEK_TOTAL });
    expect((await load({ shares, dropped: ['clue-file', 'this-week'], reasons: [] })).week).toMatchObject({ week: 0, clue: 0 });
  });

  it.each([null, {}, { shares: {} }, { shares: { ...shares, 'site-cut': '5' } }, { shares, dropped: 'all' }, { shares, dropped: ['site-cut', 'on-this-day', 'clue-file'] }])('starts from the plan\'s own volumes when the mix is %j', async (mix) => {
    expect((await load(mix)).week).toEqual(STARTING_WEEK);
  });

  it('goes on when the module is missing or throws', async () => {
    for (const bad of [async () => { throw new Error('gone'); }, async () => ({})]) expect((await readMix({ load: bad } as Loose)).week).toEqual(STARTING_WEEK);
  });

  it('is what the plan keeps to, with one spare place for site cuts', async () => {
    const week = { week: 1, 'on-this-day': 0, clue: 0, 'site-cut': 2, spare: 1, total: 9 };
    const { slots } = await plan({ week, days: 7 });
    expect(slots.filter((s) => s.kind === 'site-cut')).toHaveLength(3);
    expect(slots.filter((s) => s.kind === 'clue' || s.kind === 'on-this-day')).toEqual([]);
  });
});
