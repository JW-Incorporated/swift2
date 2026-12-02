import { describe, expect, it } from 'vitest';
import { MIN_ALT_CHARS, describableCandidates, describeTitleLikeAlt, sourceFileTitle, titleLikeAltReason, titleLikeAlts } from './alt-text-quality.mjs';

const COMMONS = 'https://commons.wikimedia.org/wiki/File:';
const DESCRIPTION = 'Taylor Swift smiling into a gold microphone at a piano, in a black sequined dress under warm stage light.';

describe('sourceFileTitle', () => {
  it('turns a Commons file URL into the readable file name', () => {
    expect(sourceFileTitle(`${COMMONS}Taylor_Swift_Piano_Enchanted%2BWildest_Dream_(3)_(23868310930).jpg`)).toBe('Taylor Swift Piano Enchanted Wildest Dream (3) (23868310930)');
  });

  it('is empty for a URL with no path and for a non-URL', () => {
    expect(sourceFileTitle('https://example.com/')).toBe('');
    expect(sourceFileTitle('not a url')).toBe('');
  });
});

describe('titleLikeAltReason', () => {
  it('accepts a sentence that describes the picture', () => {
    expect(titleLikeAltReason(DESCRIPTION, `${COMMONS}Taylor_Swift_Piano_(3).jpg`)).toBeNull();
    expect(titleLikeAltReason('Taylor Swift performing the Red set of the Eras Tour in Inglewood, 2023', 'https://example.com/a.jpg')).toBeNull();
    expect(titleLikeAltReason('In the press room minutes later, with a new album on the calendar for October 21.', 'https://example.com/a.jpg')).toBeNull();
  });

  it('rejects the alt that shipped on 2026-12-02: the Commons file name without its upload id', () => {
    const source = `${COMMONS}Taylor_Swift_Piano_Enchanted%2BWildest_Dream_(3)_(23868310930).jpg`;
    expect(titleLikeAltReason('Taylor Swift Piano Enchanted+Wildest Dream (3)', source)).toBe('file-title');
  });

  it('rejects a cut-off copy of the file name', () => {
    const source = `${COMMONS}Taylor_Swift_Reputation_Stadium_Tour_Seattle_CenturyLink_Field_Opening_Number.jpg`;
    expect(titleLikeAltReason('Taylor Swift Reputation Stadium Tour Seattle CenturyLink', source)).toBe('file-title');
  });

  it('rejects text that ends in a file counter, but not a year or a date', () => {
    expect(titleLikeAltReason('Taylor Swift at Arrowhead Stadium for the Chiefs game (2)', 'https://example.com/x')).toBe('ends-in-counter');
    expect(titleLikeAltReason('Taylor Swift Eras Tour Inglewood night three 08092023-581', 'https://example.com/x')).toBe('ends-in-counter');
    expect(titleLikeAltReason('Taylor Swift Speak Now World Tour Sydney Allphones Arena 045', 'https://example.com/x')).toBe('ends-in-counter');
    expect(titleLikeAltReason('Taylor Swift playing guitar on the Red Tour in Sydney, 2013', 'https://example.com/x')).toBeNull();
    expect(titleLikeAltReason('Taylor Swift at the piano on stage in Seattle on May 22', 'https://example.com/x')).toBeNull();
  });

  it('rejects anything too short to say who, what and where', () => {
    expect(titleLikeAltReason('IMG_0701_edited', `${COMMONS}Taylor_Swift_NOW_Super_Saturday_Night_IMG_0701_edited_(33118006926).jpg`)).toBe('too-short');
    expect(titleLikeAltReason('IMG_1006', `${COMMONS}Taylor_Swift_NOW_Super_Saturday_Night_IMG_1006_(33291820945).jpg`)).toBe('ends-in-counter');
    expect(titleLikeAltReason('Taylor Swift on stage', 'https://example.com/x')).toBe('too-short');
    expect('Taylor Swift on stage'.length).toBeLessThan(MIN_ALT_CHARS);
  });

  it('rejects every placeholder the importers build round a title', () => {
    const source = 'https://example.com/article';
    expect(titleLikeAltReason('Taylor Swift photo: Taylor Swift Eras 08092023-581', source)).toBe('file-title-template');
    expect(titleLikeAltReason('Taylor Swift photo from Wikimedia Commons: File:Taylor Swift 2023.jpg', source)).toBe('file-title-template');
    expect(titleLikeAltReason("Taylor Swift in the news: Taylor Swift's Nike Sneakers Are Under $100 on Amazon", source)).toBe('headline-template');
    expect(titleLikeAltReason('Fan photo from the Eras Tour, shared on r/erastour: Taylor Swift lipstick eras tour', source)).toBe('post-title-template');
    expect(titleLikeAltReason('Taylor Swift: Pulls her entire catalog from Spotify', source)).toBe('item-title-template');
    expect(titleLikeAltReason('Still from Taylor Swift\'s official "The Icon Sessions" performance video.', source)).toBe('video-title-template');
  });

  it('rejects a pasted page description: a line break, or the 200-character importer cut', () => {
    expect(titleLikeAltReason('Taylor Swift Speak Now Tour Hots Sydney, Australia\n\nYou might have heard that she was spotted on a harbour cruise', 'https://example.com/x')).toBe('multi-line');
    const cut = 'Taylor Swift performing at the final concert of the tour. '.repeat(4).slice(0, 199) + 'w';
    expect(cut).toHaveLength(200);
    expect(titleLikeAltReason(cut, 'https://example.com/x')).toBe('cut-off');
    expect(titleLikeAltReason(`${cut.slice(0, 199)}.`, 'https://example.com/x')).toBeNull();
  });

  it('leaves a missing alt to validatePhotoEntry', () => {
    expect(titleLikeAltReason('', 'https://example.com/x')).toBeNull();
    expect(titleLikeAltReason(undefined, 'https://example.com/x')).toBeNull();
  });
});

describe('titleLikeAlts', () => {
  const photo = (id: string, alt: string, extra = {}) => ({ id, alt, source: `https://example.com/${id}`, ...extra });

  it('flags two different photographs that share one alt word for word', () => {
    const shared = 'American singer-songwriter Taylor Swift on the Eras Tour at SoFi Stadium in Inglewood, August 2023';
    const found = titleLikeAlts([photo('a', shared), photo('b', shared), photo('c', DESCRIPTION)]);
    expect([...found]).toEqual([
      ['a', 'shared-caption'],
      ['b', 'shared-caption'],
    ]);
  });

  it('lets an Instagram-ready variant carry its original’s alt', () => {
    expect(titleLikeAlts([photo('a', DESCRIPTION), photo('a-ig45', DESCRIPTION, { variantOf: 'a' })]).size).toBe(0);
  });

  it('reports the per-entry reason ahead of the shared one', () => {
    const found = titleLikeAlts([photo('a', 'Taylor Swift: Midnights debuts at No. 1 on the chart'), photo('b', 'Taylor Swift: Midnights debuts at No. 1 on the chart')]);
    expect(found.get('a')).toBe('item-title-template');
  });
});

describe('describableCandidates', () => {
  const candidate = (id: string, alt: string, extra = {}) => ({ id, alt, source: `https://example.com/${id}`, credit: 'A Photographer (CC BY 2.0)', ...extra });

  it('holds a candidate whose alt is a title and keeps one that is described', () => {
    const { kept, held } = describableCandidates([candidate('good', DESCRIPTION), candidate('bad', 'Taylor Swift in the news: Is she at the game today?')]);
    expect(kept.map((c) => c.id)).toEqual(['good']);
    expect(held).toEqual([{ id: 'bad', reason: 'headline-template' }]);
  });

  it('holds a candidate that repeats the alt of a photo already in the library', () => {
    const library = [{ id: 'old', alt: DESCRIPTION, source: 'https://example.com/old' }];
    expect(describableCandidates([candidate('new', DESCRIPTION)], library).held).toEqual([{ id: 'new', reason: 'shared-caption' }]);
  });

  it('does not count a re-import of the same id against itself', () => {
    const library = [{ id: 'same', alt: DESCRIPTION, source: 'https://example.com/same' }];
    expect(describableCandidates([candidate('same', DESCRIPTION)], library).held).toEqual([]);
  });

  it('keeps an official-video still, which no draft can ship and the frames ledger will not retry', () => {
    const still = candidate('official-video-x-maxres1', 'Still from Taylor Swift\'s official "Fortnight" music video.', { credit: 'Taylor Swift (official video)', source: 'https://www.youtube.com/watch?v=x' });
    expect(describableCandidates([still]).kept).toEqual([still]);
  });
});

describe('describeTitleLikeAlt', () => {
  it('says what is wrong and what to write instead', () => {
    expect(describeTitleLikeAlt('headline-template')).toMatch(/news headline.*say what the photograph shows/);
  });
});
