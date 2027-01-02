import { describe, expect, it } from 'vitest';
import { ERAS, confidenceLabel, confidenceQualifier, hasRealPrimaryImage } from '@swift2/experience';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { CONTENT } from './content';
import { eraPageMeta, eraPageModel, findableEntries, findablePaths } from './findable';
import { onThisDayIndexablePaths } from './on-this-day';
import { indexableSongPaths } from './song';
import {
  MIN_INDEXABLE_TEXT,
  coverOf,
  coveredBy,
  findStory,
  isIndexableStory,
  namesHer,
  newestPublishedOn,
  MAX_TITLE,
  searchHeadline,
  stories,
  storiesForEra,
  storyKey,
  storyNames,
  storyPageJsonLd,
  storyPageMeta,
  storyPageModel,
} from './story';

/** U+FFFD, or UTF-8 read as Latin-1 (the two usual shapes of a mis-saved dash or accent). */
/** The headline part of a story title: no label, no name prefix, no year and site, no ellipsis. */
const titleHeadline = (title: string) =>
  title
    .replace(/ \(\d{4}\) — Long Live$/, '')
    .replace(/^(Unconfirmed|Debunked): /, '')
    .replace(/^Taylor Swift — /, '')
    .replace(/…$/, '');
const DAMAGED_TEXT = /\uFFFD|\u00E2\u20AC|\u00C3[\u0080-\u00BF]/;
const covered = CONTENT.filter((item) => coverOf(item));
const metas = stories().map((item) => ({ item, meta: storyPageMeta(item) }));
/** A story below the confirmed tier is shared as the labelled card, never as its photo (labels.test.tsx). */
const sharesPhoto = (item: (typeof CONTENT)[number]) =>
  hasRealPrimaryImage(item) && !confidenceLabel(item.confidence);
const textLength = (item: (typeof CONTENT)[number]) =>
  item.summary.length + item.body.reduce((n, para) => n + para.length, 0);

describe('story pages: which moments have one', () => {
  it('gives every curated moment a page of its own, or the page of the story that covers it', () => {
    expect(stories().length + covered.length).toBe(CONTENT.length);
    expect(new Set(stories().map(storyKey)).size).toBe(stories().length);
    for (const item of CONTENT) {
      expect(item.slug, item.id).toBeTruthy();
      expect(findStory(storyKey(item)), item.id).toBeDefined();
    }
  });

  it('opens the page at the slug and sends every other name there with a redirect', () => {
    for (const item of stories()) {
      expect(findStory(storyKey(item))).toEqual({ kind: 'story', item });
      if (item.id !== storyKey(item)) {
        expect(findStory(item.id)).toEqual({ kind: 'moved', to: `/story/${storyKey(item)}` });
      }
    }
    expect(findStory('no-such-story')).toBeUndefined();
    expect(findStory('')).toBeUndefined();
  });

  it('answers for every name it lists, and lists each once', () => {
    const names = storyNames();
    expect(new Set(names).size).toBe(names.length);
    for (const item of CONTENT)
      expect(names).toEqual(expect.arrayContaining([storyKey(item), item.id]));
    for (const name of names) expect(findStory(name), name).toBeDefined();
  });

  // The editorial pass of spec §4.4: four pairs read as one story.
  it('folds a covered moment into its story: no page, a redirect to its own section, printed in full there', () => {
    expect(covered.map((item) => `${storyKey(item)} <- ${item.coveredBy}`).sort()).toEqual([
      'a-draped-schiaparelli-gown-the-same-night-ttpd-was-announced <- custom-schiaparelli-with-a-midnights-clock-hidden-in-the-choker',
      'evermore-marjorie <- marjorie-sung-back-by-her-grandmothers-own-voice',
      'her-diary-entry-the-day-she-got-the-call-to-open-for-rascal-flatts <- rascal-flatts-opening-run',
      'travis-makes-it-official-on-the-record <- prop-wsj-confirm',
    ]);
    for (const item of covered) {
      const cover = coverOf(item)!;
      const to = `/story/${storyKey(cover)}#${storyKey(item)}`;
      expect(findStory(storyKey(item))).toEqual({ kind: 'moved', to });
      expect(findStory(item.id)).toEqual({ kind: 'moved', to });
      expect(coveredBy(cover)).toContain(item);
      expect(storyPageModel(cover).covered).toContain(item);
      expect(stories()).not.toContain(item);
      expect(isIndexableStory(item)).toBe(false);
      expect(findablePaths()).not.toContain(`/story/${storyKey(item)}`);
      expect(storiesForEra(item.eraId)).not.toContain(item);
      // Era pages show the covering story only.
      const era = eraPageModel(ERAS.find((e) => e.id === item.eraId)!);
      expect(era.stories.map((s) => s.key)).not.toContain(storyKey(item));
      expect(era.moments.map((m) => m.key)).not.toContain(storyKey(item));
    }
  });
});

describe('story pages: every page is distinct', () => {
  it('gives every story and every era a title no other page has', () => {
    const titles = [
      ...metas.map(({ meta }) => meta.title),
      ...ERAS.map((era) => eraPageMeta(era).title),
    ];
    expect(new Set(titles).size).toBe(titles.length);
    for (const { item, meta } of metas) {
      // The headline, whole or cut on a word, and the full title short enough for a result list.
      expect(searchHeadline(item.title).startsWith(titleHeadline(meta.title)), item.id).toBe(true);
      expect(meta.title.length, item.id).toBeLessThanOrEqual(MAX_TITLE);
      expect(meta.title, item.id).toContain(item.date.slice(0, 4));
      expect(meta.title, item.id).toMatch(/Taylor.* — Long Live$/);
      // A headline that never names her gets her name first, after a sub-confirmed story's label.
      const label = confidenceQualifier(item.confidence);
      if (!namesHer(titleHeadline(meta.title))) {
        expect(meta.title, item.id).toMatch(new RegExp(`^${label ? `${label}: ` : ''}Taylor Swift — `));
      }
    }
  });

  it('names her instead of a pronoun at the start of a headline, and changes nothing else', () => {
    expect(searchHeadline('Her masters get sold again')).toBe('Taylor Swift’s masters get sold again');
    expect(searchHeadline('She trademarks "This Sick Beat"')).toBe('Taylor Swift trademarks "This Sick Beat"');
    expect(searchHeadline("She's Time's 2023 Person of the Year")).toBe("Taylor Swift is Time's 2023 Person of the Year");
    expect(searchHeadline('Shell game')).toBe('Shell game');
    expect(searchHeadline('Here comes the bride')).toBe('Here comes the bride');
    expect(searchHeadline('Gracie Abrams credits her')).toBe('Gracie Abrams credits her');
  });

  it('leaves She’d, She’ll and She’ve alone, for the prefix to name her', () => {
    for (const title of ["She'd do it again", 'She’d do it again', "She'll be there", 'She’ll be there', "She've been", 'She’ve been']) {
      expect(searchHeadline(title)).toBe(title);
    }
  });

  it('reads Her as possessive only when a noun follows, not and/or/to/with/for/at', () => {
    expect(searchHeadline('Her first Vogue cover')).toBe('Taylor Swift’s first Vogue cover');
    for (const word of ['and', 'or', 'to', 'with', 'for', 'at']) {
      expect(searchHeadline(`Her ${word} Travis`)).toBe(`Her ${word} Travis`);
    }
  });

  it('tells her name from another Taylor', () => {
    expect(namesHer('Taylor Swift’s masters')).toBe(true);
    expect(namesHer('and credits Taylor for the idea')).toBe(true);
    expect(namesHer('Taylor’s Toy Story 5 song')).toBe(true);
    expect(namesHer('drawing on Elizabeth Taylor’s 1950 wedding dress')).toBe(false);
    expect(namesHer('Taylor Lautner on set')).toBe(false);
  });

  it('leads a story title with the plain headline and her name', () => {
    const shamrock = metas.find(({ item }) => storyKey(item) === 'shamrock-masters-sale')!;
    expect(shamrock.meta.title).toBe('Taylor Swift’s masters get sold again — this time… (2020) — Long Live');
    expect(shamrock.meta.title.length).toBeLessThanOrEqual(70);
    const gown = metas.find(({ item }) => storyKey(item) === 'wedding-gown-dior-anderson')!;
    expect(gown.meta.title.startsWith('Taylor Swift — The wedding gown')).toBe(true);
    expect(gown.meta.description.startsWith('Taylor Swift, July 3, 2026: ')).toBe(true);
  });

  it('gives every story and every era a description no other page has, of a useful length', () => {
    const descriptions = [
      ...metas.map(({ meta }) => meta.description),
      ...ERAS.map((era) => eraPageMeta(era).description),
    ];
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const { item, meta } of metas) {
      const label = confidenceLabel(item.confidence);
      const lead = [
        namesHer(item.summary.slice(0, 100)) ? '' : 'Taylor Swift',
        item.summary.slice(0, 100).includes(item.date.slice(0, 4)) ? '' : item.dateLabel,
      ].filter(Boolean).join(', ');
      const opening = `${label ? `${label}. ` : ''}${lead ? `${lead}: ` : ''}`;
      expect(meta.description.startsWith(opening), item.id).toBe(true);
      // Every description names her, and says when unless the summary already does.
      expect(meta.description, item.id).toMatch(/Taylor/);
      expect(meta.description.length, item.id).toBeGreaterThanOrEqual(40);
      expect(meta.description.length, item.id).toBeLessThanOrEqual(161);
    }
  });

  it('carries no damaged characters into a title, description, page model or structured data', () => {
    for (const { item, meta } of metas) {
      const model = storyPageModel(item);
      expect(JSON.stringify([meta, model, storyPageJsonLd(model, meta)]), item.id).not.toMatch(
        DAMAGED_TEXT,
      );
    }
  });

  it('uses an established moment’s own photo as its share image when it has a real one, else the site card', () => {
    for (const { item, meta } of metas) {
      expect(meta.path).toBe(`/story/${storyKey(item)}`);
      if (sharesPhoto(item)) {
        expect(meta.ogImage.card, item.id).toBe(false);
        expect(item.images.map((img) => img.url)).toContain(meta.ogImage.url);
        expect(meta.ogImage.url).not.toMatch(/^\/eras\//);
      } else {
        expect(meta.ogImage).toMatchObject({ card: true, url: `/api/og?item=${storyKey(item)}` });
      }
      expect(meta.ogImage.alt.length, item.id).toBeGreaterThan(0);
    }
  });
});

describe('story pages: the floor for indexing', () => {
  it('asks a search engine to index only a sourced story with enough text, and reports the rest', () => {
    const below = stories().filter((item) => !isIndexableStory(item));
    for (const item of below) {
      expect(textLength(item) < MIN_INDEXABLE_TEXT || !item.sources?.length, item.id).toBe(true);
      expect(storyPageMeta(item).indexable).toBe(false);
    }
    for (const item of stories().filter(isIndexableStory)) {
      expect(textLength(item), item.id).toBeGreaterThanOrEqual(MIN_INDEXABLE_TEXT);
      expect(item.sources?.length, item.id).toBeGreaterThan(0);
    }
    // Spec §4.1: the count below the floor is reported, so thin stories are a number someone sees.
    // Written to stdout directly: the runner hides the console of a passing test.
    process.stdout.write(
      `story pages: ${stories().length} stories, ${below.length} below the indexing floor ` +
        `(noindex, out of the sitemap), ${covered.length} covered by another story` +
        (below.length ? `. Below the floor: ${below.map(storyKey).join(', ')}` : '') +
        '\n',
    );
    expect(below.length).toBeLessThan(stories().length / 10);
  });
});

describe('story pages: sitemap', () => {
  const entries = sitemap();
  const urls = entries.map((entry) => entry.url);
  const indexable = stories().filter(isIndexableStory);

  it('lists every era and every indexable story once, and nothing below the floor, covered or renamed', () => {
    expect(findablePaths()).toEqual([
      ...ERAS.map((era) => `/era/${era.id}`),
      '/blank-spaces',
      '/sky',
      ...onThisDayIndexablePaths(),
      '/daily',
      '/songs',
      ...indexableSongPaths(),
      ...indexable.map((item) => `/story/${storyKey(item)}`),
    ]);
    const storyUrls = urls.filter((url) => url.startsWith(`${CANONICAL_ORIGIN}/story/`));
    expect(storyUrls).toHaveLength(indexable.length);
    expect(new Set(urls).size).toBe(urls.length);
    // Eras, indexable stories and the fixed pages: `/`, `/desk`, `/support` (legal pages join when approved).
    expect(urls.length).toBeGreaterThanOrEqual(ERAS.length + indexable.length + 3);
    for (const item of CONTENT) {
      const listed = urls.includes(`${CANONICAL_ORIGIN}/story/${storyKey(item)}`);
      expect(listed, item.id).toBe(isIndexableStory(item));
      if (item.id !== storyKey(item))
        expect(urls).not.toContain(`${CANONICAL_ORIGIN}/story/${item.id}`);
    }
    for (const url of urls) expect(url).not.toMatch(/[?#]/);
  });

  it('dates a story with the day it went live and nothing else, and an era with its newest such day', () => {
    const byPath = new Map(findableEntries().map((entry) => [entry.path, entry.lastModified]));
    for (const item of indexable) {
      expect(byPath.get(`/story/${storyKey(item)}`), item.id).toBe(item.publishedOn);
    }
    expect(indexable.some((item) => item.publishedOn)).toBe(true);
    for (const era of ERAS) {
      const days = storiesForEra(era.id).flatMap((item) =>
        item.publishedOn ? [item.publishedOn] : [],
      );
      expect(newestPublishedOn(era.id)).toBe(days.sort().at(-1));
      expect(byPath.get(`/era/${era.id}`)).toBe(newestPublishedOn(era.id));
    }
    const dated = indexable.find((item) => item.publishedOn)!;
    const entry = entries.find((e) => e.url === `${CANONICAL_ORIGIN}/story/${storyKey(dated)}`)!;
    expect((entry.lastModified as Date).toISOString()).toBe(`${dated.publishedOn}T00:00:00.000Z`);
    const undated = indexable.find((item) => !item.publishedOn)!;
    expect(
      entries.find((e) => e.url === `${CANONICAL_ORIGIN}/story/${storyKey(undated)}`)!.lastModified,
    ).toBeUndefined();
  });
});

describe('story pages: links onward', () => {
  it('links each story to its neighbours in the era by date, and never past either end', () => {
    for (const era of ERAS) {
      const inEra = storiesForEra(era.id);
      expect(inEra.map((item) => item.date)).toEqual(inEra.map((item) => item.date).sort());
      inEra.forEach((item, i) => {
        const model = storyPageModel(item);
        expect(model.previous, item.id).toBe(inEra[i - 1]);
        expect(model.next, item.id).toBe(inEra[i + 1]);
        expect(model.era.id).toBe(era.id);
      });
    }
  });

  it('links related stories as the pages that carry them: never itself, never a covered moment', () => {
    let withRelated = 0;
    for (const item of stories()) {
      const { related, covered: own } = storyPageModel(item);
      if (related.length) withRelated += 1;
      expect(related, item.id).not.toContain(item);
      expect(new Set(related).size).toBe(related.length);
      for (const other of related) {
        expect(coverOf(other), `${item.id} -> ${other.id}`).toBeUndefined();
        expect(own).not.toContain(other);
      }
    }
    expect(withRelated).toBeGreaterThan(300);
    // A pair that named each other as related does not link to itself once folded.
    const cover = CONTENT.find((item) => storyKey(item) === 'prop-wsj-confirm')!;
    expect(storyPageModel(cover).related.map(storyKey)).not.toContain(
      'travis-makes-it-official-on-the-record',
    );
  });

  it('lists every story of an era on its era page, oldest first', () => {
    for (const era of ERAS) {
      const model = eraPageModel(era);
      expect(model.stories.map((s) => s.key)).toEqual(storiesForEra(era.id).map(storyKey));
      for (const moment of model.moments)
        expect(model.stories.map((s) => s.key)).toContain(moment.key);
    }
    expect(ERAS.reduce((n, era) => n + eraPageModel(era).stories.length, 0)).toBe(stories().length);
  });
});

describe('storyPageJsonLd', () => {
  const article = (item: (typeof CONTENT)[number]) => {
    const [story, crumbs] = storyPageJsonLd(storyPageModel(item), storyPageMeta(item))[
      '@graph'
    ] as Record<string, unknown>[];
    return { story: story!, crumbs: crumbs! };
  };

  it('describes an Article by Long Live, on the canonical host, with a three-step breadcrumb', () => {
    const item = stories().find((i) => storyKey(i) === 'prop-wsj-confirm')!;
    const { story, crumbs } = article(item);
    const url = `${CANONICAL_ORIGIN}/story/prop-wsj-confirm`;
    expect(story).toMatchObject({
      '@type': 'Article',
      url,
      headline: item.title,
      author: { '@type': 'Organization', name: 'Long Live' },
      isPartOf: { '@type': 'WebSite', url: `${CANONICAL_ORIGIN}/` },
    });
    expect((crumbs.itemListElement as { item: string }[]).map((c) => c.item)).toEqual([
      `${CANONICAL_ORIGIN}/`,
      `${CANONICAL_ORIGIN}/era/${item.eraId}`,
      url,
    ]);
  });

  it('states a publication date only when the day it went live is on record, never the event’s date', () => {
    for (const item of stories()) {
      const { story } = article(item);
      expect(story.datePublished, item.id).toBe(item.publishedOn);
      expect(story.dateModified, item.id).toBe(item.publishedOn);
      expect('image' in story, item.id).toBe(sharesPhoto(item));
      expect(story['@type']).toBe('Article');
    }
  });
});
