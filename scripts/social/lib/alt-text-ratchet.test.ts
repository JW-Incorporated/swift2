import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TITLE_ALT_LEGACY, altTextFindings } from './alt-text-ratchet.mjs';

// The most ids the legacy list may hold. Lower it whenever the list shrinks; never raise it.
const LEGACY_CEILING = 1;

const DESCRIPTION = 'Taylor Swift smiling into a gold microphone at a piano, in a black sequined dress under warm stage light.';
const photo = (id: string, alt: string, extra = {}) => ({ id, alt, source: `https://example.com/${id}`, credit: 'A Photographer (CC BY 2.0)', ...extra });

describe('altTextFindings', () => {
  it('passes the real library against the real legacy list', () => {
    const photos = JSON.parse(readFileSync('social/photo-library.json', 'utf8')).photos;
    expect(altTextFindings(photos)).toEqual([]);
  });

  it('fails a new photo whose alt is a file title, and says what to write', () => {
    const findings = altTextFindings([photo('new', 'Taylor Swift Piano Enchanted+Wildest Dream (3)', { source: 'https://commons.wikimedia.org/wiki/File:Taylor_Swift_Piano_Enchanted%2BWildest_Dream_(3)_(23868310930).jpg' })], []);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatch(/^new: alt is the source file's name — say what the photograph shows/);
    expect(findings[0]).toContain('(now "Taylor Swift Piano Enchanted+Wildest Dream (3)")');
  });

  it('fails a headline, a short alt and a caption shared by two photographs', () => {
    const shared = 'American singer-songwriter Taylor Swift on the Eras Tour at SoFi Stadium in Inglewood, August 2023';
    const findings = altTextFindings([photo('a', 'Taylor Swift in the news: Is she at the game today?'), photo('b', 'IMG_0701_edited'), photo('c', shared), photo('d', shared), photo('e', DESCRIPTION)], []);
    expect(findings.map((f) => f.split(':')[0])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('lets a legacy-listed photo through', () => {
    expect(altTextFindings([photo('old', 'Taylor Swift: Midnights debuts at No. 1')], ['old'])).toEqual([]);
  });

  it('makes the list shrink: a listed photo that gains a description must come off it', () => {
    expect(altTextFindings([photo('old', DESCRIPTION)], ['old'])).toEqual([expect.stringMatching(/^old: its alt now describes the picture — delete it from TITLE_ALT_LEGACY/)]);
  });

  it('fails a listed id that is no longer in the library, and a duplicated id', () => {
    expect(altTextFindings([], ['gone'])).toEqual([expect.stringMatching(/^gone: is on TITLE_ALT_LEGACY .* no longer in the library/)]);
    expect(altTextFindings([photo('old', 'IMG_1006')], ['old', 'old'])).toEqual([expect.stringMatching(/lists an id more than once/)]);
  });

  it('does not check an official-video still, which no draft can ship', () => {
    const still = photo('official-video-x-maxres1', 'Still from Taylor Swift\'s official "Fortnight" music video.', { credit: 'Taylor Swift (official video)', source: 'https://www.youtube.com/watch?v=x' });
    expect(altTextFindings([still], [])).toEqual([]);
    expect(altTextFindings([still], [still.id])).toEqual([expect.stringMatching(/delete it from TITLE_ALT_LEGACY/)]);
  });

  it('tolerates a malformed library without throwing', () => {
    expect(altTextFindings({} as never)).toEqual([]);
    expect(altTextFindings([null, photo('ok', DESCRIPTION)] as never, [])).toEqual([]);
  });
});

describe('TITLE_ALT_LEGACY', () => {
  it('only ever shrinks', () => {
    expect(new Set(TITLE_ALT_LEGACY).size).toBe(TITLE_ALT_LEGACY.length);
    expect(TITLE_ALT_LEGACY.length).toBeLessThanOrEqual(LEGACY_CEILING);
  });
});
