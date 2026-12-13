import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  REFUSED_CREDIT_LEGACY,
  REFUSED_PHOTO_LEGACY,
  creditKey,
  isCitingSeedFile,
  namesRefusedOutlet,
  refusedCitingFindings,
  refusedCredits,
  refusedOutletFindings,
  refusedSourceReason,
} from './refused-outlet-gate.mjs';
import { loadSeedFiles } from './wikimedia-original-gate.mjs';

// --- the ratchet, asserted -------------------------------------------------
// Same idea as PHOTO_HOST_LEGACY_CEILING in photo-host-gate.test.ts: the list
// is the size it was the day the gate went up (2026-12-12). Adding a line to
// make a build green makes this FAIL. Lower the number when a line goes.
const REFUSED_CREDIT_LEGACY_CEILING = 20;

describe('REFUSED_CREDIT_LEGACY only ever shrinks', () => {
  it(`never exceeds its ${REFUSED_CREDIT_LEGACY_CEILING}-entry ceiling`, () => {
    expect(REFUSED_CREDIT_LEGACY.size).toBeLessThanOrEqual(REFUSED_CREDIT_LEGACY_CEILING);
  });

  it('every entry is "<file>.mjs#<slug> | <credit>" and the credit names a refused outlet', () => {
    for (const entry of REFUSED_CREDIT_LEGACY) {
      const match = /^[a-z0-9-]+\.mjs#[a-z0-9-]+ \| (.+)$/.exec(entry);
      expect(match, entry).not.toBeNull();
      expect(namesRefusedOutlet(match?.[1]), entry).toBe(true);
    }
  });
});

const clean = {
  slug: 'a-clean-row',
  sourceUrl: 'https://www.eonline.com/news/1/a-story',
  moment: {
    sources: [
      { outlet: 'E! News', url: 'https://www.eonline.com/news/1/a-story' },
      { outlet: 'People (via Yahoo)', url: 'https://www.yahoo.com/entertainment/a-story-1.html' },
    ],
    photos: [{ url: 'https://example.com/a.jpg', credit: 'Getty Images, via E! News' }],
    rumors: [
      {
        claim: 'A second leg is planned.',
        reportedBy: 'Billboard',
        url: 'https://www.billboard.com/a-story/',
        note: 'Billboard cited two people with knowledge of the plans.',
        resolution: {
          on: '2026-01-01',
          url: 'https://www.nbcnews.com/a-story',
          outlet: 'NBC News',
        },
      },
    ],
  },
};
const withRow = (change: Record<string, unknown>) => ({ ...clean, ...change });
const withMoment = (change: Record<string, unknown>) => ({
  ...clean,
  moment: { ...clean.moment, ...change },
});
const withRumor = (change: Record<string, unknown>) =>
  withMoment({ rumors: [{ ...clean.moment.rumors[0], ...change }] });

describe('refusedOutletFindings', () => {
  it('passes a row that cites established outlets, syndicated copies included', () => {
    expect(refusedOutletFindings(clean)).toEqual([]);
  });

  it('flags a row link to a refused outlet', () => {
    const found = refusedOutletFindings(
      withRow({ sourceUrl: 'https://www.tmz.com/2026/01/01/a-story/' }),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('sourceUrl links a refused outlet');
  });

  // The same page by another road: an archive's copy, a link with no scheme, Page Six under the Post's address.
  it.each([
    ['an archived copy', 'https://web.archive.org/web/20260101000000/https://www.tmz.com/2026/01/01/a-story/'],
    ['an archive.ph copy', 'https://archive.ph/2026.01.01-000000/https://pagesix.com/2026/01/01/a-story/'],
    ['a link with no https://', 'www.usmagazine.com/celebrity-news/news/a-story/'],
    ['Page Six at the New York Post', 'https://nypost.com/pagesix/2026/01/01/a-story/'],
  ])('flags %s, as the row link and as a source link', (_, url) => {
    expect(refusedOutletFindings(withRow({ sourceUrl: url }))).toHaveLength(1);
    const found = refusedOutletFindings(
      withMoment({ sources: [clean.moment.sources[0], { outlet: 'Some Site', url }] }),
    );
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('sources[1] links a refused outlet');
  });

  it.each([
    ['an archived copy of an established page', 'https://web.archive.org/web/20260101000000/https://www.billboard.com/a-story/'],
    ['the New York Post outside Page Six', 'https://nypost.com/2026/01/01/entertainment/a-story/'],
  ])('passes %s', (_, url) => {
    expect(refusedOutletFindings(withRow({ sourceUrl: url }))).toEqual([]);
    expect(
      refusedOutletFindings(withMoment({ sources: [{ outlet: 'Some Site', url }] })),
    ).toEqual([]);
  });

  it.each([
    ['its link', { outlet: 'Some Site', url: 'https://pagesix.com/2026/01/01/a-story/' }],
    ['its name', { outlet: 'Hollywood Life', url: 'https://example.com/a-story' }],
    [
      'a syndicated copy named for it',
      { outlet: 'Us Weekly (via AOL)', url: 'https://www.aol.com/articles/a-story-1.html' },
    ],
    [
      'its publisher',
      {
        outlet: 'Yahoo Entertainment',
        publisher: 'In Touch Weekly via Yahoo Entertainment',
        url: 'https://www.yahoo.com/a-story-1.html',
      },
    ],
  ])('flags a source by %s', (_, source) => {
    const found = refusedOutletFindings(withMoment({ sources: [clean.moment.sources[0], source] }));
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('sources[1]');
  });

  it.each([
    ['who reported it', { reportedBy: 'Page Six (via Fox News)' }, 'reportedBy'],
    ['its link', { url: 'https://www.usmagazine.com/celebrity-news/news/a-story/' }, 'url links'],
    [
      'a claim resting on its word',
      { claim: 'A source told Us Weekly a second leg is planned.' },
      'claim rests',
    ],
    ['a note resting on its word', { note: 'Sourced to an anonymous tip, per TMZ.' }, 'note rests'],
    [
      'the outlet said to settle it',
      {
        resolution: {
          on: '2026-01-01',
          url: 'https://www.dailymail.co.uk/a-story',
          outlet: 'Daily Mail',
        },
      },
      'resolution',
    ],
  ])('flags a rumour by %s', (_, change, expected) => {
    const found = refusedOutletFindings(withRumor(change));
    expect(found.length).toBeGreaterThan(0);
    expect(found.join('\n')).toContain(expected);
  });

  it('reads rumours kept at the top level of a row too', () => {
    const { rumors, ...moment } = clean.moment;
    const row = { ...clean, moment, rumors: [{ ...rumors[0], reportedBy: 'TMZ' }] };
    expect(refusedOutletFindings(row)).toHaveLength(1);
  });
});

describe('refusedSourceReason', () => {
  it('reads the link from the field the record type uses', () => {
    const source = { outlet: 'Some Site', source_url: 'https://www.tmz.com/2026/01/01/a-story/' };
    expect(refusedSourceReason(source)).toBeNull();
    expect(refusedSourceReason(source, 'source_url')).toContain('links a refused outlet');
  });
});

describe('refusedCredits', () => {
  it('passes an agency credit taken from an established outlet', () => {
    expect(refusedCredits('red.mjs', clean)).toEqual([]);
  });

  it('returns each credit that names a refused outlet, with its key', () => {
    const row = withMoment({
      photos: [
        { url: 'https://example.com/a.jpg', credit: 'SplashNews.com, via TMZ' },
        { url: 'https://example.com/b.jpg', credit: 'Getty Images' },
        { url: 'https://example.com/c.jpg', credit: 'Page Six' },
      ],
    });
    expect(refusedCredits('red.mjs', row)).toEqual([
      { credit: 'SplashNews.com, via TMZ', key: 'red.mjs#a-clean-row | SplashNews.com, via TMZ' },
      { credit: 'Page Six', key: 'red.mjs#a-clean-row | Page Six' },
    ]);
  });

  it('gives a row with no slug no key, so it can never be listed', () => {
    expect(creditKey('red.mjs', { title: 'No slug' }, 'TMZ')).toBeNull();
  });
});

describe('refusedCitingFindings', () => {
  const messages = (value: unknown, text = '') => refusedCitingFindings({ default: value }, text).messages;
  const entry = (change: Record<string, unknown> = {}) => [
    {
      id: 'an-entry',
      headline: 'A clue is back in circulation',
      sources: [{ name: 'Glamour (via Yahoo)', url: 'https://www.yahoo.com/entertainment/a-story-1.html' }],
      ...change,
    },
  ];

  it('passes an entry that cites other outlets', () => {
    expect(messages(entry(), '// Sources: reported by People.\n// https://people.com/a-story')).toEqual([]);
  });

  it.each([
    ['a source link', { sources: [{ name: 'Some Site', url: 'https://pagesix.com/2026/01/01/a-story/' }] }],
    ['a source name', { sources: [{ name: 'Us Weekly', url: 'https://example.com/a-story' }] }],
    ['a relayed source', { sources: [{ name: 'Page Six (via Just Jared)', url: 'https://example.com/a-story' }] }],
    ['a headline', { headline: 'A Page Six source says Broadway is next' }],
    ['a detail', { detail: 'On 2 November a Daily Mail insider (via Cosmopolitan) went further.' }],
    ['a prompt', { prompts: ['One Page Six source says Broadway is next. Give me odds.'] }],
  ])('flags %s', (_, change) => {
    expect(messages(entry(change))).toHaveLength(1);
  });

  it('flags a link and an outlet named in a "Sources:" comment', () => {
    expect(messages([], '    // Sources: first seen in December.\n    // https://hollywoodlife.com/feature/a-timeline/\n')).toHaveLength(1);
    expect(messages([], '    // Sources: first seen in June; split reported by\n    // People/Us Weekly in September.\n')).toHaveLength(1);
  });

  it('leaves the listed photos alone, and no other photo from the same site', () => {
    const [listed] = REFUSED_PHOTO_LEGACY;
    const photo = (url: string | undefined) => [{ thumbnailUrl: url, moment: { photos: [{ url, credit: 'Via Page Six' }] } }];
    const allowed = refusedCitingFindings({ default: photo(listed) }, `"url": "${listed}"`);
    expect(allowed.messages).toEqual([]);
    expect([...allowed.photos]).toEqual([listed]);
    expect(messages(photo('https://pagesix.com/wp-content/uploads/another.jpg'))).toHaveLength(2);
  });

  it('REFUSED_PHOTO_LEGACY only ever shrinks', () => {
    expect(REFUSED_PHOTO_LEGACY.size).toBeLessThanOrEqual(3);
  });
});

describe('the lenses, lore and candidates in the seed', () => {
  const seed = join(import.meta.dirname, '..', '..', 'supabase', 'seed');
  const files = loadSeedFiles(seed).filter(({ file }: { file: string }) => isCitingSeedFile(file));

  it('covers the files that used to cite refused outlets', () => {
    expect(files.map(({ file }: { file: string }) => file)).toEqual(
      expect.arrayContaining([
        'lenses/clue-pairs.mjs',
        'lenses/relationships.mjs',
        'clownbot-lore/clownbot-lore.mjs',
        'candidates/00-orbit.mjs',
      ]),
    );
  });

  it.each(files.map(({ file, text }: { file: string; text: string }) => [file, text]))(
    '%s cites no refused outlet',
    async (file, text) => {
      const exported = await import(/* @vite-ignore */ pathToFileURL(join(seed, file)).href);
      expect(refusedCitingFindings(exported, text).messages).toEqual([]);
    },
  );
});
