// Lines written by hand, lines cut from a headline, and the round-up that is built on them.
import { describe, expect, it } from 'vitest';
import { makeWorld, story } from './fixture';
import * as week from './formats/week.mjs';
import * as clueFile from './formats/clue-file.mjs';
import { glimpse, shortLine } from './headline.mjs';
import { happy } from './topics.mjs';
import { markFolded } from './material.mjs';
import { chooseStories } from './formats/site-cut.mjs';
import { scriptFindings, scriptFor, sealOf } from './written.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';
import { DAY_SCRIPTS } from './written/on-this-day.mjs';

const source = story('vault-debut-x', 'Our Song becomes her first No. 1', '2007-12-22', { body: 'She wrote it for her ninth-grade talent show. It stayed six weeks.' });
const script = (extra = {}) => {
  const own = {
    seal: '', ask: 'can you still sing it?', told: 'she wrote it for a show, and it went to No. 1.',
    lines: [['she wrote it for *school*', 'body', 'for her ninth-grade talent show', 'close'], ['years', 'close'], ['and stayed *six weeks*', 'body', 'stayed six weeks', 'page']],
    ...extra,
  };
  return { ...own, seal: sealOf(own, source) };
};
const lineOf = (...line: string[]) => script({ lines: [line, ['years', 'close'], ['and stayed *six weeks*', 'body', 'stayed six weeks', 'page']] });

describe('a script written by hand', () => {
  it('may be used while its source is what it was', () => {
    expect(scriptFindings(script(), source)).toEqual([]);
  });

  it('is out of use once a field it was written from, the title or the date changes', () => {
    for (const change of [{ body: `${source.body} Later corrected.` }, { title: 'Our Song becomes her second No. 1' }, { date: { year: 2007, month: 12, day: 23 } }])
      expect(scriptFindings(script(), { ...source, ...change }).join()).toMatch(/not what it was/);
    expect(scriptFindings(script(), { ...source, lead: 'a field it never used' })).toEqual([]);
  });

  it.each([
    ['a quote the record does not hold', lineOf('she wrote it for *school*', 'body', 'for her tenth-grade show', 'close'), /does not say/],
    ['a number from nowhere', lineOf('she wrote *12* songs', 'body', 'She wrote it', 'close'), /"\*?12/],
    ['a name from nowhere', lineOf('she wrote it with *Adele*', 'body', 'She wrote it', 'close'), /Adele/],
    ['a long line', lineOf('she wrote it for a talent *show*', 'body', 'She wrote it', 'close'), /words long/],
    ['a question with a fact in it', script({ ask: 'best of the 14?' }), /the question says/],
    ['a caption line with a name from nowhere', script({ told: 'she wrote it with Adele for a school show.' }), /caption says "Adele"/],
    ['a script without a caption line', script({ told: undefined }), /caption line/],
    ['a script that opens on a count', script({ lines: [['years', 'close'], ['and stayed *six weeks*', 'body', 'stayed six weeks', 'page'], ['she wrote it', 'body', 'She wrote it', 'close']] }), /not on a hook/],
  ])('refuses %s', (_name, bad, why) => {
    expect(scriptFindings(bad, source).join('\n')).toMatch(why);
  });

  it('is needed: a clue or a date without one is not made', () => {
    expect(scriptFor(source)).toBeNull();
    const { material } = makeWorld();
    const made = clueFile.candidates(material, '2026-12-14').map(({ clue }: { clue: { id: string } }) => clue.id);
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((id: string) => Object.hasOwn(CLUE_SCRIPTS, id))).toBe(true);
    const changed = { ...material, clues: material.clues.map((clue: { title: string }) => ({ ...clue, title: `${clue.title} (corrected)` })) };
    expect(clueFile.candidates(changed, '2026-12-14')).toEqual([]);
  });

  it('never closes on the same question as another one', () => {
    for (const book of [CLUE_SCRIPTS, DAY_SCRIPTS]) {
      const asks = Object.values(book).map(({ ask }) => ask);
      expect(new Set(asks).size).toBe(asks.length);
    }
  });
});

describe('a short line from a headline', () => {
  it.each([
    ['Julia Roberts interviews Taylor: no Eras encore plans, AI "guardrails" and more', 'Julia Roberts interviews Taylor'],
    ['Taylor returns to Arrowhead with her parents and two old friends', 'Taylor returns to Arrowhead'],
  ])('%s', (title, short) => expect(shortLine(title)).toBe(short));

  it.each([
    ["Bad Gyal says she wouldn't collaborate with Taylor, then explains herself at length"],
    ['Drake ends Taylor\'s three-year run as the UK\'s most-streamed artist on Spotify'],
    ['Taylor becomes the first woman to win four times, according to one count'],
    ['Gracie Abrams credits Taylor with teaching her to be "less precious with my ego"'],
    ['A navy Costarellos gown at her engineers\' wedding — solo, with the new band on show'],
    ['Back on New Heights, a married man with a proposal story'],
    ['Taylor wins a seventh award at the show for the first time in her career'],
  ])('leaves this one whole: %s', (title) => expect(shortLine(title)).toBeNull());

  it('only ever drops the end', () => {
    const title = 'Taylor announces a surprise show, with every ticket gone in minutes';
    const short = shortLine(title);
    expect(short === null || title.startsWith(short)).toBe(true);
  });
});

describe('a glimpse of a headline', () => {
  it.each([
    ['Gracie Abrams opens her tour with a surprise song, and credits Taylor for the idea', 'a surprise song'],
    ['At a Toy Story 5 awards Q&A, Taylor names the scene that became "I Knew It, I Knew You"', 'the scene behind it'],
    ['"I Knew It, I Knew You" earns Taylor her fifth Golden Globe nomination for Best Original Song', 'fifth Golden Globe nomination'],
    ['"I Knew It, I Knew You" picks up a Hollywood Music in Media nod', null],
    ['The wedding week nudges the whole catalog back up the charts', 'the whole catalog'],
    ['Taylor never planned a surprise song', null],
    ['The debut turns 20', null],
  ])('%s', (title, words) => expect(glimpse(title)).toBe(words));
});

describe('the round-up', () => {
  const news = (n: number, extra = {}) => story(`vault-tloas-news-${n}`, ['Gracie Abrams opens her tour with a surprise song, and credits Taylor for the idea', 'Julia Roberts interviews Taylor: no encore plans', 'Phoebe Waller answers a question nobody had asked her about touring until now'][n], '2026-12-04', extra);
  const of = (vault: unknown[], live: unknown[] = []) => week.candidates({ vault, live }, '2026-12-06');

  it('needs two stories that can be shown well', () => {
    expect(of([news(0)])).toEqual([]);
    expect(of([news(0), news(1)])[0].stories).toHaveLength(2);
  });

  it('leaves out a story with neither a picture nor a line, or whose page shows a stand-in', () => {
    expect(week.showing(news(0))).toBe('page');
    expect(week.showing(news(1))).toBe('photo');
    expect(week.showing(news(0, { photos: [] }))).toBeNull();
    expect(week.showing(news(0, { standIn: true }))).toBeNull();
    expect(of([news(1), news(2, { photos: [], standIn: true })])).toEqual([]);
  });

  it('tells only news a fan is happy about, and nothing rather than a loss', () => {
    for (const title of ["Drake ends Taylor's three-year run as the UK's most-streamed artist on Spotify", 'Taylor loses a Grammy to a friend', '"Patient Zero" falls from No. 1 to No. 5']) expect(happy({ title, lead: '' })).toBe(false);
    expect(happy({ title: 'Taylor takes a bow', lead: 'She finished the year second, with Drake first: the runner-up.' })).toBe(false);
    expect(happy({ title: 'Taylor calls "Lost Weekend" a triumph', lead: 'The shoot inspired her.' })).toBe(true);
    const loss = story('vault-tloas-loss', 'Drake ends her run at the top', '2026-12-04');
    expect(of([news(0), loss])).toEqual([]);
  });

  it('never fills the screen with a logo', () => {
    const logo = { photos: [{ url: 'https://example.org/wrapped-logo.jpg', credit: 'Spotify', flat: true }] };
    expect(week.showing(news(1, logo))).toBe('page');
  });

  it('films no page of a story that is only reported, and takes at most one shown as era art', () => {
    expect(week.showing(news(0, { outlet: 'Variety' }))).toBeNull();
    const art = (n: number) => story(`vault-tloas-art-${n}`, `${['Emma', 'Olivia'][n]} Stone praises Taylor: a long talk`, '2026-12-03', { photos: [] });
    expect(of([art(0), art(1)])).toEqual([]);
  });
});

describe('what the site can show', () => {
  it('knows the stories of a full day are folded into one card', () => {
    const day = (n: number) => Array.from({ length: n }, (_, i) => story(`vault-red-s${i}`, `Song ${i}`, '2012-10-22'));
    expect(markFolded(day(8)).every((s: { folded: boolean }) => s.folded)).toBe(true);
    expect(markFolded(day(7)).some((s: { folded: boolean }) => s.folded)).toBe(false);
  });

  it('opens a duel on a look she wore, and tells an evening once', () => {
    const pool = [story('vault-red-a', 'A tour opens', '2013-03-13'), story('vault-red-b', 'A tour breaks a record', '2013-03-13'), story('vault-red-c', 'A red gown', '2013-01-13', { category: 'fashion' })];
    expect(chooseStories({ pool, needs: 4, eras: ['red'], structures: ['versus'] }, () => true).map(({ id }: { id: string }) => id)).toEqual(['vault-red-c', 'vault-red-a']);
  });
});
