// What code refuses in the rewrite of a hand-made reel before the judge sees it (captions/by-hand-rules.mjs,
// docs/decisions.md 2026-12-23), checked through by-hand.mjs on the site's real stories and titles. The first review of
// this guard got eight rewrites past it ("the song about travis", "harry and taylor", a quoted lyric, ...). Each of
// them is refused below, and a set of good rewrites is accepted beside them, so the guard is not one that refuses
// everything.
import { describe, expect, it } from 'vitest';
import { numbersIn } from '../lib/carousel-words.mjs';
import { RELATIONSHIPS } from '../../../supabase/seed/lenses/relationships.mjs';
import { byHandFindings } from './by-hand.mjs';
import { EVERYDAY, PRIVATE } from './by-hand-rules.mjs';

describe('the code checks on a rewritten lead', () => {
  const item = { reelId: 'x', mediaKind: 'reel', body: 'six years with joe alwyn.\n\nlonglivets.com/blank-spaces\n\n#taylorswift', critique: {}, onScreenText: ['2016 to 2023', 'Joe Alwyn', 'Blank Spaces'] };
  const reference = 'CHAPTER rel-alwyn: Joe Alwyn, 2016 to 2023. They met in October 2016. The site files Cruel Summer and Sweet Nothing in these years.';
  const allowed = { numbers: new Set(numbersIn(`${item.onScreenText.join('\n')}\n${reference}\nsix`)), reference };
  const check = (lead: string) => byHandFindings(item as never, lead, { ending: 'longlivets.com/blank-spaces\n\n#taylorswift', allowed, around: {}, check: async () => [], file: 'x.json' } as never) as Promise<string[]>;

  const reviewed: Array<[string, RegExp]> = [
    ['the song about travis is so good', /names "travis"[\s\S]*"about travis is" says what or whom/],
    ['harry and taylor, 2016 to 2023', /names "harry"/],
    ['joe inspired the whole album', /"inspired" speaks of/],
    ['the song about joe alwyn hits different', /"about joe alwyn" says what or whom[\s\S]*"song about" speaks of/],
    ['he broke her heart in 2023', /"broke her heart" speaks of/],
    ['they split in 2023 and it hurt', /"split" speaks of/],
    ['this blank space lasted six years with joe alwyn', /"this blank space lasted" treats a blank space as a stretch of her life/],
    ['"i knew you were trouble" says it all', /"i knew you were trouble" is quoted/],
  ];
  for (const [lead, finding] of reviewed) {
    it(`refuses what the first review got through: ${lead}`, async () => {
      expect((await check(lead)).join(' ; ')).toMatch(finding);
    });
  }

  const more: Array<[string, string, RegExp]> = [
    ['a first name', 'six years with joe alwyn, then travis', /names "travis"/],
    ['a surname', 'six years with joe alwyn (the hiddleston summer came first)', /names "hiddleston"/],
    ['somebody the timeline does not hold', 'selena was there for all six years', /names "selena"/],
    ['a full name made of everyday words', 'six years. faith hill would never', /"faith hill"/],
    ['a name with a capital', 'six years with joe alwyn and then London', /"London" is written with a capital/],
    ['a name inside a title, when the piece did not name him', 'dear john sits in these six years', /"john"/],
    ['a word nobody has written here', 'six years with joe alwyn, zzyzx', /"zzyzx" is neither in the piece nor an everyday word/],
    ['a number spelled out', 'seven years with joe alwyn', /the number 7 is in none/],
    ['a month the sources do not give', 'they met in november 2016', /"november" is a date/],
    ['"about him"', 'the lover era was really all about him', /"about him" says what or whom/],
    ['a song written for somebody', 'six years and she wrote the whole album for him', /"wrote the whole album for" speaks of/],
    ['whom a song is about, by a detour', 'six years with joe alwyn. the song about this one is so good', /"song about" speaks of/],
    ['how it ended', 'six years, then it all fell apart', /"fell apart" speaks of/],
    ['an ex', 'so who was the ex before these six years', /"ex" speaks of/],
    ['a single stretch called a blank space', 'her longest blank space yet', /treats a blank space as a stretch/],
    ['the gaps', 'the blank spaces between joe alwyn and the next one', /"the blank spaces between"/],
    ['counted blank spaces', 'blank spaces are the quiet years, and six of them are here', /"blank spaces are"/],
    ['a quoted run in single quotes', "six years and 'you were my crown' still gets me", /"you were my crown" is quoted/],
    ['a length in one word', 'a decade with joe alwyn', /"decade" is a date, a length or a count/],
    ['a count in one word', 'six years with joe alwyn, and she said so twice', /"twice" is a date, a length or a count/],
    ['a run of words set off with stars', 'six years and *you were my crown* still gets me', /"you were my crown" is quoted/],
    ['what it is about, behind "how"', "six years, and it's about how they met", /"about how they" says what or whom/],
    ['a rumour', 'six years with joe alwyn, reportedly', /"reportedly" speaks of/],
    ['blank spaces as stretches in her life', 'the blank spaces in her timeline, six years', /"blank spaces in her" treats a blank space as a stretch/],
    ['a name that begins with a digit', 'six years with joe alwyn, then 2pac', /"2pac" is neither in the piece nor an everyday word/],
    ['the gaps, by that word', 'the gap after joe alwyn was short', /"gap" makes it about the gaps/],
    ['how it began', 'they fell in love in 2016', /"in love" speaks of/],
    ['how somebody felt', 'she was happiest with joe alwyn', /"happiest with" speaks of/],
    ['a song as a letter to somebody', 'six years, and a love letter to joe alwyn', /"love letter to" speaks of/],
    ['a name the timeline does not hold, by surname', 'healy was next', /names "healy"/],
    ['letters that are not a word', 'six years with joe alwyn, then tr4v1s', /"tr4v1s" is neither in the piece nor an everyday word/],
  ];
  for (const [what, lead, finding] of more) {
    it(`refuses ${what}`, async () => {
      expect((await check(lead)).join(' ; ')).toMatch(finding);
    });
  }

  it('accepts good rewrites: the piece\'s own names, numbers of its sources, a stated title, "about" as "roughly", the series by its name', async () => {
    for (const lead of [
      'joe alwyn, 2016 to 2023. six years, and the timeline has every one of them.',
      'ok the math on this one is unreal: six years with joe alwyn, start to finish',
      'six years is a long time. the whole thing is on blank spaces, song by song.',
      'about six years with joe alwyn, and i counted again',
      '2016 to 2023 with joe alwyn. blank spaces lays it all out, and cruel summer sits right in the middle',
      "i'm not over how long this one ran. six years, joe alwyn, all of it on the site.",
      'taylor and joe alwyn: six years. the longest chapter on the whole timeline?',
      'they met in october 2016. six years later the chapter closes.',
      'six years on one bar. forget about it, i am scrolling the whole timeline tonight 🤍',
    ]) expect({ lead, findings: await check(lead) }).toEqual({ lead, findings: [] });
  });

  it('lets a name in only from the old lead or the on-screen text, never from the sources', async () => {
    const withTravis = { ...allowed, reference: `${reference} CHAPTER rel-kelce: Travis Kelce, from 2023.` };
    const findings = await byHandFindings(item as never, 'six years with joe alwyn, then travis kelce', { ending: '', allowed: withTravis, around: {}, check: async () => [], file: 'x.json' } as never);
    expect(findings.join(' ; ')).toMatch(/names "travis", "kelce"/);
    const onScreen = { ...item, onScreenText: [...item.onScreenText, 'Next: Travis Kelce'] };
    expect(await byHandFindings(onScreen as never, 'six years with joe alwyn, then travis kelce', { ending: 'longlivets.com/blank-spaces\n\n#taylorswift', allowed, around: {}, check: async () => [], file: 'x.json' } as never)).toEqual([]);
  });
});

// everyday-words.mjs lets a word into a rewrite that the piece does not have. A name there would let that person in.
describe('the list of everyday words', () => {
  it('holds no name from the timeline, nothing the private-life list refuses, and only plain small words', () => {
    const partner = new Set(RELATIONSHIPS.flatMap(({ name }: { name: string }) => name.toLowerCase().split(/\s+/)));
    expect([...EVERYDAY].filter((w) => partner.has(w))).toEqual([]);
    expect([...EVERYDAY].filter((w) => PRIVATE.test(w))).toEqual([]);
    expect([...EVERYDAY].filter((w) => !/^[a-z']+$/.test(w))).toEqual([]);
    for (const name of ['will', 'mark', 'grace', 'rose', 'jack', 'drew', 'max', 'hope', 'faith', 'joy', 'dean', 'chase', 'miles', 'frank', 'bill', 'april', 'june', 'august']) expect(EVERYDAY.has(name), name).toBe(false);
  });
});
