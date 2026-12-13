import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  REFUSED_PHOTO_LEGACY,
  isCitingSeedFile,
  isRefusedImageUrl,
  refusedCitingFindings,
  refusedOutletFindings,
  refusedPhotoMessage,
  refusedPhotos,
  refusedSourceReason,
} from './refused-outlet-gate.mjs';
import { loadSeedFiles } from './wikimedia-original-gate.mjs';
import { CONFIG } from '../content-engine/config.mjs';
import { IMAGE_HOST_ALLOWLIST } from '../../packages/shared/src/current-item-image-hosts.ts';

describe('REFUSED_PHOTO_LEGACY only ever shrinks', () => {
  // It reached zero on 2026-12-13. A line added to make a build green fails here.
  it('is empty', () => {
    expect([...REFUSED_PHOTO_LEGACY]).toEqual([]);
  });

  it('no refused outlet is on either list of trusted image hosts', () => {
    const hosts = [...CONFIG.hostAllowlist, ...IMAGE_HOST_ALLOWLIST];
    expect(hosts.filter((host) => isRefusedImageUrl(`https://${host}/a.jpg`))).toEqual([]);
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

describe('isRefusedImageUrl', () => {
  it.each([
    ['its own server', 'https://imagez.tmz.com/image/ab/4by3/2026/01/01/ab_md.jpg'],
    ['its media subdomain', 'https://media.hollywoodlife.com/uploads/2020/05/a.jpg'],
    ["Yahoo's CDN, filed under its name", 'https://media.zenfs.com/en/us_magazine_896/a4a28013'],
    ["Yahoo's CDN, filed under its articles", 'https://media.zenfs.com/en/page_six_articles_559/89c5d1c1'],
    ["Yahoo's CDN, filed under its site", 'https://media.zenfs.com/en/hollywoodlife_com_1/89c5d1c1'],
    ["Yahoo's CDN, filed under a desk of it", 'https://media.zenfs.com/en/page_six_hollywood_897/89c5d1c1'],
    ["AOL's share of that CDN", 'https://media.zenfs.com/en/aol_us_weekly_articles_12/89c5d1c1'],
    [
      "Yahoo's resizer around that address",
      'https://s.yimg.com/lo/mysterio/api/5cd0/lightyear_networkapi/resizefill_w976%3Bquality_80/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg',
    ],
    ['a resizer around its own server', 'https://s.yimg.com/api/res/1.2/x/https%3A%2F%2Fpagesix.com%2Fwp-content%2Fa.jpg'],
  ])('refuses %s', (_, url) => {
    expect(isRefusedImageUrl(url)).toBe(true);
  });

  it.each([
    ['an established supplier on the same CDN', 'https://media.zenfs.com/en/people_218/c537ab3e'],
    ["that supplier through AOL's share", 'https://media.zenfs.com/en/aol_people_articles_471/b390e38e'],
    ['the New York Post', 'https://nypost.com/wp-content/uploads/sites/2/2026/01/a.jpg'],
    ['The Sun', 'https://www.thesun.co.uk/wp-content/uploads/2026/01/a.jpg'],
    ['Just Jared', 'https://www.justjared.com/wp-content/uploads/2026/01/a.jpg'],
    ['a malformed escape', 'https://example.com/100%.jpg'],
    ['no address', undefined],
  ])('passes %s', (_, url) => {
    expect(isRefusedImageUrl(url)).toBe(false);
  });
});

describe('refusedPhotos', () => {
  const seed = (row: unknown) => ({ default: { items: [row] } });
  const tmz = 'https://imagez.tmz.com/a.jpg';

  it('passes an agency credit taken from an established outlet', () => {
    expect(refusedPhotos(seed(clean))).toEqual([]);
  });

  it.each([
    ['a credit', { photos: [{ url: 'https://example.com/a.jpg', credit: 'SplashNews.com, via TMZ' }] }],
    ['a lowercase credit', { photos: [{ url: 'https://example.com/a.jpg', credit: 'getty images, via us weekly' }] }],
    ['a host under a clean credit', { photos: [{ url: tmz, credit: 'Getty Images' }] }],
    ['a host with no credit', { photos: [{ url: tmz }] }],
    ['a bare address in a photo list', { photos: [tmz] }],
  ])('flags a photo by %s, naming the story', (_, change) => {
    const found = refusedPhotos(seed(withMoment(change)));
    expect(found).toHaveLength(1);
    expect(refusedPhotoMessage(found[0]!)).toContain('a-clean-row: photo');
  });

  it.each(['src', 'poster', 'posterUrl', 'photoUrl'])('reads an image address in "%s"', (field) => {
    expect(refusedPhotos(seed(withMoment({ video: { [field]: tmz } })))).toHaveLength(1);
  });

  it('leaves the link of a source to the source check', () => {
    expect(refusedPhotos(seed(withMoment({ sources: [{ outlet: 'TMZ', url: 'https://www.tmz.com/a/' }] })))).toEqual([]);
  });

  it('flags a card image that is in no photo list, and a product image', () => {
    expect(refusedPhotos(seed(withRow({ thumbnailUrl: tmz })))).toHaveLength(1);
    expect(refusedPhotos(seed(withMoment({ products: [{ imageUrl: tmz }] })))).toHaveLength(1);
  });

  it.each(['New York Post', 'The Sun', 'The Mirror', 'Just Jared', 'Reality Tea', 'Deuxmoi', 'Naughty But Nice'])(
    'leaves a photo credited to %s alone (owner, 2026-12-13)',
    (outlet) => {
      const row = withMoment({ photos: [{ url: 'https://example.com/a.jpg', credit: `via ${outlet}` }] });
      expect(refusedPhotos(seed(row))).toEqual([]);
    },
  );
});

describe('refusedCitingFindings', () => {
  const messages = (value: unknown, text = '') => refusedCitingFindings({ default: value }, text);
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

  it('leaves an excepted photo alone, and no other photo from the same site', () => {
    const listed = 'https://pagesix.com/wp-content/uploads/listed.jpg';
    const photo = (url: string) => [{ thumbnailUrl: url, moment: { photos: [{ url, credit: 'Via Page Six' }] } }];
    expect(refusedCitingFindings({ default: photo(listed) }, `"url": "${listed}"`, new Set([listed]))).toEqual([]);
    expect(messages(photo('https://pagesix.com/wp-content/uploads/another.jpg'))).toHaveLength(2);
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
      expect(refusedCitingFindings(exported, text)).toEqual([]);
    },
  );
});
