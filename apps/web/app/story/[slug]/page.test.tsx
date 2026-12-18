import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { hasDisplayablePhoto, isSubConfirmed } from '@swift2/experience';
import { outletLabel } from '@swift2/shared';

import { StoryPage } from '@/components/findable/StoryPage';
import { CONTENT } from '@/lib/longlive/content';
import {
  coverOf,
  isIndexableStory,
  stories,
  storyKey,
  storyNames,
  storyPageModel,
} from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
  generateViewport,
} from './page';

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const text = (value: string) => renderToStaticMarkup(<>{value}</>);
const bySlug = (slug: string) => CONTENT.find((item) => storyKey(item) === slug)!;
type Item = (typeof CONTENT)[number];

/** The whole page as the server sends it: static markup, no client runtime. */
function pageHtml(item: Item): string {
  return renderToStaticMarkup(
    <TestHostProvider>
      <StoryPage model={storyPageModel(item)} />
    </TestHostProvider>,
  );
}

const DAMAGED_TEXT = /\uFFFD|\u00E2\u20AC|\u00C3[\u0080-\u00BF]/;
const headingLevels = (html: string) =>
  [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
const pick = (test: (item: Item) => unknown, label: string) => {
  const item = stories().find(test);
  if (!item) throw new Error(`the vault has no ${label} story to test with`);
  return item;
};

const cover = bySlug('prop-wsj-confirm');
const coveredMoment = bySlug('travis-makes-it-official-on-the-record');
const rumoured = pick((i) => i.confidence && isSubConfirmed(i.confidence), 'sub-confirmed');
const withRumors = pick((i) => i.rumors?.length, 'rumour-carrying');
const withVideo = pick((i) => i.video, 'video');
const noPhoto = pick((i) => !hasDisplayablePhoto(i), 'photo-less');
const thin = pick((i) => !isIndexableStory(i), 'below-the-floor');

describe('/story/[slug] routing', () => {
  it('knows every name a story has had, and 404s everything else at the router', () => {
    expect(generateStaticParams()).toEqual(storyNames().map((slug) => ({ slug })));
    expect(generateStaticParams().length).toBeGreaterThanOrEqual(CONTENT.length * 2);
    expect(dynamicParams).toBe(false);
  });

  it('throws the not-found signal for a name no story ever had', async () => {
    await expect(Page(params('no-such-story'))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it('answers an old id with a permanent redirect to the slug', async () => {
    expect(cover.id).not.toBe(storyKey(cover));
    await expect(Page(params(cover.id))).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;replace;\/story\/prop-wsj-confirm;308;/),
    });
  });

  it('answers a covered moment, by slug or id, with a permanent redirect to its section of the covering story', async () => {
    expect(coverOf(coveredMoment)).toBe(cover);
    const to =
      /^NEXT_REDIRECT;replace;\/story\/prop-wsj-confirm#travis-makes-it-official-on-the-record;308;/;
    await expect(Page(params(storyKey(coveredMoment)))).rejects.toMatchObject({
      digest: expect.stringMatching(to),
    });
    await expect(Page(params(coveredMoment.id))).rejects.toMatchObject({
      digest: expect.stringMatching(to),
    });
    expect(await generateMetadata(params(coveredMoment.id))).toEqual({});
  });

  it('renders the JSON-LD with the request nonce, then the page', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('prop-wsj-confirm'))}</TestHostProvider>,
    );
    const open = '<script nonce="test-nonce" type="application/ld+json">';
    expect(html).toContain(open);
    const json = JSON.parse(
      html.slice(html.indexOf(open) + open.length, html.indexOf('</script>')),
    );
    expect(json['@graph'][0]).toMatchObject({
      '@type': 'Article',
      url: 'https://www.longlivets.com/story/prop-wsj-confirm',
    });
    expect(html).toContain('<h1');
  });
});

describe('/story/[slug] metadata', () => {
  it('sets a self-referencing canonical, og:url and an article card', async () => {
    const meta = await generateMetadata(params('prop-wsj-confirm'));
    expect(meta.alternates?.canonical).toBe('/story/prop-wsj-confirm');
    expect(meta.openGraph).toMatchObject({
      url: '/story/prop-wsj-confirm',
      type: 'article',
      title: cover.title,
      siteName: 'Long Live',
    });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: cover.title });
    expect(String(meta.title)).toContain(cover.title);
    // The summary already says when ("In a Nov. 20, 2023 WSJ…"), so the date is not said twice.
    expect(meta.description).toContain(cover.date.slice(0, 4));
    expect(meta.description).not.toContain(cover.dateLabel);
    expect(meta.robots).toBeUndefined();
  });

  it('gives the site card its size, and a photo no size it cannot know', async () => {
    const card = await generateMetadata(params(storyKey(noPhoto)));
    expect(card.openGraph?.images).toEqual([
      {
        url: `/api/og?item=${storyKey(noPhoto)}`,
        width: 1200,
        height: 630,
        alt: expect.stringContaining(noPhoto.title),
      },
    ]);
    expect(card.twitter?.images).toEqual(card.openGraph?.images);
    const photo = pick(
      (i) => i.images[0]?.kind === 'primary' && /^https:/.test(i.images[0].url),
      'photo',
    );
    expect((await generateMetadata(params(storyKey(photo)))).openGraph?.images).toEqual([
      { url: photo.images[0]!.url, alt: expect.any(String) },
    ]);
  });

  it('asks for a thin story to be left out of the index, but its links followed', async () => {
    expect((await generateMetadata(params(storyKey(thin)))).robots).toEqual({
      index: false,
      follow: true,
    });
    expect((await generateMetadata(params(storyKey(thin)))).alternates?.canonical).toBe(
      `/story/${storyKey(thin)}`,
    );
  });

  it('returns no metadata for an unknown name, and colours the browser chrome with the era', async () => {
    expect(await generateMetadata(params('no-such-story'))).toEqual({});
    expect(await generateViewport(params('no-such-story'))).toEqual({});
    expect(await generateViewport(params('prop-wsj-confirm'))).toEqual({
      themeColor: storyPageModel(cover).era.theme.bg,
      colorScheme: 'dark',
    });
  });
});

describe('/story/[slug] markup', () => {
  it('shows the headline once, the date, the era, the byline, the summary and the whole body', () => {
    const html = pageHtml(cover);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain(`>${text(cover.title)}</h1>`);
    expect(html).toContain(`<time dateTime="${cover.date}">${text(cover.dateLabel)}</time>`);
    expect(html).toContain(`href="/era/${cover.eraId}"`);
    expect(html).toMatch(/href="\/desk#[a-z]+"/);
    expect(html).toContain(text(cover.summary));
    for (const para of cover.body) expect(html).toContain(text(para));
  });

  it('lists every source as a link to its publisher', () => {
    const html = pageHtml(cover);
    for (const source of cover.sources!) {
      expect(html).toContain(`href="${text(source.url)}"`);
      expect(html).toContain(`>${text(outletLabel(source))}</a>`);
    }
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('prints the moments it covers in full under "More from this story", each at its own anchor', () => {
    const html = pageHtml(cover);
    const more = html.slice(html.indexOf('More from this story'));
    expect(more).toContain(`id="${storyKey(coveredMoment)}"`);
    expect(more).toContain(text(coveredMoment.title));
    expect(more).toContain(text(coveredMoment.summary));
    for (const para of coveredMoment.body) expect(more).toContain(text(para));
    for (const source of coveredMoment.sources!)
      expect(more).toContain(`href="${text(source.url)}"`);
    expect(pageHtml(rumoured)).not.toContain('More from this story');
  });

  it('opens the same moment in the experience, and links to its neighbours, its era and home', () => {
    const html = pageHtml(cover);
    const { previous, next } = storyPageModel(cover);
    expect(html).toContain('href="/?item=prop-wsj-confirm"');
    expect(html).toContain(`href="/story/${storyKey(previous!)}"`);
    expect(html).toContain(`href="/story/${storyKey(next!)}"`);
    expect(html).toContain('href="/"');
    for (const other of storyPageModel(cover).related)
      expect(html).toContain(`href="/story/${storyKey(other)}"`);
    expect(html).not.toMatch(/href="\/\?item=vault-/);
  });

  it('labels a sub-confirmed story before any of its media, naming the first source’s outlet', () => {
    const html = pageHtml(rumoured);
    const label =
      rumoured.confidence === 'disproven'
        ? 'Debunked'
        : rumoured.confidence === 'reputable_reporting'
          ? 'Reported — not confirmed'
          : 'Rumor — unconfirmed';
    expect(html).toContain(label);
    expect(html).toMatch(/· per /);
    const chip = html.indexOf(label);
    for (const marker of ['<figure', '<img']) {
      const at = html.indexOf(marker, html.indexOf('</h1>'));
      if (at !== -1) expect(chip).toBeLessThan(at);
    }
  });

  it('keeps what is rumoured apart from what is confirmed', () => {
    const html = pageHtml(withRumors);
    expect(html).toContain('What’s confirmed');
    expect(html).toContain('What&#x27;s rumored');
    expect(html.indexOf('What’s confirmed')).toBeLessThan(html.indexOf('What&#x27;s rumored'));
    for (const rumor of withRumors.rumors!) expect(html).toContain(text(rumor.claim));
    expect(pageHtml(cover)).not.toContain('What’s confirmed');
  });

  it('shows the official video as a click-to-play poster: no player loads with the page', () => {
    const html = pageHtml(withVideo);
    expect(html).toContain(`i.ytimg.com/vi/${withVideo.video!.youtubeId}/`);
    expect(html).not.toContain('<iframe');
    expect(html).toMatch(/<button[^>]*aria-label="Play /);
  });

  it('shows its own photos with alt text and credit, and no photo block when it has only the era’s artwork', () => {
    // Every photo-less story today carries a video, so the only picture left is that video's poster.
    const bare = pageHtml(noPhoto);
    const pictures = [
      ...bare.slice(bare.indexOf('<main'), bare.indexOf('</main>')).matchAll(/<img[^>]*>/g),
    ];
    for (const [img] of pictures) expect(img).toContain('i.ytimg.com/vi/');
    expect(pictures.length).toBe(noPhoto.video ? 1 : 0);
    const photo = pick(
      (i) => i.images.some((img) => img.credit && /^https:/.test(img.url)) && !i.video,
      'credited photo',
    );
    const html = pageHtml(photo);
    const main = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
    const images = [...main.matchAll(/<img[^>]*>/g)].map((m) => m[0]);
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) expect(img).toMatch(/alt="[^"]+"/);
    expect(main).toContain('Credit: ');
    expect(main).not.toContain('/eras/');
  });

  it('keeps headings in order, the skip link first and the fan-site disclaimer, on every kind of story', () => {
    for (const item of [cover, rumoured, withRumors, withVideo, noPhoto, thin]) {
      const html = pageHtml(item);
      const levels = headingLevels(html);
      expect(levels[0], item.id).toBe(1);
      levels.forEach((level, i) => {
        if (i > 0)
          expect(
            level - levels[i - 1]!,
            `${item.id}: h${levels[i - 1]} then h${level}`,
          ).toBeLessThanOrEqual(1);
      });
      expect(html.indexOf('href="#main-content"'), item.id).toBeLessThan(html.indexOf('<header'));
      expect(html).toContain('id="main-content"');
      expect(html, item.id).toMatch(/not affiliated|unofficial/i);
    }
  });

  it('renders every story: one headline, its date, no damaged characters, no link to a name that redirects', () => {
    const live = new Set(stories().map(storyKey));
    for (const item of stories()) {
      const html = pageHtml(item);
      expect(html.match(/<h1[\s>]/g), item.id).toHaveLength(1);
      expect(html, item.id).toContain(`<time dateTime="${item.date}">`);
      expect(html, item.id).not.toMatch(DAMAGED_TEXT);
      for (const [, slug] of html.matchAll(/href="\/story\/([^"#]+)"/g))
        expect(live.has(slug!), `${item.id} -> ${slug}`).toBe(true);
    }
  });
});
