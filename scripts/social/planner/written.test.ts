// Lines written by hand, lines cut from a headline, and the round-up that is built on them.
import { describe, expect, it } from 'vitest';
import { makeWorld, story } from './fixture';
import * as week from './formats/week.mjs';
import * as clueFile from './formats/clue-file.mjs';
import { glimpse, hook, shortLine, telling } from './headline.mjs';
import { happy } from './topics.mjs';
import { markFolded, opensOnHers } from './material.mjs';
import { curly, setType, wrap } from './words.mjs';
import { chooseStories } from './formats/site-cut.mjs';
import { scriptFindings, scriptFor, sealOf } from './written.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';
import { DAY_SCRIPTS } from './written/on-this-day.mjs';

const source = story('vault-debut-x', 'Our Song becomes her first No. 1', '2007-12-22', { body: 'She wrote it for her ninth-grade talent show. It stayed six weeks.' });
const script = (extra = {}) => {
  const own = {
    seal: '', ask: 'the school song, all grown up', told: 'she wrote it for a show, and it went to No. 1.',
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
    ['a tease with a fact in it', script({ ask: 'best of the 14 shows' }), /the tease says/],
    ['a question to the viewer', script({ ask: 'can you still sing it?' }), /without a question/],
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

describe('what a round-up takes from a headline', () => {
  it.each([
    ['At a Toy Story 5 awards Q&A, Taylor names the scene that became "I Knew It, I Knew You"', 'Taylor names the scene', 'the scene'],
    ['"The Fate of Ophelia" goes live for the first time, closing the Academy Museum Gala', '“The Fate of Ophelia” goes live for the first time', '“The Fate of Ophelia”'],
    ['"I Knew It, I Knew You" picks up a Hollywood nod', '“I Knew It, I Knew You” picks up a Hollywood nod', 'a Hollywood nod'],
    ['Taylor plans a new tour of small theaters in spring, a source close to her says', null, 'a new tour'],
    ['Taylor says she clicks best with collaborators, in a long Q&A', null, 'she clicks best'],
    ['Taylor never plays the song that became a hit', null, 'the song'],
  ])('%s', (title, opens, lit) => {
    expect(hook(title)).toBe(opens);
    expect(curly(title).split(' ').slice(...telling(title)).join(' ')).toBe(lit);
  });
});

describe('the round-up', () => {
  const TITLES = ['Taylor opens the show with a surprise song', 'Taylor plays the piano at a small theater', 'Taylor wears a yellow gown to the gala', 'Gracie Abrams opens her tour with a new song, and credits Taylor', 'Emma Stone thanks Taylor for a long talk', 'Taylor sings with the choir', 'Taylor brings a friend on stage', 'Taylor signs a guitar for the museum'];
  const news = (n: number, extra = {}) => story(`vault-tloas-news-${n}`, TITLES[n], `2026-12-0${1 + (n % 6)}`, extra);
  const of = (vault: unknown[], live: unknown[] = []) => week.candidates({ vault, live }, '2026-12-06');
  const idsOf = (vault: unknown[], live: unknown[] = []) => of(vault, live)[0]?.stories.map(({ id }: { id: string }) => Number(id.at(-1)));

  it('needs three stories with a photo, and takes five at most', () => {
    expect(of([news(0), news(1)])).toEqual([]);
    expect(of([news(0), news(1), news(2, { photos: [] })])).toEqual([]);
    expect(idsOf([news(0), news(1), news(2)])).toEqual([0, 1, 2]);
    expect(idsOf([0, 1, 2, 5, 6, 7].map((n) => news(n)))).toHaveLength(5);
  });

  it('puts news of somebody who mentions her last, and takes only one such story', () => {
    const loud = { interest: 90 };
    expect(idsOf([news(3, loud), news(4), news(0), news(1)])).toEqual([0, 1, 3]);
    expect(of([news(3, loud), news(4, loud), news(0)])).toEqual([]);
    expect(idsOf([0, 1, 2, 3, 5, 6].map((n) => news(n)))!.at(-1)).toBe(3);
    const [c] = of([news(3, loud), news(0), news(1)]);
    const looksAt = Object.fromEntries(c.stories.map((s: { photos: { url: string }[] }) => [s.photos[0].url, { focus: [0.5, 0.3], width: 1200 }]));
    for (const structure of c.structures) {
      const { facts } = week.build(c, { structure, track: `front-row.0.0.5.${Math.ceil(week.beatsNeeded(c, 0.4) / 4) * 4 + 4}` }, looksAt);
      expect(facts.stories.at(-1)!.id, structure).toBe('vault-tloas-news-3');
    }
  });

  it('opens on her own strongest story whose picture can fill the screen', () => {
    const logo = { interest: 90, photos: [{ url: 'https://example.org/wrapped-logo.jpg', credit: 'Spotify', flat: true }] };
    expect(idsOf([news(0), news(1, { interest: 60 }), news(2, logo)])).toEqual([1, 2, 0]);
  });

  it('never opens on a title that swears or reads as something else, and still shows that story', () => {
    const song = (title: string) => ({ ...news(5, { interest: 90, opensOnHers: true }), title });
    for (const title of ['"Slut!" returns to the stage with a new piano part', 'Taylor sings "Elizabeth Taylor" with a choir', '"Wood" returns to the stage with a new piano part']) {
      expect(hook(title), title).not.toBeNull();
      expect(idsOf([song(title), news(0), news(1)]), title).toEqual([0, 5, 1]);
    }
    expect(idsOf([song('"Opalite" returns to the stage with a new piano part'), news(0), news(1)])).toEqual([5, 0, 1]);
  });

  it('takes a title in quotes for hers only when it is, or when she is named with it', () => {
    const songs = ['"Slut!"', 'Opalite'];
    for (const [title, own] of [['"Opalite" climbs again', true], ["'Opalite' climbs again", true], ['"Slut!" climbs again', true], ['"Showgirl" climbs again', true], ['"Somebody Else’s Song" climbs again', false], ['Emma Stone sings "Opalite"', false]] as [string, boolean][]) expect(opensOnHers(title, songs), title).toBe(own);
    expect(week.hers({ title: '"Choosin" climbs again' } as never)).toBe(false);
    expect(week.hers({ title: '"Choosin" lands Taylor a new friend' } as never)).toBe(true);
    expect(week.hers({ title: '"Opalite" climbs again', opensOnHers: true } as never)).toBe(true);
  });

  it('shows a reported story unless its headline has a number, which nothing here can look up', () => {
    const reported = (title: string) => ({ ...news(5, { outlet: 'Variety' }), title });
    expect(idsOf([news(0), news(1)], [reported(TITLES[5])])).toEqual([0, 1, 5]);
    expect(of([news(0), news(1)], [reported('Taylor sings with five choirs')])).toEqual([]);
  });

  it('tells only news a fan is happy about, and nothing rather than a loss', () => {
    for (const title of ["Drake ends Taylor's three-year run as the UK's most-streamed artist on Spotify", 'Taylor loses a Grammy to a friend', '"Patient Zero" falls from No. 1 to No. 5']) expect(happy({ title, lead: '' })).toBe(false);
    expect(happy({ title: 'Taylor takes a bow', lead: 'She finished the year second, with Drake first: the runner-up.' })).toBe(false);
    expect(happy({ title: 'Taylor calls "Lost Weekend" a triumph', lead: 'The shoot inspired her.' })).toBe(true);
    const loss = story('vault-tloas-loss', 'Drake ends her run at the top', '2026-12-04');
    expect(of([news(0), news(1), loss])).toEqual([]);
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

describe('a line on a reel card', () => {
  const broken = /(?:\bNo\*?\.\*?$)|(?:^[—–-] )/;
  it('never ends on "No." and never starts with a lone dash, at any width, and keeps the words', () => {
    const text = 'Fearless spends 11 weeks at No. 1 — a record';
    for (let width = 150; width <= 400; width += 10) {
      const { lines } = wrap(text, { width, height: 400, most: 38 })!;
      expect(lines.filter((l: string) => broken.test(l)), `${width}`).toEqual([]);
      expect(lines.join(' ')).toBe(text);
    }
    for (const piece of ['her first *No.* *1*', 'at No. *1* — again', 'it hit No. *12* here']) {
      for (const height of [200, 300, 420]) {
        const { lines } = setType(piece, { height, least: 20 });
        expect(lines.filter((l: string) => broken.test(l))).toEqual([]);
        expect(lines.join(' ')).toBe(piece);
      }
    }
  });
});
