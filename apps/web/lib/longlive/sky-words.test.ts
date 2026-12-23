import { describe, expect, it } from 'vitest';
import { ELIDED, everyString, quietTitle, quotedSpans, titleKey, withoutQuotes } from './sky-words';

// Taking quotations out of what the Sky prints (docs/specs/2026-12-23-the-sky.md). The sentences
// here are made up for the test: none is a lyric, and none is from the vault.

const known = new Set(['red', 'all too well', 'the tortured poets department'].map(titleKey));

describe('finding a quotation', () => {
  it('finds three words or more inside straight or curly double marks', () => {
    expect(quotedSpans('He said "we should go now" and left', known)).toEqual(['we should go now']);
    expect(quotedSpans('She wrote “a very long afternoon” on it', known)).toEqual([
      'a very long afternoon',
    ]);
    expect(quotedSpans('The sign read «closed until further notice»', known)).toEqual([
      'closed until further notice',
    ]);
  });

  it('finds one inside single marks, and is not fooled by an apostrophe', () => {
    expect(quotedSpans("The note: 'I'm not sure it's time' it said", known)).toEqual([
      "I'm not sure it's time",
    ]);
    expect(quotedSpans('The note: ‘we can’t stay here’ it said', known)).toEqual([
      'we can’t stay here',
    ]);
    expect(quotedSpans("Taylor's first show at the fans' favourite hall", known)).toEqual([]);
    expect(quotedSpans('She can’t and she won’t and that’s that', known)).toEqual([]);
  });

  it('finds one inside low marks, double or single, as German and Polish print them', () => {
    expect(quotedSpans('Er sagte „wir gehen jetzt los“ und ging', known)).toEqual([
      'wir gehen jetzt los',
    ]);
    expect(quotedSpans('Er sagte „wir gehen jetzt los” und ging', known)).toEqual([
      'wir gehen jetzt los',
    ]);
    expect(quotedSpans('Er sagte ‚wir gehen jetzt los‘ und ging', known)).toEqual([
      'wir gehen jetzt los',
    ]);
    expect(quotedSpans('Sie schrieb ‚das geht’s nicht mehr‘ dazu', known)).toEqual([
      'das geht’s nicht mehr',
    ]);
    // A comma is not a low mark, and a low-marked title is still a title.
    expect(quotedSpans('One, two three four, five‘ six', known)).toEqual([]);
    expect(quotedSpans('Dann kam „All Too Well“ endlich', known)).toEqual([]);
    expect(quotedSpans('„eins zwei drei“ and then “four five six”', known)).toEqual([
      'eins zwei drei',
      'four five six',
    ]);
  });

  it('finds every one in a text', () => {
    expect(quotedSpans('From "one two three" to "four five six seven"', known)).toEqual([
      'one two three',
      'four five six seven',
    ]);
  });

  it('lets a short name and a single word stand', () => {
    expect(quotedSpans('The "Karma" graffiti and the "No Scooters" sign', known)).toEqual([]);
  });

  it('lets a song or an album from the track guide stand, however it is written', () => {
    expect(quotedSpans('Then came "All Too Well" at last', known)).toEqual([]);
    expect(quotedSpans('Then came “All Too Well (Taylor’s Version)” at last', known)).toEqual([]);
    expect(quotedSpans('Announcing "The Tortured Poets Department"', known)).toEqual([]);
    // A known title with more words around it is not that title.
    expect(quotedSpans('She sang "all too well and then some"', known)).toEqual([
      'all too well and then some',
    ]);
  });
});

describe('taking a quotation out', () => {
  it('leaves the marks’ place and the rest of the sentence', () => {
    expect(withoutQuotes('He said "we should go now" and left', known)).toBe(
      `He said ${ELIDED} and left`,
    );
    expect(withoutQuotes('From ‘one two three’ to “four five six”', known)).toBe(
      `From ${ELIDED} to ${ELIDED}`,
    );
    expect(withoutQuotes('Von „eins zwei drei“ bis ‚vier fünf sechs‘ und weiter', known)).toBe(
      `Von ${ELIDED} bis ${ELIDED} und weiter`,
    );
    const plain = 'Nothing is quoted in "Red" or here';
    expect(withoutQuotes(plain, known)).toBe(plain);
    expect(quotedSpans(withoutQuotes('He said "we should go now"', known), known)).toEqual([]);
  });

  it('keeps a headline that still says something, and replaces one that was only a quotation', () => {
    const fallback = 'A story from May 5, 2020';
    expect(quietTitle('"we should go now": a walk, announced', known, fallback)).toBe(
      `${ELIDED}: a walk, announced`,
    );
    expect(quietTitle('"we should go now"', known, fallback)).toBe(fallback);
    expect(quietTitle('“we should go now,” again', known, fallback)).toBe(fallback);
    expect(quietTitle('A plain headline', known, fallback)).toBe('A plain headline');
    expect(quietTitle('"Red"', known, fallback)).toBe('"Red"');
  });
});

describe('checking a whole payload', () => {
  const payload = { a: 'plain', b: [{ c: 'He said "we should go now"' }, 3, null], d: { e: 'x' } };

  it('reads every string, however deep', () => {
    expect(everyString(payload)).toEqual(['plain', 'He said "we should go now"', 'x']);
  });
});
