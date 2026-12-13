import { describe, expect, it } from 'vitest';
import {
  STORY_SLUG_MAX,
  STORY_SLUG_RE,
  claimStorySlug,
  effectiveSlug,
  effectiveSlugs,
  storySlug,
} from './story-slug.mjs';

describe('storySlug: the slug a headline gets by rule', () => {
  it('lower-cases, drops quotes, folds accents and turns & into "and"', () => {
    expect(storySlug("She's Billboard's first-ever Woman of the Decade")).toBe(
      'shes-billboards-first-ever-woman-of-the-decade',
    );
    expect(storySlug('Retro pin curls and a Hervé Léger gown')).toBe(
      'retro-pin-curls-and-a-herve-leger-gown',
    );
    expect(storySlug('“Miss Americana & the Heartbreak Prince”')).toBe(
      'miss-americana-and-the-heartbreak-prince',
    );
    expect(storySlug('Red sells 1.2 million copies — the biggest week')).toBe(
      'red-sells-1-2-million-copies-the-biggest-week',
    );
  });

  it('keeps the headline whole, articles included, when it fits', () => {
    expect(storySlug('A year of silence')).toBe('a-year-of-silence');
    expect(storySlug('The Eras Tour kicks off in Glendale')).toBe(
      'the-eras-tour-kicks-off-in-glendale',
    );
  });

  it('gives a headline with no letters or digits a usable name', () => {
    expect(storySlug('—')).toBe('story');
    expect(storySlug(undefined)).toBe('story');
  });

  it('cuts a long headline at its last dash, colon, semicolon or comma that fits', () => {
    expect(
      storySlug(
        'Breaking a Rolling Stones record set a decade earlier — in almost half the shows it took them',
      ),
    ).toBe('breaking-a-rolling-stones-record-set-a-decade-earlier');
    expect(
      storySlug(
        'The signature Eras Tour red lip, decoded: MAC Ruby True and a rain-proofing routine',
      ),
    ).toBe('the-signature-eras-tour-red-lip-decoded');
  });

  it('does not treat the comma inside a number as a break', () => {
    expect(
      storySlug(
        "folklore's surprise debut: 846,000 units and her seventh No. 1 album on the Billboard 200 chart",
      ),
    ).toBe('folklores-surprise-debut');
    expect(storySlug('6,000 books for the library')).toBe('6-000-books-for-the-library');
  });

  it('will not cut to fewer than three words at a break', () => {
    // "Rainbow wig" alone would say nothing; the cut moves to the next break.
    expect(
      storySlug(
        'Rainbow wig, western shirt, and a French fries costume in the You Need to Calm Down video',
      ),
    ).toBe('rainbow-wig-western-shirt');
  });

  it('with no break that fits, cuts at a whole word and never ends on half a phrase', () => {
    const slug = storySlug(
      'Carrying kitten Olivia Benson down the street instead of using a cat carrier',
    );
    expect(slug).toBe('carrying-kitten-olivia-benson-down-the-street-instead-of-using');
    expect(slug.length).toBeLessThanOrEqual(STORY_SLUG_MAX);
    // "at the New York Film" loses the dangling "at the …" tail.
    expect(
      storySlug('Skipping the red carpet to support Joe Alwyn at the New York Film Festival'),
    ).toBe('skipping-the-red-carpet-to-support-joe-alwyn-at-the-new-york-film');
    expect(
      storySlug('The original folklore cardigan sells out and becomes a piece of merch history'),
    ).toBe('the-original-folklore-cardigan-sells-out-and-becomes-a-piece');
  });

  it('always gives a well-formed slug of at most the limit', () => {
    for (const title of [
      'x'.repeat(200),
      'a '.repeat(90),
      '  --  ',
      'Ünïcödé — ¿qué?',
      '100% “quoted” & (bracketed)',
    ]) {
      const slug = storySlug(title);
      expect(slug).toMatch(STORY_SLUG_RE);
      expect(slug.length).toBeLessThanOrEqual(STORY_SLUG_MAX);
    }
  });
});

describe('claimStorySlug: a clash never overwrites a name', () => {
  it('takes the base when it is free', () => {
    expect(claimStorySlug('a-kiss', { year: 2024, month: 1, day: 28 }, new Set())).toBe('a-kiss');
  });

  it('adds the year, then the month, then the day, then a number', () => {
    const taken = new Set(['a-kiss']);
    const date = { year: 2024, month: 1, day: 28 };
    expect(claimStorySlug('a-kiss', date, taken)).toBe('a-kiss-2024');
    expect(claimStorySlug('a-kiss', date, taken)).toBe('a-kiss-2024-01');
    expect(claimStorySlug('a-kiss', date, taken)).toBe('a-kiss-2024-01-28');
    expect(claimStorySlug('a-kiss', date, taken)).toBe('a-kiss-2');
    expect(claimStorySlug('a-kiss', date, taken)).toBe('a-kiss-3');
  });

  it('skips date steps the row does not have', () => {
    expect(
      claimStorySlug('a-kiss', { year: 2024, month: 1 }, new Set(['a-kiss', 'a-kiss-2024'])),
    ).toBe('a-kiss-2024-01');
    expect(claimStorySlug('a-kiss', {}, new Set(['a-kiss']))).toBe('a-kiss-2');
  });
});

describe('effective slugs', () => {
  it('an authored slug always wins over the rule', () => {
    expect(effectiveSlug({ slug: 'red-snl', title: 'A run of TV performances' })).toBe('red-snl');
    expect(effectiveSlug({ title: 'A run of TV performances' })).toBe('a-run-of-tv-performances');
  });

  it('a rule-given slug steps aside for authored slugs anywhere and for reserved names', () => {
    const files = [
      {
        items: [
          { title: 'Same headline', year: 2020, month: 5 },
          { slug: 'taken-by-hand', title: 'x' },
        ],
      },
      {
        items: [
          { title: 'Same headline', year: 2021, month: 6 },
          { title: 'Taken by hand', year: 2022 },
          { title: 'A video name', year: 2023 },
        ],
      },
    ];
    expect(effectiveSlugs(files, ['a-video-name'])).toEqual([
      ['same-headline', 'taken-by-hand'],
      ['same-headline-2021', 'taken-by-hand-2022', 'a-video-name-2023'],
    ]);
  });
});
