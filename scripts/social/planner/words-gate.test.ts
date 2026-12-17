import { describe, expect, it } from 'vitest';
import { CAPTION_FRAMES, SIGNS, checkCaption, writeCaption } from './captions.mjs';
import { story } from './fixture';
import { line } from './lines.mjs';
import { maybeLyric } from './material.mjs';
import { gateCaption, gateScreen, pictureFaults } from './words-gate.mjs';

const song = story('vault-debut-our-song', 'Our Song becomes her first No. 1', '2007-12-22');
const facts = { stories: [song], date: { year: 2026, month: 12, day: 22 }, eras: ['Debut'] };
const own = (frame: string, slots = {}) => { const [text, from] = line(frame, slots); return { text, ...from }; };
const told = (text: string, field = 'title', id = song.id) => ({ text, story: id, field });

describe('words on screen', () => {
  it('passes a headline told whole and a date that fits', () => {
    expect(gateScreen([own('years-ago', { years: '19' }), told('Our Song becomes her first No. 1')], facts)).toEqual([]);
  });

  it.each([
    ['a word that is not in the headline', [told('Our Song becomes her last No. 1')], /is not in the title/],
    ['a wrong count of years', [own('years-ago', { years: '18' })], /years "18" does not follow/],
    ['an era that is not in the piece', [own('enter-0', { era: 'Lover' })], /era "Lover" does not follow/],
    ['half a headline', [told('Our Song becomes')], /headline of .* is told as/],
    ['a story that is not in the piece', [told('Our Song', 'title', 'vault-red-x')], /not in this piece/],
    ['a free sentence with no source', [{ text: 'she wrote it in ten minutes' }], /names no source/],
    ['a made-up frame', [{ text: 'huge news', frame: 'huge' }], /no line we know/],
    ['a frame whose words were changed', [{ ...own('proof-0'), text: 'i would steal from those' }], /is not "i would steal from these"/],
    ['a thing that no headline of the piece names', [own('thing-0', { thing: 'the plaid corset' })], /thing "the plaid corset" does not follow/],
  ])('refuses %s', (_name, said, why) => {
    expect(gateScreen(said, facts).join('\n')).toMatch(why);
  });

  it('refuses a held story, and reported news that does not name its outlet', () => {
    expect(gateScreen([told(song.title)], { ...facts, stories: [{ ...song, hold: 'unconfirmed' }] }).join()).toMatch(/may not be used: unconfirmed/);
    const reported = { ...facts, stories: [{ ...song, outlet: 'Variety' }] };
    expect(gateScreen([told(song.title)], reported).join()).toMatch(/only reported by Variety/);
    expect(gateScreen([own('outlet-says', { outlet: 'Variety' }), told(song.title)], reported)).toEqual([]);
  });

  it('refuses a clue nobody confirmed', () => {
    const clue = { id: 'clue-x', title: 'A door', confirmed: false, plant: { what: 'a door' }, payoff: { what: 'b' } };
    expect(gateScreen([], { ...facts, clue }).join()).toMatch(/not a confirmed clue/);
  });

  it('takes a line of a script only as it was written', () => {
    const script = { seal: '', ask: 'the school song, all grown up', lines: [['it went to *No. 1*', 'title', 'her first No. 1', 'close']] };
    const said = (text: string, at: number | string = 0, id = song.id) => gateScreen([{ text, written: id, line: at }], { ...facts, script }).filter((found: string) => found.startsWith('"'));
    expect(said('it went to No. 1')).toEqual([]);
    expect(said('the school song, all grown up', 'ask')).toEqual([]);
    expect(said('can you still sing it?', 'ask').join()).toMatch(/asks the viewer a question/);
    expect(said('it went to No. 2').join()).toMatch(/not what the script says/);
    expect(said('it went to No. 1', 4).join()).toMatch(/from no script/);
    expect(said('it went to No. 1', 0, 'vault-red-x').join()).toMatch(/from no script/);
  });

  it('opens a round-up on the words of the headline, whole, and on nothing else', () => {
    const talk = story('vault-tloas-talk', 'At the gala, Taylor names the scene that became a song', '2026-12-04');
    const said = (...texts: string[]) => gateScreen(texts.map((text) => told(text, 'hook', talk.id)), { ...facts, stories: [talk] }).join();
    expect(said('Taylor names the scene', 'that became a song')).toBe('');
    expect(said('Taylor names the scene')).toMatch(/cut short/);
    expect(said('Taylor names the song')).toMatch(/not how the headline/);
  });

  it('lets a card say only its story\'s headline and who reported it', () => {
    const gown = story('live-gown', 'Taylor wears a yellow gown', '2026-12-04', { outlet: 'ELLE' });
    const card = (extra = {}, of = gown) => pictureFaults({ scenes: { c: { scene: 'drawn', kind: 'card', photo: of.photos[0].url, lines: ['Taylor wears', 'a yellow gown'], label: 'ELLE reports', ...extra } } }, { ...facts, stories: [of] });
    expect(card()).toEqual([]);
    expect(card({ label: 'December 4' })).toHaveLength(1);
    expect(card({ lines: ['Taylor wears', 'a red gown'] })).toHaveLength(1);
    expect(card({ lines: ['Taylor wears', 'five gowns'] }, { ...gown, title: 'Taylor wears five gowns' })).toHaveLength(1);
  });

  it('refuses a photo that is not of the piece', () => {
    expect(pictureFaults({ scenes: { p: { scene: 'drawn', kind: 'print', photo: 'https://elsewhere.org/a.jpg' } } }, facts)).toHaveLength(1);
  });
});

describe('captions', () => {
  const told = 'she wrote it for a school show, and it became her first No. 1.';
  const scripted = { ...facts, script: { told } };
  const candidate = { kind: 'on-this-day', structures: ['rewind'] };
  const good = () => writeCaption({ candidate, feeling: 0, ask: 0, facts: scripted });

  it('opens on a feeling, tells the story in the words of its script, and passes every house rule', async () => {
    const caption = good();
    expect(caption.body).toContain(told);
    expect(await checkCaption(caption, scripted)).toEqual([]);
  });

  it('refuses added words, a changed fact and a quote cut short', () => {
    const caption = good();
    expect(gateCaption({ ...caption, body: `${caption.body} and it went platinum` }, scripted, CAPTION_FRAMES)).not.toEqual([]);
    const changed = caption.parts.map((part: { slots?: { told?: string }; text: string }) => (part.slots?.told ? { ...part, text: 'it won nine Grammys.', slots: { told: 'it won nine Grammys.' } } : part));
    expect(gateCaption({ parts: changed, body: changed.map((p: { text: string }) => p.text).join(' ') }, scripted, CAPTION_FRAMES).join()).toMatch(/told "it won nine Grammys."/);
    const short = [{ text: 'Our Song becomes', story: song.id, field: 'title' }];
    expect(gateCaption({ parts: short, body: 'Our Song becomes' }, scripted, CAPTION_FRAMES).join()).toMatch(/only part of/);
  });

  it('names the site in half of them, never twice the same way, with three hashtags at most', async () => {
    const all = Array.from({ length: SIGNS }, (_, sign) => writeCaption({ candidate, feeling: 0, ask: 0, sign, facts: scripted }));
    const sites = all.flatMap(({ body }) => body.split('\n\n').filter((block: string) => /\blonglivets\.com\b/.test(block)));
    expect(sites).toHaveLength(SIGNS / 2);
    expect(new Set(sites).size).toBeGreaterThanOrEqual(6);
    expect(new Set(all.map(({ body }) => body.split('\n\n').at(-1))).size).toBeGreaterThan(2);
    for (const caption of all) {
      expect(caption.body.match(/#/g)!.length).toBeLessThanOrEqual(3);
      expect(await checkCaption(caption, scripted)).toEqual([]);
    }
  });

  it('names every story of a week by its whole headline, and who reported it', () => {
    const stories = [story('vault-tloas-a', 'Gracie Abrams opens her tour with a surprise song', '2026-12-03'), story('vault-tloas-c', 'She wears a yellow gown', '2026-12-03', { outlet: 'ELLE' })];
    const week = { stories, date: { year: 2026, month: 12, day: 6 } };
    const caption = writeCaption({ candidate: { kind: 'week', structures: ['straight-in'] }, feeling: 0, ask: 0, facts: week });
    expect(caption.body).toContain('Gracie Abrams opens her tour with a surprise song\n\nShe wears a yellow gown (via ELLE)\n');
    expect(gateCaption(caption, week, CAPTION_FRAMES)).toEqual([]);
  });

  it('keeps figures, dates and names out of every feeling', () => {
    for (const frame of CAPTION_FRAMES.filter((f: string) => !f.includes('{') && !f.startsWith('#') && !f.includes('longlivets')))
      expect(frame, frame).not.toMatch(/\d|\b(?:Taylor|Swift|Travis|album|tour)\b/);
  });
});

it('takes a long quote that is no known title for a lyric', () => {
  expect(maybeLyric('She sings "some words from a song here" live', new Set())).toBe(true);
  expect(maybeLyric('"all too well" returns', new Set(['all too well']))).toBe(false);
});
