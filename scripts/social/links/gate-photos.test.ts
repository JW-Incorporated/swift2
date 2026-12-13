import { describe, expect, it } from 'vitest';
import { createEngine } from './engine.mjs';
import { factGate } from './fact-gate.mjs';
import { toRecord } from './find-pairs.mjs';
import { live, vault, type Fields } from './fixtures/stories';
import { PHOTO_LOOKS } from './photos.mjs';
import { buildVocabulary } from './vocabulary.mjs';

const vocabulary = buildVocabulary(['Our Song']);
const meets = vault('meets-kloss', '2013-11-13', "Meets Karlie Kloss at the Victoria's Secret Fashion Show");
const [pair] = createEngine({ archive: [meets], vocabulary }).pairsFor(live()).pairs;

describe('the fact gate', () => {
  const check = (sentence: unknown) => factGate({ ...pair, sentence });

  it('passes the engine’s own sentence', () => expect(check(pair.sentence)).toEqual([]));

  it.each([
    ['a changed date', 'November 13, 2013', 'November 14, 2013'],
    ['a live date told as an event date', 'reported by People, November 8', 'November 8'],
    ['a report without its outlet', 'reported by People,', 'reported'],
    ['another outlet', 'by People', 'by Variety'],
    ['a longer distance', 'about 13 years', 'about 15 years'],
    ['a shorter distance', 'about 13 years', '12 years'],
    ['a distance said as exact', 'about 13 years', '13 years'],
    ['a name neither story has', 'later comes', 'later, with Gigi Hadid, comes'],
    ['a number neither story has', 'later comes', 'and 40 parties later comes'],
    ['a lawsuit in plain words', 'later comes', 'later, after she sued her, comes'],
    ['a friendship in plain words', 'later comes', 'later, after being her bridesmaid, comes'],
    ['a proof', 'later comes', 'later, which proves she wrote it herself, comes'],
    ['a feud', 'later comes', 'later, after a feud over an ex, comes'],
    ['a record', 'later comes', 'later the inaugural, final and biggest comes'],
    ['an altered headline', 'Meets Karlie Kloss at', 'Befriends Karlie Kloss at'],
    ['a word left out', 'in our archive ', ''],
    ['a word added at the end', /\.$/, ', again.'],
    ['one small letter', 'The first', 'the first'],
  ])('refuses %s', (_name, from, to) => {
    const altered = pair.sentence.replace(from, to);
    expect(altered).not.toBe(pair.sentence);
    expect(check(altered)).not.toEqual([]);
  });

  it('refuses the two stories in the wrong order', () => {
    const [then, now] = [...pair.sentence.matchAll(/“[^”]+” \([^)]+\)/g)].map(([told]) => told);
    expect(check(pair.sentence.replace(then, '#').replace(now, then).replace('#', now))).not.toEqual([]);
  });

  it('refuses "the first ... in our archive" when the count does not say so', () => {
    expect(factGate({ ...pair, link: { ...pair.link, standing: { first: false, last: false } } })).not.toEqual([]);
  });

  it('refuses a name that is not where the link says', () => {
    expect(factGate({ ...pair, link: { ...pair.link, evidence: { ...pair.link.evidence, old: { field: 'body', spelling: 'Karlie Kloss' } } } })).not.toEqual([]);
  });

  it('refuses, and does not throw on, a huge sentence, a missing one and half a pair', () => {
    expect(check('9'.repeat(3_000_000))[0]).toMatch(/3000000 characters/);
    expect(check(pair.sentence + ' '.repeat(5000))).toHaveLength(1);
    for (const sentence of [undefined, null, '', 7]) expect(check(sentence)).toEqual(['there is no sentence']);
    expect(factGate({ ...pair, link: null })).toEqual(['the pair is not complete']);
  });
});

describe('photos', () => {
  const url = (name: string) => `https://img.example/${name}.jpg`;
  const withPhotos = (photos: Fields[], looks = {}) => vault('walk', '2014-01-01', 'A walk', { photos }, looks);

  it('drops a photo a refused outlet supplied or is credited with', () => {
    expect(live({ imageUrl: 'https://imagez.tmz.com/x.jpg' }).photo).toBeNull();
    expect(withPhotos([{ url: url('p'), credit: 'via Us Weekly' }]).photo).toBeNull();
  });

  it('knows a stand-in by its kind or by its credit, and prefers a picture of the moment', () => {
    expect(withPhotos([{ url: url('p'), credit: 'AP', kind: 'reference' }]).photo.standIn).toBe(true);
    expect(withPhotos([{ url: url('p'), credit: 'AP', kind: 'archival' }]).photo.standIn).toBe(true);
    expect(withPhotos([{ url: url('p'), credit: 'Wikimedia (era context; not the tour)' }]).photo.standIn).toBe(true);
    expect(withPhotos([{ url: url('old'), credit: 'AP', kind: 'archival' }, { url: url('real'), credit: 'AP', kind: 'primary' }]).photo).toMatchObject({ url: url('real'), standIn: false });
  });

  it('takes the approved photo first, passes over a rejected one, and holds an ok to its own story', () => {
    const two = [{ url: url('a'), credit: 'AP' }, { url: url('b'), credit: 'AP' }];
    expect(withPhotos(two, { [url('b')]: { ok: true, why: 'clear', stories: ['walk'] } })).toMatchObject({ photo: { url: url('b') }, photoCheck: { state: 'approved', why: 'clear' } });
    expect(withPhotos(two, { [url('a')]: { ok: false, why: 'logo' } })).toMatchObject({ photo: { url: url('b') }, photoCheck: { state: 'needs-look' } });
    expect(withPhotos(two.slice(0, 1), { [url('a')]: { ok: true, why: 'clear', stories: ['another'] } }).photoCheck.state).toBe('needs-look');
    expect(withPhotos(two.slice(0, 1), { [url('a')]: { ok: false, why: 'another night', stories: ['another'] } }).photoCheck.state).toBe('needs-look');
    expect(withPhotos(two.slice(0, 1), { [url('a')]: { ok: false, why: 'logo' } })).toMatchObject({ photo: null, photoCheck: { state: 'rejected', why: 'logo' } });
  });

  it('gives no pair without a photo on each side', () => {
    const bare = live({ mediaKind: 'embed', imageUrl: null });
    expect(createEngine({ archive: [meets], vocabulary }).pairsFor(bare)).toMatchObject({ pairs: [], refused: [{ refused: 'the new story has no photo we may use' }] });
  });

  it('writes a record that cannot be posted until both photos are approved', () => {
    expect(toRecord(pair)).toMatchObject({ ready: false, then: { photo: null, photoCheck: { state: 'needs-look', url: url('p') } }, now: { photo: null, photoCheck: { state: 'needs-look' } } });
    const ok = (name: string, story: string) => ({ [url(name)]: { ok: true, why: 'clear', stories: [story] } });
    const older = vault('meets-kloss', '2013-11-13', 'Meets Karlie Kloss', {}, ok('p', 'meets-kloss'));
    expect(toRecord({ ...pair, older })).toMatchObject({ ready: false, then: { photo: { url: url('p') } }, now: { photo: null } });
    expect(toRecord({ ...pair, older, newer: live({}, ok('n', 'live-1')) })).toMatchObject({ ready: true, now: { photo: { url: url('n') }, outlet: 'People' } });
  });

  it('keeps a ledger of looks in which every line says why, and every ok says for which story', () => {
    for (const [address, look] of Object.entries(PHOTO_LOOKS as Record<string, { ok: boolean; why: string; stories?: string[] }>)) {
      expect(address).toMatch(/^https:\/\//);
      expect(look.why.length).toBeGreaterThan(5);
      if (look.ok) expect(look.stories?.length).toBeGreaterThan(0);
    }
  });
});
