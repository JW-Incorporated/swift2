// A run through the Clue Web names what it shows as its sources: the clues it opens, the dots it taps, the trail it
// ends on. On 2026-12-21 its sources were two stories that are never on screen, so the caption was written about a
// chart story, the judge found no source for anything in the frames, and the draft was held back (#7975). Before
// that the same piece failed the caption step three days running (12-18 to 12-20).
import { describe, expect, it, vi } from 'vitest';
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { clueSourceText, isWebId, webSourceIds } from '../lib/clue-source.mjs';
import { readSources } from '../lib/reel-judge.mjs';
import { loadArchive } from '../studio/archive.mjs';
import { FORMATS, composePiece } from './compose.mjs';
import { makeWorld } from './fixture';
import { loadMaterial } from './material.mjs';
import { entryFromItem } from './memory.mjs';
import { bankMoods } from './music.mjs';
import { pieceFor } from './plan.mjs';
import { daysApart } from './words-gate.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';
import { queueItem } from './record.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const DAY = '2026-12-22';
const VIDEO = { sha256: 'a'.repeat(64), bytes: 1, durationSec: 15, width: 1080, height: 1920 };
const DOTS = [{ id: 'egg-a', label: 'A door', year: 2019, detail: 'The door is orange in the video.', confirmed: true }, { id: 'egg-b', label: 'A guess', year: 2020, detail: 'Fans think so.', confirmed: false }];
const CLUES = [{ id: 'clue-a', title: 'The door', confirmed: true, plant: { dateLabel: '2019', what: 'a door' }, payoff: { dateLabel: '2025', what: 'an album' } }];
const book = { clues: CLUES, dots: DOTS, motifs: [{ id: 'doors', label: 'Doors' }], members: { doors: ['egg-a'] } };

// The judge reads this text and nothing else about a clue. #8055 (2026-12-23): the film said "one day later", the
// text gave "April 2021" twice, and the judge held it on specific 1 as a claim no source supports.
describe('the text of a clue', () => {
  const daysIn = (text: string) => { const [a, b] = text.match(/\d{4}-\d{2}-\d{2}/g) ?? []; return a && b ? daysApart(a, b) : null; };
  it('gives the stored day next to the label, so that whoever checks a film can count the days it names', () => {
    expect(clueSourceText('clue-fearless-vault-scramble')).toMatch(/^Title: [^\n]+\nClue \(April 2021; the day: 2021-04-02\): [^\n]+\nWhat it turned out to be \(April 2021; the day: 2021-04-03\): /);
    expect(daysIn(clueSourceText('clue-fearless-vault-scramble'))).toBe(1);
    const counted = Object.entries(CLUE_SCRIPTS as Record<string, { lines: string[][] }>).filter(([, script]) => script.lines.some(([first]) => first === 'gap')).map(([id]) => id);
    expect(counted.length).toBeGreaterThan(5);
    for (const id of counted) {
      const clue = (CLUE_PAIRS as { id: string; plant: { date: string }; payoff: { date: string } }[]).find((c) => c.id === id)!;
      expect(daysIn(clueSourceText(id)), id).toBe(daysApart(clue.plant.date, clue.payoff.date));
    }
  });
  it('keeps to the label when no day is stored, and still says nothing about a clue nobody confirmed', () => {
    expect(clueSourceText('clue-a', CLUES as never)).toBe('Title: The door\nClue (2019): a door\nWhat it turned out to be (2025): an album');
    const dated = [{ ...CLUES[0], plant: { ...CLUES[0].plant, date: '2019-04-26' }, payoff: { ...CLUES[0].payoff, date: 'soon' } }];
    expect(clueSourceText('clue-a', dated as never)).toBe('Title: The door\nClue (2019; the day: 2019-04-26): a door\nWhat it turned out to be (2025): an album');
    expect(clueSourceText('clue-a', [{ ...dated[0], confirmed: false }] as never)).toBe('');
  });
});

describe('the text of a dot', () => {
  it('is read like a clue, and only when somebody confirmed it', () => {
    expect(clueSourceText('egg-a', CLUES as never, DOTS as never)).toBe('Title: A door\nDot of the Clue Web (2019): The door is orange in the video.');
    expect(clueSourceText('egg-b', CLUES as never, DOTS as never)).toBe('');
    expect(clueSourceText('egg-none', CLUES as never, DOTS as never)).toBe('');
    expect(clueSourceText('egg-loverhouse-mv')).toMatch(/^Title: The Lover house\nDot of the Clue Web \(2019\): /);
    expect(['clue-a', 'egg-a', 'vault-red-a', 'live-1'].map(isWebId)).toEqual([true, true, false, false]);
  });
});

describe('webSourceIds', () => {
  it('names the dots tapped, the clues opened and the dots of the trail, each once, in the order shown', () => {
    expect(webSourceIds({ taps: ['A door'], open: ['clue-a'], trail: 'Doors' }, book as never)).toEqual(['egg-a', 'clue-a']);
    expect(webSourceIds({ taps: ['The Lover house', 'The folklore cabin'], open: ['clue-orange-door-showgirl', 'clue-lover-426-countdown'], trail: 'The Snake' }))
      .toEqual(['egg-loverhouse-mv', 'egg-cabin-folklore', 'clue-orange-door-showgirl', 'clue-lover-426-countdown', 'egg-snake-instagram', 'egg-snake-lwymmd', 'egg-snake-me-mv']);
  });
  it('refuses a film that would show what no source says', () => {
    expect(() => webSourceIds({ taps: ['A guess'], open: ['clue-a'], trail: 'Doors' }, book as never)).toThrow(/no confirmed text for egg-b/);
    expect(() => webSourceIds({ taps: ['Nobody drew this'], open: [], trail: 'Doors' }, book as never)).toThrow(/no confirmed text for egg-unknown-nobody-drew-this/);
    expect(() => webSourceIds({ taps: [], open: ['clue-none'], trail: 'Doors' }, book as never)).toThrow(/no confirmed text for clue-none/);
    expect(() => webSourceIds({ taps: [], open: [], trail: 'Windows' }, book as never)).toThrow(/no trail/);
  });
});

describe('a film through the Clue Web, from the real archive', () => {
  it('carries a source the judge can read for everything it shows, and no story it never shows', async () => {
    const material = await loadMaterial({ live: [] });
    const archive = await loadArchive();
    const webs = (FORMATS['site-cut'].candidates(material, DAY) as Loose[]).filter((c) => c.structures[0] === 'web');
    expect(webs.length).toBeGreaterThan(0);
    let made = 0;
    for (const candidate of webs) {
      // Every web of the list, also one that cannot be made today, names only what has a confirmed text.
      const shown = webSourceIds(candidate.web);
      expect(await readSources(shown, { siteText: async () => { throw new Error('a web source was looked up as a story'); } } as never)).toContain(`STORY ${shown[0]}:`);
      if (candidate.stories.length < candidate.needs) continue;
      let piece: Loose = null;
      for (const order of candidate.orders) for (const mood of bankMoods('site-cut')) {
        const choice = { structure: 'web', order, mood, key: 0, loop: 0, seed: 5, question: 0, feeling: 0, ask: 0, sign: 0 };
        piece ??= await composePiece(candidate, choice, { looksAt: {}, archive } as never).then((p: Loose) => ({ ...p, candidate, choice, opening: 0 })).catch(() => null);
      }
      if (!piece) continue;
      made += 1;
      const item: Loose = queueItem(piece, VIDEO as never, {});
      expect(item.sources).toEqual(shown);
      expect(item.sources.every(isWebId)).toBe(true);
      for (const story of candidate.stories) expect(item.sources).not.toContain(story.id);
      // Everything the film itself names is among them: the clue of each decode scene, the dots tapped.
      const scenes: Loose[] = Object.values(piece.reel.scenes);
      for (const { clue } of scenes.filter((s) => s.scene === 'decode')) expect(item.sources).toContain(clue);
      expect(scenes.some((s) => s.scene === 'constellation' && s.taps.length > 0)).toBe(true);
      // And the planner's memory does not take a clue or a dot for a story of the vault.
      expect(entryFromItem(item).stories).toEqual([]);
    }
    expect(made).toBeGreaterThan(0);
  }, 120_000);
});

describe('a web that names what nobody confirmed', () => {
  it('is left out with a warning, and stops neither the plan nor the other films', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const web = (taps: string[]) => ({ kind: 'site-cut', key: 'site-web-clues-9', date: DAY, structures: ['web'], eras: [], stories: [], pool: [], needs: 2, web: { taps, open: ['clue-orange-door-showgirl'], trail: 'The Snake' } });
    expect(await pieceFor(web(['Nobody drew this']), [], makeWorld() as never)).toEqual({ why: 'its web names something no source confirms' });
    expect(warn.mock.calls[0][0]).toMatch(/^::warning::reel planner: site-web-clues-9 is left out, its web cannot be shown \(no confirmed text for egg-unknown-nobody-drew-this/);
    // A sound web goes on to the planner's own rules.
    expect((await pieceFor(web(['The Lover house']), [], makeWorld() as never)).why).toBe('too few rested stories');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
  it('the planner\'s memory and the sources share one reading of what is a piece of the web', () => {
    const item = { reelId: 'site-web-clues-1-2026-12-22', scheduledAt: '2026-12-22T20:00:00Z', body: 'b', sources: ['egg-loverhouse-mv', 'clue-orange-door-showgirl', 'vault-red-a'] };
    expect(entryFromItem(item as never).stories).toEqual(item.sources.filter((id) => !isWebId(id)));
    expect(entryFromItem(item as never).stories).toEqual(['vault-red-a']);
  });
});
