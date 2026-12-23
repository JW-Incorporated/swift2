// What the planner remembers, from where, and what that keeps it from doing twice.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { MADE_A_DAY, dayFrom, limits, nothingDue, replacedToday, weekOf } from './due.mjs';
import { makeWorld } from './fixture';
import { WEEK_TOTAL, readMix } from './mix.mjs';
import { ARTIFACT, entryFromItem, memory, recall, reelIdOf } from './memory.mjs';
import { filledIn, makePlan } from './plan.mjs';
import { queueItem } from './record.mjs';
import { loadMaterial } from './material.mjs';
import { DAY_SCRIPTS } from './written/on-this-day.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const FROM = '2026-12-14';
const VIDEO = { sha256: 'a'.repeat(64), bytes: 1, durationSec: 13, width: 1080, height: 1920 } as Loose;
const NONE = { queue: [], posted: [], failed: [] };
const firstPieces = async () => (await makePlan({ from: FROM, today: FROM, days: 7, world: makeWorld() })).slots.flatMap((s: Loose) => s.piece ?? []);

describe('names', () => {
  it('keep their year, however long the headline: no dated piece has the same name next year', async () => {
    const { vault } = await loadMaterial();
    const slugs = Object.keys(DAY_SCRIPTS).map((id) => vault.find((s: Loose) => s.id === id)!.slug);
    expect(slugs.length).toBeGreaterThan(10);
    const ids = slugs.flatMap((slug) => ['2026', '2027'].map((year) => reelIdOf(`on-this-day-${slug}-${year}`)));
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) { expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*-202[67]$/); expect(id.length).toBeLessThanOrEqual(80); }
    expect(reelIdOf(`site-${'long-'.repeat(30)}2026-12-14`)).toMatch(/-long-2026-12-14$/);
  });
});

describe('an earlier reel', () => {
  it('comes back from its queue item as it was planned', async () => {
    for (const piece of await firstPieces()) {
      const back = filledIn(entryFromItem(JSON.parse(JSON.stringify(queueItem(piece, VIDEO)))), makeWorld());
      for (const field of ['id', 'date', 'kind', 'structure', 'order', 'opening', 'mood', 'track', 'feeling', 'ask', 'sign', 'question', 'eras', 'caption', 'stories', 'photos']) expect(back[field], `${back.id} ${field}`).toEqual(piece.entry[field]);
    }
  });

  it('is found in the repo, in a draft PR of any state and in the last runs', async () => {
    const [a, b, c] = (await firstPieces()).map((piece: Loose) => queueItem(piece, VIDEO));
    const got = recall({
      items: { ...NONE, posted: [{ file: 'x', data: { ...a, platform: 'instagram' } }, { file: 'y', data: { ...a, platform: 'facebook' } }] },
      branches: [{ number: 1, ref: `tree/draft/reel-${a.reelId}`, state: 'MERGED', date: FROM }, { number: 2, ref: `tree/draft/reel-${b.reelId}`, state: 'CLOSED', date: FROM }, { number: 3, ref: 'tree/draft/story-2026-12-14', state: 'OPEN', date: FROM }],
      made: [{ name: `${ARTIFACT}${c.reelId}`, date: FROM }], today: FROM, readDraft: () => b,
    } as Loose);
    expect(got.map((e: Loose) => [e.id, e.counts]).sort()).toEqual([[a.reelId, true], [b.reelId, false], [c.reelId, true]].sort());
    expect(got.find((e: Loose) => e.id === b.reelId)).toMatchObject({ mood: b.madeWith.mood });
  });

  it('counts a series reel that waits for its draft, unless a draft of it speaks for it', () => {
    const series = { mediaKind: 'reel', reelId: 'blank-spaces-rel-harris-2026-12-17', scheduledAt: '2026-12-17T20:00:00Z', sources: [], body: 'x' };
    const rejected = { ...series, reelId: 'blank-spaces-rel-alwyn-2026-12-18', scheduledAt: '2026-12-18T20:00:00Z' };
    const got = recall({ items: NONE, branches: [{ number: 5, ref: `tree/draft/reel-${rejected.reelId}`, state: 'CLOSED', date: FROM }], made: [], today: FROM, readDraft: () => rejected, scheduled: [{ data: series }, { data: rejected }] } as Loose);
    expect(got.map((e: Loose) => [e.id, e.date, e.counts])).toEqual([[series.reelId, '2026-12-17', true], [rejected.reelId, '2026-12-18', false]]);
    // The reel planner leaves that day to the series.
    expect(nothingDue({ entries: got, madeToday: [] }, { today: '2026-12-16', perWeek: 4, perDay: 1 })).toBeNull();
    expect(nothingDue({ entries: [...got, { id: 'p', date: '2026-12-16', counts: true }], madeToday: [] }, { today: '2026-12-16', perWeek: 4, perDay: 1 })).toMatch(/taken/);
  });

  it('skips a malformed waiting series reel with a warning, and goes on', () => {
    const good = { mediaKind: 'reel', reelId: 'blank-spaces-rel-harris-2026-12-17', scheduledAt: '2026-12-17T20:00:00Z', sources: [], body: 'x' };
    const bad = { ...good, reelId: 'blank-spaces-rel-alwyn-2026-12-18', sources: 'not a list' };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const got = recall({ items: NONE, branches: [], made: [], today: FROM, readDraft: () => null, scheduled: [{ file: 'bad.json', data: bad }, { file: 'good.json', data: good }] } as Loose);
    expect(got.map((e: Loose) => e.id)).toEqual([good.reelId]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('bad.json'));
    warn.mockRestore();
  });

  it('stops the run when a draft cannot be read', () => {
    expect(() => recall({ items: NONE, branches: [{ number: 1, ref: 'tree/draft/reel-x', state: 'OPEN', date: FROM }], made: [], today: FROM, readDraft: () => { throw new Error('HTTP 502'); } } as Loose)).toThrow(/502/);
    expect(() => recall({ items: { ...NONE, queue: [{ data: { mediaKind: 'reel', scheduledAt: 'soon' } }] }, branches: [], made: [], today: FROM } as Loose)).toThrow(/cannot be read/);
  });

  it('never returns once it was turned down, and leaves its place in the week to another', async () => {
    const full = await firstPieces();
    const earlier = full.map(({ entry }: Loose) => ({ ...entry, counts: false }));
    const again = (await makePlan({ from: FROM, today: FROM, days: 7, earlier, world: makeWorld() })).slots.flatMap((s: Loose) => s.piece ?? []);
    expect(again.length).toBeGreaterThan(0);
    const keys = new Set(full.map((p: Loose) => p.candidate.key));
    expect(again.filter((p: Loose) => keys.has(p.candidate.key))).toEqual([]);
  });

  it('is known by its name alone, with its era and its stories', () => {
    const { material } = makeWorld();
    const clue = filledIn({ id: 'clue-seven-palm-trees-2026', date: FROM, kind: 'clue', counts: true, stories: [] }, { material });
    expect(clue.eras).toEqual(['lover']);
    expect(clue.stories).toHaveLength(1);
    expect(filledIn({ id: 'site-versus-speak-now-red-2026-12-14', date: FROM, kind: 'site-cut', counts: true, stories: [] }, { material })).toMatchObject({ structure: 'versus', eras: expect.arrayContaining(['speak-now', 'red']) });
    const past = memory([clue], '2026-12-20');
    expect(past.clueRested('lover')).toBe(false);
    expect(past.storyRested({ id: clue.stories[0] }, 27)).toBe(false);
  });
});

describe('a day at a time', () => {
  it('makes the same week as a plan of it: never more than four, none twice, when cron and clock both run', async () => {
    const earlier: Loose[] = [];
    let made = 0;
    for (let day = 0; day < 28; day++) {
      const today = new Date(Date.parse(FROM) + day * 86_400_000).toISOString().slice(0, 10);
      const madeToday: string[] = [];
      for (let start = 0; start < 2; start++) {
        if (nothingDue({ entries: earlier, madeToday }, { today, perWeek: WEEK_TOTAL, perDay: 1 })) continue;
        const { slots } = await makePlan({ from: today, today, earlier, world: makeWorld() });
        const slot = slots.find((s: Loose) => s.piece && Date.parse(s.date) <= Date.parse(today) + 86_400_000) as Loose;
        if (!slot) continue;
        earlier.push(slot.piece.entry);
        madeToday.push(slot.piece.entry.id);
        made += 1;
      }
      expect(madeToday.length).toBeLessThanOrEqual(1);
    }
    expect(new Set(earlier.map((e) => e.id)).size).toBe(earlier.length);
    const weeks = [...new Set(earlier.map((e) => weekOf(e.date)))].map((week) => earlier.filter((e) => weekOf(e.date) === week).length);
    expect(Math.max(...weeks)).toBeLessThanOrEqual(WEEK_TOTAL);
    // The fixture has no news, so the round-up's place stays empty.
    expect(made).toBeGreaterThanOrEqual(10);
  }, 30_000);

  it('asks before it installs: a made piece, a taken day and a full week end the run', () => {
    const entry = (date: string, counts = true) => ({ id: `site-x-${date}`, date, counts });
    const at = (entries: Loose[], madeToday: string[] = []) => nothingDue({ entries, madeToday }, { today: '2026-12-16', perWeek: 4, perDay: 1 });
    expect(at([])).toBeNull();
    expect(at([], ['x'])).toMatch(/made today/);
    expect(at([entry('2026-12-16'), entry('2026-12-17')])).toMatch(/taken/);
    expect(at(['14', '15', '18', '20'].map((d) => entry(`2026-12-${d}`)))).toMatch(/its 4/);
    expect(at(['14', '15', '18', '20'].map((d) => entry(`2026-12-${d}`, d !== '18')))).toBeNull();
    expect(MADE_A_DAY).toBe(2);
  });

  // docs/decisions.md 2026-12-23: a piece of today that the same-day rescue closed makes room for ONE more today.
  it('gives the day one more piece only when the rescue closed today\'s, never for a draft a person closed', () => {
    const today = '2026-12-16';
    const gone = { id: 'x', date: today, counts: false };
    const at = (entries: Loose[], madeToday: string[], replaced?: string[]) => nothingDue({ entries, madeToday, replaced }, { today, perWeek: 4, perDay: 1 });
    expect(at([gone], ['x'])).toMatch(/one was made today: x/);
    expect(at([gone], ['x'], ['x'])).toBeNull();
    expect(at([gone, { id: 'y', date: today, counts: true }], ['x', 'y'], ['x'])).toMatch(/one was made today: y/);
    expect(at([gone, { id: 'y', date: today, counts: false }], ['x', 'y'], ['x', 'y'])).toMatch(/2 were made today, and a day gets one replacement at most/);
    // The closed piece's day is free again, and a day that is otherwise taken still stops it.
    expect(at([gone, { id: 'p', date: today, counts: true }, { id: 'q', date: '2026-12-17', counts: true }], ['x'], ['x'])).toMatch(/taken/);

    const marker = (day: string) => `replaced: held reel closed for another piece (rescue ${day})\n- x: duplicate`;
    const pr = (body: string, login = 'sffan15-sys', headRefName = 'tree/draft/reel-x') => ({ number: 9, headRefName, comments: [{ author: { login }, body }] });
    const calls: string[][] = [];
    const ask = (closed: unknown[], memory = { entries: [gone], madeToday: ['x'] }) => replacedToday(memory, { today, repo: 'o/r', gh: (args: string[]) => (calls.push(args), JSON.stringify(closed)) });
    expect(ask([pr(marker(today))])).toEqual(['x']);
    expect(calls[0]).toEqual(['pr', 'list', '--repo', 'o/r', '--state', 'closed', '--label', 'social-draft', '--search', 'is:unmerged closed:>=2026-12-16', '--limit', '30', '--json', 'number,headRefName,comments']);
    expect(ask([pr(marker(today), 'sffan15-sys', 'tree/draft/reel-x-retry')])).toEqual(['x']);
    // Yesterday's marker, a stranger's comment, the clean-up's `retired:` line and another piece's draft open nothing.
    expect(ask([pr(marker('2026-12-15'))])).toEqual([]);
    expect(ask([pr(marker(today), 'mallory')])).toEqual([]);
    expect(ask([pr('retired: no approval within 48 hours')])).toEqual([]);
    expect(ask([pr(marker(today), 'sffan15-sys', 'tree/draft/reel-other')])).toEqual([]);
    // Nothing of today is gone: GitHub is not asked at all.
    calls.length = 0;
    expect(ask([pr(marker(today))], { entries: [{ id: 'x', date: today, counts: true }], madeToday: ['x'] })).toEqual([]);
    expect(calls).toEqual([]);
    expect(() => replacedToday({ entries: [gone], madeToday: ['x'] }, { today, repo: 'o/r', gh: () => 'not json' })).toThrow();
  });

  it('takes only a real day for today', () => {
    expect(dayFrom('2026-12-14')).toBe('2026-12-14');
    expect(dayFrom('', new Date('2026-12-14T23:00:00Z'))).toBe('2026-12-14');
    for (const bad of ['tomorrow', '2026-12-6', '2026-02-31', '2026-13-01', '14.12.2026']) expect(() => dayFrom(bad), bad).toThrow(/wants a day/);
  });

  it('takes four a week when nobody set a number, and any number somebody set', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'limits-'));
    const file = (reels: object | undefined) => { const at = path.join(dir, 'p.json'); writeFileSync(at, JSON.stringify({ reels })); return at; };
    expect([limits(file(undefined)), limits(file({ maxPerPlatformPerWeek: 7, maxPerPlatformPerDay: 1 })), limits(file({ maxPerPlatformPerWeek: 6, maxPerPlatformPerDay: 5 }))]).toEqual([{ perWeek: 4, perDay: 1 }, { perWeek: 7, perDay: 1 }, { perWeek: 6, perDay: 2 }]);
    // The file as it is: the number the poster holds to as well.
    expect(limits().perWeek).toBe(JSON.parse(readFileSync(path.join(__dirname, '..', '..', '..', 'social', 'strategy-params.json'), 'utf8')).reels.maxPerPlatformPerWeek);
    const { week } = await readMix({ total: 2, load: async () => { throw new Error('none'); } } as Loose);
    const { slots } = await makePlan({ from: FROM, today: FROM, days: 7, week, world: makeWorld() });
    expect(slots.length).toBe(2);
  });
});
