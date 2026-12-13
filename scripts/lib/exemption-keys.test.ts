// An exemption belongs to one stored story. A row with no slug of its own is
// new, and the slug the rule would give its headline can equal an older
// story's (a long headline is cut at its first clause), so such a row must be
// exempt under no list until it carries its own slug.
import { describe, expect, it } from 'vitest';
import { mediaCorpusErrors, momentFingerprint } from './moment-media-gate.mjs';
import { PROSE_REDLINE_LEGACY } from './rumor-redlines.mjs';
import { SINGLE_OUTLET_LEGACY, UNSOURCED_LEGACY, exemptedBy, momentKey } from './sourcing-gate.mjs';
import { storySlug } from './story-slug.mjs';

const LISTS: [string, Set<string>][] = [
  ['SINGLE_OUTLET_LEGACY', SINGLE_OUTLET_LEGACY],
  ['PROSE_REDLINE_LEGACY', PROSE_REDLINE_LEGACY],
  ['UNSOURCED_LEGACY', UNSOURCED_LEGACY],
];
const TAIL = ': and a second clause that pushes the whole headline well past the length limit';

describe('momentKey', () => {
  it('is the file and the slug the row carries', () => {
    expect(momentKey('red.mjs', { slug: 'red-snl', title: 'A run of TV performances' })).toBe(
      'red.mjs#red-snl',
    );
  });

  it('is null for a row that carries no slug, whatever its headline', () => {
    expect(momentKey('red.mjs', { title: 'Red arrives' })).toBeNull();
    expect(momentKey('red.mjs', { slug: '', title: 'Red arrives' })).toBeNull();
    expect(momentKey('red.mjs', { slug: null, title: 'Red arrives' })).toBeNull();
  });
});

describe('a new story with no slug of its own', () => {
  it('does not inherit the two-outlet exemption of the story its headline is cut to', () => {
    const file = 'reputation.mjs';
    const title =
      'Breaking a Rolling Stones record set a decade earlier: what the final gross of the tour meant for promoters';
    // The trap is real: the rule's slug for this headline is an exempt story's.
    expect(SINGLE_OUTLET_LEGACY.has(`${file}#${storySlug(title)}`)).toBe(true);
    expect(exemptedBy(SINGLE_OUTLET_LEGACY, file, { title, category: 'business' })).toBe(false);
    // The stored story keeps its exemption, whatever its headline becomes.
    expect(exemptedBy(SINGLE_OUTLET_LEGACY, file, { slug: storySlug(title), title: 'Any' })).toBe(
      true,
    );
  });

  it.each(LISTS)('is exempt under no entry of %s', (_name, list) => {
    let cutToAnEntry = 0;
    for (const key of list) {
      const [file, slug] = key.split('#');
      const words = slug.split('-').join(' ');
      for (const title of [words, `${words}${TAIL}`]) {
        if (storySlug(title) === slug) cutToAnEntry += 1;
        expect(exemptedBy(list, file, { title }), `${key} <- "${title}"`).toBe(false);
      }
      expect(exemptedBy(list, file, { slug, title: 'Any' }), key).toBe(true);
    }
    // Every entry is reachable from a headline alone, which is why the key ignores headlines.
    expect(cutToAnEntry).toBeGreaterThanOrEqual(list.size);
  });

  it('matches no media exemption, and is not counted as the row an entry stands for', () => {
    const bare = { title: 'Red arrives' };
    const legacy = new Map([['red.mjs#red-arrives', momentFingerprint(bare)]]);
    const findings = mediaCorpusErrors([{ file: 'red.mjs', data: { items: [bare] } }], legacy);
    expect(findings.some((f) => f.title === 'Red arrives')).toBe(true);
    expect(findings.some((f) => f.message.includes('matches no moment'))).toBe(true);

    const stored = { slug: 'red-arrives', title: 'Red arrives' };
    const own = new Map([['red.mjs#red-arrives', momentFingerprint(stored)]]);
    expect(mediaCorpusErrors([{ file: 'red.mjs', data: { items: [stored] } }], own)).toEqual([]);
  });
});
