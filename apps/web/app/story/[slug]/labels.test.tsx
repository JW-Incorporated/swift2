import type { Metadata } from 'next';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ERAS, confidenceLabel, confidenceQualifier, type ContentItem } from '@swift2/experience';

import { EraPage } from '@/components/findable/EraPage';
import { EraStories } from '@/components/findable/EraStories';
import { StoryPage } from '@/components/findable/StoryPage';
import { CONTENT } from '@/lib/longlive/content';
import { eraPageModel } from '@/lib/longlive/findable';
import { ogCardLayout } from '@/lib/longlive/og-card';
import { resolveShareTarget } from '@/lib/longlive/share-target';
import {
  coverOf,
  stories,
  storyKey,
  storyPageJsonLd,
  storyPageMeta,
  storyPageModel,
} from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import { generateMetadata } from './page';

// A story below the confirmed tier must say so wherever its headline is printed, not only on its
// own page under its chip: a result list, a shared link and a list row are all read without the
// page (docs/decisions.md 2026-07-19). These tests walk every such story in the vault and every
// place a headline is printed, so a new story, or a new place, cannot go out unlabelled.

const text = (value: string) => renderToStaticMarkup(<>{value}</>);
const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<TestHostProvider>{node}</TestHostProvider>);
const storyHtml = (model: ReturnType<typeof storyPageModel>) => render(<StoryPage model={model} />);
const metadataOf = (item: ContentItem) =>
  generateMetadata({ params: Promise.resolve({ slug: storyKey(item) }) });
const first = (images: unknown) => (images as { url: string; alt: string; width?: number }[])[0]!;

const SUB_CONFIRMED = CONTENT.filter((item) => confidenceQualifier(item.confidence));
const CONFIRMED = stories().filter((item) => !confidenceQualifier(item.confidence));
const MARKED = /^(Unconfirmed|Debunked): /;
const LABELLED = /^(Reported — not confirmed|Rumor — unconfirmed|Debunked|Joke \/ meme)/;

/**
 * Every place `html` prints `title` away from the story's own page, and is missing the qualifier.
 * A headline there sits in a list row or in a card that is one link; the qualifier must sit in
 * the same row or card.
 */
function unlabelled(html: string, title: string, qualifier: string): string[] {
  const needle = text(title);
  const missing: string[] = [];
  for (let at = html.indexOf(needle); at !== -1; at = html.indexOf(needle, at + 1)) {
    const inRow = html.lastIndexOf('<li', at) > html.lastIndexOf('</li>', at);
    const start = html.lastIndexOf(inRow ? '<li' : '<a ', at);
    const end = html.indexOf(inRow ? '</li>' : '</a>', at);
    const block = start === -1 || end === -1 ? '' : html.slice(start, end);
    if (!block.includes(`data-qualifier="${qualifier}"`)) {
      missing.push(html.slice(Math.max(0, at - 80), at + needle.length + 20));
    }
  }
  return missing;
}

describe('a sub-confirmed story is labelled wherever its headline is printed', () => {
  it('has such stories in the vault to check, each with a page or a covering page', () => {
    expect(SUB_CONFIRMED.length).toBeGreaterThan(0);
    process.stdout.write(
      `sub-confirmed stories checked: ${SUB_CONFIRMED.map((item) => `${storyKey(item)} (${item.confidence})`).join(', ')}\n`,
    );
  });

  it('says so first in the title, the description and every preview line of its page', async () => {
    for (const item of SUB_CONFIRMED.filter((i) => !coverOf(i))) {
      const qualifier = confidenceQualifier(item.confidence)!;
      const label = confidenceLabel(item.confidence)!;
      const meta = (await metadataOf(item)) as Metadata & {
        openGraph: { title: string; description: string; images: unknown };
        twitter: { title: string; description: string; images: unknown };
      };
      for (const title of [meta.title, meta.openGraph.title, meta.twitter.title]) {
        expect(title, storyKey(item)).toMatch(new RegExp(`^${qualifier}: `));
        expect(title).toContain(item.title);
      }
      for (const description of [
        meta.description,
        meta.openGraph.description,
        meta.twitter.description,
      ]) {
        expect(description!.startsWith(`${label}. `), storyKey(item)).toBe(true);
        expect(description!.length).toBeLessThanOrEqual(161);
      }
    }
  });

  it('is shared as the card that carries the label, never as its photo', async () => {
    for (const item of SUB_CONFIRMED.filter((i) => !coverOf(i))) {
      const label = confidenceLabel(item.confidence)!;
      const meta = await metadataOf(item);
      for (const images of [meta.openGraph?.images, meta.twitter?.images]) {
        const image = first(images);
        expect(image.url, storyKey(item)).toBe(`/api/og?item=${storyKey(item)}`);
        expect(image.width).toBe(1200);
        expect(image.alt).toContain(label);
      }
      expect(storyPageMeta(item).ogImage.card).toBe(true);
      // The picture the address above renders: the label is on it, and the headline still fits.
      const card = resolveShareTarget({ item: storyKey(item) })!.card;
      expect(card.stamp).toBe(label);
      expect(ogCardLayout(card).titleSize).toBeLessThanOrEqual(110);
    }
  });

  it('says so in its structured data, and offers no photo there', () => {
    for (const item of SUB_CONFIRMED.filter((i) => !coverOf(i))) {
      const data = storyPageJsonLd(storyPageModel(item), storyPageMeta(item)) as {
        '@graph': [Record<string, string>, { itemListElement: { name: string }[] }];
      };
      const [article, crumbs] = data['@graph'];
      expect(article.headline, storyKey(item)).toMatch(MARKED);
      expect(article.description!.startsWith(`${confidenceLabel(item.confidence)}. `)).toBe(true);
      expect(article.image).toBeUndefined();
      expect(crumbs.itemListElement.at(-1)!.name).toMatch(MARKED);
    }
  });

  it('is labelled the same way in the preview of a `?item=` link, by any of its names', () => {
    for (const item of SUB_CONFIRMED) {
      const label = confidenceLabel(item.confidence)!;
      for (const name of [storyKey(item), item.id, ...(item.aliases ?? [])]) {
        const target = resolveShareTarget({ item: name })!;
        expect(target.title, name).toMatch(MARKED);
        expect(target.description.startsWith(`${label}. `), name).toBe(true);
        expect(target.card.stamp).toBe(label);
        expect(target.imageAlt).toContain(label);
      }
    }
  });

  it('leaves an established story unmarked, with its own photo where it has one', async () => {
    expect(CONFIRMED.length).toBeGreaterThan(800);
    for (const item of CONFIRMED) {
      const meta = storyPageMeta(item);
      expect(meta.title, storyKey(item)).not.toMatch(MARKED);
      expect(meta.headline).toBe(item.title);
      expect(meta.description).not.toMatch(LABELLED);
      expect(resolveShareTarget({ item: storyKey(item) })!.card.stamp).toBeUndefined();
    }
    expect(CONFIRMED.some((item) => !storyPageMeta(item).ogImage.card)).toBe(true);
  });

  it('wears its chip on its own page, straight after the headline and before any picture', () => {
    for (const item of SUB_CONFIRMED) {
      const html = storyHtml(storyPageModel(coverOf(item) ?? item));
      const heading = html.indexOf(`>${text(item.title)}</h`);
      expect(heading, storyKey(item)).toBeGreaterThan(-1);
      const chip = html.indexOf(`aria-label="${text(confidenceLabel(item.confidence)!)}`, heading);
      expect(chip, storyKey(item)).toBeGreaterThan(heading);
      for (const picture of ['<figure', '<img']) {
        const at = html.indexOf(picture, heading);
        if (at !== -1) expect(chip).toBeLessThan(at);
      }
    }
  });

  it('carries the qualifier on every other page that prints its headline', () => {
    const pages: [name: string, html: string][] = [
      ...ERAS.map((era): [string, string] => [
        `/era/${era.id}`,
        render(<EraPage model={eraPageModel(era)} />),
      ]),
      ...stories().map((item): [string, string] => [
        `/story/${storyKey(item)}`,
        storyHtml(storyPageModel(item)),
      ]),
    ];
    let printed = 0;
    for (const item of SUB_CONFIRMED) {
      const own = `/story/${storyKey(coverOf(item) ?? item)}`;
      for (const [name, html] of pages) {
        if (name === own || !html.includes(text(item.title))) continue;
        printed += 1;
        expect(unlabelled(html, item.title, confidenceQualifier(item.confidence)!), name).toEqual(
          [],
        );
      }
    }
    // Each has at least its era page and a neighbour or two.
    expect(printed).toBeGreaterThanOrEqual(SUB_CONFIRMED.length * 2);
  });

  // The vault decides which places a real story happens to appear in. This puts one in all of
  // them, as an unconfirmed story and as a debunked one, so no place depends on today's content.
  it('carries the qualifier in every place a headline can be printed: list, cards, related', () => {
    const host = stories().find((item) => storyPageModel(item).previous)!;
    for (const confidence of ['plausible', 'disproven'] as const) {
      const rumour: ContentItem = { ...SUB_CONFIRMED[0]!, confidence, title: 'A claim on test' };
      const qualifier = confidenceQualifier(confidence)!;
      const page = storyHtml({
        ...storyPageModel(host),
        previous: rumour,
        next: rumour,
        related: [rumour],
      });
      expect(page.split(text(rumour.title)).length - 1).toBe(3);
      expect(unlabelled(page, rumour.title, qualifier)).toEqual([]);

      const era = ERAS[0]!;
      const row = { key: 'a-claim', date: '2026-01-01', dateLabel: 'January 1, 2026' };
      const list = render(
        <EraStories
          era={era}
          stories={[
            { ...row, title: rumour.title, qualifier },
            { ...row, key: 'a-fact', title: 'A fact on test' },
          ]}
        />,
      );
      expect(unlabelled(list, rumour.title, qualifier)).toEqual([]);
      expect(unlabelled(list, 'A fact on test', qualifier)).toHaveLength(1);
      expect(list.split('data-qualifier=').length - 1).toBe(1);
    }
  });
});
