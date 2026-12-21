// A caption is about what the viewer SEES in this film or on these slides: the film's shots go to the writer, and the
// gate holds the caption's main detail to the words on screen, the headlines shown, the pictures and the story the
// film opens (docs/social/captions.md). No call leaves this suite.
import { describe, expect, it, vi } from 'vitest';
import { loadArchive } from '../links/stories.mjs';
import { makeWorld } from '../planner/fixture';
import { filmBeats } from '../planner/film-beats.mjs';
import { makePlan } from '../planner/plan.mjs';
import { queueItem } from '../planner/record.mjs';
import { asksOnScreen } from '../planner/words-gate.mjs';
import { rewriteAfterJudge } from './after-judge.mjs';
import { briefOf } from './brief.mjs';
import { captionFaults } from './gate.mjs';
import { withCaption, writerMessage } from './write.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const archive = await loadArchive();
const SHORTS = 'vault-x-shorts';
const TOUR = 'vault-x-tour';
const TEXTS: Record<string, string> = {
  [SHORTS]: 'Title: High-waisted shorts become a recurring signature\nDate: 2012-12-01\nSummary: Sparkling oxfords and high-waisted shorts on nearly every stage.\nContext: Both Jingle Balls that December saw the shorts again.',
  [TOUR]: 'Title: The Speak Now World Tour opens in Singapore\nDate: 2011-02-09\nSummary: 8,964 fans at the opener.\nPhoto caption: Performing on the tour in a ball gown on a staircase.\nContext: She played Mean on a banjo in a cream lace dress, one of nine costume changes.',
};
const read = async ([id]: string[]) => `STORY ${id}:\n${TEXTS[id]}`;
/** The film of PR #7785 as it was cut: her photo, the page it opens, the photo and the card of another story, the end. */
const FILM = [
  { at: 0, until: 2, shows: 'a photo, edge to edge', stories: [SHORTS], words: ['bring back the high-waisted shorts'] },
  { at: 2, until: 5, shows: 'the photo of a story, edge to edge', stories: [TOUR], picture: 'Performing on the tour in a ball gown on a staircase.', words: ['zoom in on the details'] },
  { at: 5, until: 6, shows: 'the card of a story: its headline', stories: [TOUR] },
  { at: 6, until: 9, shows: 'the page of a story, opening', stories: [SHORTS], words: ['the details, though'] },
  { at: 9, until: 12, shows: 'the page of an era', words: ['the whole era, in order', 'longlivets.com', 'made by fans'] },
];
const cut = (over: object = {}) => ({
  mediaKind: 'reel', reelId: 'site-era-speak-now-2026-12-16', format: 'site-cut', scheduledAt: '2026-12-16T20:00:00Z', madeWith: { structure: 'era', eras: ['speak-now'] },
  onScreenText: ['bring back the high-waisted shorts', 'zoom in on the details', 'the details, though', 'the whole era, in order', 'longlivets.com', 'made by fans'],
  sources: [TOUR, SHORTS], film: FILM, ...over,
});
const briefFor = (item: object) => briefOf(item as never, { read } as never) as Promise<Loose>;
const lines = (first: [string, string], more = 'shorts in winter, the bravest look') => ({ lines: [{ text: first[0], from: first[1] }, { text: more, from: '' }] });
const faultsOf = async (item: object, caption: Loose) => (await captionFaults(caption, { brief: await briefFor(item), archive, recent: [], posted: [] } as never)).join('\n');

describe('what the viewer sees', () => {
  it('refuses a costume the film never shows, and takes the detail of the shorts it opens on', async () => {
    const mean = lines(['cream lace and a banjo for Mean is my whole personality now', 'She played Mean on a banjo in a cream lace dress']);
    expect(await faultsOf(cut(), mean)).toMatch(/never sees/);
    const shorts = lines(['high-waisted shorts at both jingle balls, in december', 'Both Jingle Balls that December saw the shorts again']);
    expect(await faultsOf(cut(), shorts)).toBe('');
  });

  it('takes a picture on screen, and holds a passage of a story the film only passes by to what is shown', async () => {
    const gown = lines(['a ball gown on a staircase for every single show', 'in a ball gown on a staircase']);
    expect(await faultsOf(cut(), gown)).not.toMatch(/never sees|passes by/);
    const behind = lines(['8,964 fans at the singapore opener', '8,964 fans at the opener']);
    expect(await faultsOf(cut(), behind)).toMatch(/only passes by/);
  });

  it('the planner\'s own words and the era\'s name on screen are no detail', async () => {
    const frame = lines(['zoom in on speak now, the whole era in order', 'She played Mean on a banjo in a cream lace dress']);
    expect(await faultsOf(cut(), frame)).toMatch(/never sees/);
  });

  it('a piece made before its shots were kept is held to its headlines and words, and opens on its first story', async () => {
    const old = cut({ film: undefined, sources: [SHORTS, TOUR] });
    const b = await briefFor(old);
    expect(b.beats).toBeNull();
    expect(b.seen.lead).toEqual([SHORTS]);
    expect(await faultsOf(old, lines(['cream lace and a banjo for Mean is my whole personality now', 'She played Mean on a banjo in a cream lace dress']))).toMatch(/never sees/);
  });

  it('a web of clues draws its stories as dots and clues: every one of them is seen, none is passed by', async () => {
    const web = cut({ reelId: 'site-web-clues-1-2026-12-19', madeWith: { structure: 'web', eras: [] }, onScreenText: ['follow the dots', 'longlivets.com'], sources: [SHORTS, TOUR], film: [
      { at: 0, until: 4, shows: 'the web of clues', words: ['follow the dots'] },
      { at: 4, until: 8, shows: 'a clue and what it meant' },
      { at: 8, until: 11, shows: 'a trail of clues', words: ['longlivets.com'] },
    ] });
    const b = await briefFor(web);
    expect(b.seen.lead).toEqual([SHORTS, TOUR]);
    const tour = lines(['8,964 fans at the singapore opener and not one gap', '8,964 fans at the opener']);
    expect(await faultsOf(web, tour)).not.toMatch(/never sees|passes by/);
  });

  it('tells the writer the film shot by shot, the story it opens first and the others as support', async () => {
    const b = await briefFor(cut());
    expect(b.sources.map((s: Loose) => s.id)).toEqual([SHORTS, TOUR]);
    const user = writerMessage(b);
    expect(user).toMatch(/shot by shot:\n- 0-2 s: a photo, edge to edge \| story "High-waisted shorts become a recurring signature" \| words on screen: "bring back the high-waisted shorts"/);
    expect(user).toContain('the picture: Performing on the tour in a ball gown on a staircase.');
    expect(user).toContain(`<story id="${TOUR}" role="support">`);
    expect(user).toContain(`<story id="${SHORTS}">`);
    expect(user).toMatch(/The film is about: "High-waisted shorts become a recurring signature"/);
  });

  it('a carousel\'s caption is about one of its slides', async () => {
    const story = archive.find((s: Loose) => s.date && !s.hold && s.lead)!;
    const item = { mediaKind: 'carousel', pieceId: 'carousel-x', sources: [story.id], slides: [{ kicker: 'one look', title: 'Moss green cabin sweaters', eraId: 'folklore' }] };
    const b = await briefOf(item as never, { archive } as never) as Loose;
    expect(b.seen.text).toContain('Moss green cabin sweaters');
    const own = { ...b, sources: [{ id: story.id, text: 'Title: x\nSummary: the moss green sweater had 13 wooden buttons', reported: false }] };
    const say = async (caption: Loose) => (await captionFaults(caption, { brief: own, archive, recent: [], posted: [] } as never)).join('\n');
    expect(await say(lines(['13 wooden buttons and every one of them a choice', 'had 13 wooden buttons']))).toMatch(/never sees/);
    expect(await say(lines(['the moss green sweater is the whole season', 'the moss green sweater']))).not.toMatch(/never sees/);
  });
});

it('refuses a line about the post itself, and keeps the music video of a song', async () => {
  for (const meta of ['the word i love most on the Fearless slide is non-consecutive', 'high-waisted shorts in this video are the whole point', 'this reel ends on the shorts and i approve'])
    expect(await faultsOf(cut(), lines([meta, 'Both Jingle Balls that December saw the shorts again']))).toMatch(/talks about the post itself/);
  for (const fine of ['high-waisted shorts at both jingle balls, in december', 'that post-folklore glow but in high-waisted shorts', 'in the video she wears high-waisted shorts', 'high-waisted shorts on the water slide', 'the shorts slides in at the jingle balls', 'shorts on screen at both jingle balls', 'that video where she wears high-waisted shorts'])
    expect(await faultsOf(cut(), lines([fine, 'Both Jingle Balls that December saw the shorts again'])), fine).not.toMatch(/post itself/);
});

describe('the shots of a planned reel', () => {
  it('are kept in its queue item: one for each shot, with the stories and words in it', async () => {
    const { slots } = (await makePlan({ from: '2026-12-14', today: '2026-12-14', days: 14, earlier: [], world: makeWorld() })) as Loose;
    const pieces = slots.flatMap((s: Loose) => s.piece ?? []);
    expect(pieces.length).toBeGreaterThan(0);
    for (const piece of pieces) {
      const item: Loose = queueItem(piece, { sha256: 'a'.repeat(64), bytes: 1, durationSec: 13, width: 1080, height: 1920 } as Loose);
      expect(item.film).toHaveLength(piece.reel.shots.length);
      expect(item.film.flatMap((b: Loose) => b.words ?? [])).toEqual(piece.reel.text.map(({ lines: l }: Loose) => l.join(' ').replaceAll('*', '')));
      for (const id of item.film.flatMap((b: Loose) => b.stories)) expect(item.sources).toContain(id);
      expect(item.film.at(-1).until).toBeGreaterThan(5);
    }
  });

  it('says which picture a photo shot shows, by the caption of that photo', () => {
    const reel = { track: 'bank.sunny-strum.28', text: [{ at: 0, len: 2, lines: ['*bring* back'] }], scenes: { a: { scene: 'drawn', kind: 'close', item: SHORTS, photo: 'https://x/1.jpg' }, b: { scene: 'story-card', item: SHORTS } }, shots: [{ scene: 'a', at: 0, len: 2 }, { scene: 'b', at: 2, len: 2 }] };
    const [one, two] = filmBeats(reel, [{ id: SHORTS, photos: [{ url: 'https://x/1.jpg', caption: 'On stage in shorts.' }] }]);
    expect(one).toMatchObject({ at: 0, shows: 'a photo, edge to edge', stories: [SHORTS], picture: 'On stage in shorts.', words: ['bring back'] });
    expect(two).toMatchObject({ shows: 'the card of a story: its headline', stories: [SHORTS] });
    expect(two.at).toBeGreaterThan(0);
  });
});

it('a question in a headline of the archive is no question of ours', () => {
  expect(asksOnScreen([{ text: 'Is this the best Grammys look ever?', story: SHORTS, field: 'title' }])).toEqual([]);
  expect(asksOnScreen([{ text: 'what did i skip?', frame: 'era-0' }, { text: 'can you still sing it?', written: SHORTS, line: 'ask' }])).toHaveLength(2);
});

it('the rewrite after a refusal gets the film shot by shot, and the same check on what is seen', async () => {
  const mean = { captions: [{ lines: [{ text: 'cream lace and a banjo for Mean is my whole personality now', from: 'She played Mean on a banjo in a cream lace dress' }] }] };
  const claude = vi.fn().mockResolvedValue({ status: 'ok', data: mean });
  const item = { ...withCaption({ ...cut(), madeBy: 'planner' } as never, { body: 'the old words', calls: 1 }), critique: { judge: { scores: { onVoice: 4, specific: 3, formula: 4, notEmbarrassed: 3 } } } };
  const r = await rewriteAfterJudge(item as never, { claude, reasons: { specific: 'the video never shows it' }, around: async () => ({ archive, recent: [], posted: [], openers: [] }), brief: (it: object) => briefOf(it as never, { read } as never) } as never) as Loose;
  expect(claude.mock.calls[0][0].user).toMatch(/shot by shot:[\s\S]*<judge>[\s\S]*the video never shows it/);
  expect(r.outcome).toMatchObject({ status: 'rejected', reason: expect.stringContaining('never sees') });
});
