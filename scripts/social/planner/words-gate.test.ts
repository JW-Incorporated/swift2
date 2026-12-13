import { describe, expect, it } from 'vitest';
import { CAPTION_FRAMES, checkCaption, writeCaption } from './captions.mjs';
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
    ['an era that is not in the piece', [own('era-world', { era: 'Lover' })], /era "Lover" does not follow/],
    ['half a headline', [told('Our Song becomes')], /headline of .* is told as/],
    ['a story that is not in the piece', [told('Our Song', 'title', 'vault-red-x')], /not in this piece/],
    ['a free sentence with no source', [{ text: 'she wrote it in ten minutes' }], /names no source/],
    ['a made-up frame', [{ text: 'huge news', frame: 'huge' }], /no line we know/],
    ['a frame whose words were changed', [{ ...own('receipts'), text: 'it has every receipt' }], /is not "it has receipts"/],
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
    const script = { seal: '', ask: 'can you still sing it?', lines: [['it went to *No. 1*', 'title', 'her first No. 1', 'close']] };
    const said = (text: string, at: number | string = 0, id = song.id) => gateScreen([{ text, written: id, line: at }], { ...facts, script }).filter((found: string) => found.startsWith('"'));
    expect(said('it went to No. 1')).toEqual([]);
    expect(said('can you still sing it?', 'ask')).toEqual([]);
    expect(said('it went to No. 2').join()).toMatch(/not what the script says/);
    expect(said('it went to No. 1', 4).join()).toMatch(/from no script/);
    expect(said('it went to No. 1', 0, 'vault-red-x').join()).toMatch(/from no script/);
  });

  it('takes a short line only as the rules cut it', () => {
    const talk = story('vault-tloas-talk', 'Julia Roberts interviews Taylor: no encore plans', '2026-12-04');
    const said = (text: string) => gateScreen([told(text, 'short', talk.id)], { ...facts, stories: [talk] }).join();
    expect(said('Julia Roberts interviews Taylor')).toBe('');
    expect(said('Julia Roberts interviews')).toMatch(/not the short line/);
  });

  it('refuses a photo that is not of the piece', () => {
    expect(pictureFaults({ scenes: { p: { scene: 'drawn', kind: 'print', photo: 'https://elsewhere.org/a.jpg' } } }, facts)).toHaveLength(1);
  });
});

describe('captions', () => {
  const candidate = { kind: 'on-this-day', structures: ['rewind'] };
  const good = () => writeCaption({ candidate, feeling: 0, ask: 0, facts });

  it('opens on a feeling, quotes the story, names the site as fan-made, and passes every house rule', async () => {
    const caption = good();
    expect(caption.body).toContain('December 22, 2007: Our Song becomes her first No. 1.');
    expect(caption.body).toMatch(/fan-made/);
    expect(await checkCaption(caption, facts)).toEqual([]);
  });

  it('refuses added words, a changed fact and a quote cut short', () => {
    const caption = good();
    expect(gateCaption({ ...caption, body: `${caption.body} and it went platinum` }, facts, CAPTION_FRAMES)).not.toEqual([]);
    const changed = caption.parts.map((part: { slots?: { year?: string }; text: string }) => (part.slots?.year ? { ...part, text: 'December 22, 2006:', slots: { ...part.slots, year: '2006' } } : part));
    expect(gateCaption({ parts: changed, body: changed.map((p: { text: string }) => p.text).join(' ') }, facts, CAPTION_FRAMES).join()).toMatch(/year "2006"/);
    const short = [{ text: 'Our Song becomes', story: song.id, field: 'title' }];
    expect(gateCaption({ parts: short, body: 'Our Song becomes' }, facts, CAPTION_FRAMES).join()).toMatch(/only part of/);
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
