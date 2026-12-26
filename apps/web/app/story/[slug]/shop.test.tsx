import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { ContentItem } from '@swift2/experience';

import { StoryShop } from '@/components/findable/StoryShop';
import { AMAZON_DISCLOSURE, SHOP_DISCLOSURE, createShopLinkBuilder } from '@/lib/longlive/shop';
import { stories, storyKey } from '@/lib/longlive/story';
import { storyShopSlots } from '@/lib/longlive/story-shop';
import { FROZEN_SHELF } from '@/lib/longlive/story-shop.fixture';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));
// The page reads a frozen shelf, not the live catalogue: today's stock must not decide a build.
vi.mock('@/lib/longlive/merch', async (importOriginal) => {
  const merch = await importOriginal<typeof import('@/lib/longlive/merch')>();
  const { FROZEN_SHELF: officialStore } = await import('@/lib/longlive/story-shop.fixture');
  return { ...merch, MERCH_CATALOGUE: { ...merch.MERCH_CATALOGUE, officialStore } };
});

import Page from './page';

// The shop slots on a story page (docs/specs/2026-12-24-affiliate.md): absent until the switch is
// on, then plain links with who earns from them said first.

const slotsOf = (item: ContentItem) => storyShopSlots(item, { official: FROZEN_SHELF });
const pick = (what: string, wanted: (story: ContentItem) => boolean | undefined) => {
  const item = stories().find(wanted);
  if (!item) throw new Error(`the vault has no story with ${what} to test with`);
  return item;
};
const withRecord = pick('a record slot', (story) => slotsOf(story).some((slot) => slot.kind === 'record'));
// In stock or not: with the switch off the page must not care.
const withProducts = pick('products', (story) => (story.products?.length ?? 0) > 0);

async function pageHtml(item: ReturnType<typeof stories>[number]): Promise<string> {
  const page = await Page({ params: Promise.resolve({ slug: storyKey(item) }) });
  return renderToStaticMarkup(<TestHostProvider>{page}</TestHostProvider>);
}
const slotHtml = (html: string, kind: string) =>
  html.match(new RegExp(`<section[^>]*data-story-shop="${kind}"[\\s\\S]*?</section>`))?.[0];

afterEach(() => vi.unstubAllEnvs());

describe('story shop slots', () => {
  it('are not on the page while the switch is off, whatever ids are set', async () => {
    vi.stubEnv('NEXT_PUBLIC_AMAZON_ASSOCIATES_TAG', 'longlive-20');
    for (const item of [withRecord, withProducts]) {
      const html = await pageHtml(item);
      expect(html, storyKey(item)).not.toContain('data-story-shop');
      expect(html).not.toContain('tag=longlive-20');
      expect(html).not.toContain(SHOP_DISCLOSURE);
    }
  });

  it('print the era’s record as plain direct links, with who earns said before the first link', async () => {
    vi.stubEnv('STORY_SHOP_ENABLED', 'true');
    const section = slotHtml(await pageHtml(withRecord), 'record')!;
    expect(section).toContain('>Get the record</h2>');
    const rows = slotsOf(withRecord).find((slot) => slot.kind === 'record')!.rows;
    for (const row of rows) {
      expect(row.href).toMatch(/^https:\/\/store\.taylorswift\.com\/products\//);
      expect(section).toContain(`href="${row.href}"`);
    }
    const said = section.indexOf('Long Live is a fan site and earns nothing from these links.');
    expect(said).toBeGreaterThan(-1);
    expect(said).toBeLessThan(section.indexOf('<a '));
    for (const link of section.match(/<a [^>]*>/g)!) {
      expect(link).toContain('rel="nofollow sponsored noopener noreferrer"');
      expect(link).toContain('target="_blank"');
    }
    // Nothing from a shop loads on the page: no picture, no script, no frame.
    expect(section).not.toMatch(/<img|<script|<iframe/);
    expect(section).not.toContain(SHOP_DISCLOSURE);
  });

  it('keep the page’s headings in order', async () => {
    vi.stubEnv('STORY_SHOP_ENABLED', 'true');
    const html = await pageHtml(withRecord);
    const levels = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    expect(levels[0]).toBe(1);
    levels.reduce((previous, level) => {
      expect(level - previous).toBeLessThanOrEqual(1);
      return level;
    });
  });

  it('disclose a paid link before the links once an id is set', () => {
    const look = {
      ...withProducts,
      confidence: undefined,
      products: [{ brand: 'Mac Duggal', item: 'Sequin gown', retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0EXAMPLE2' }],
    };
    const links = createShopLinkBuilder({ amazonAssociatesTag: 'longlive-20' });
    const html = renderToStaticMarkup(<StoryShop slots={storyShopSlots(look, { official: [], links })} />);
    const section = slotHtml(html, 'look')!;
    expect(section).toContain('>Shop the look</h2>');
    expect(section).toContain('tag=longlive-20');
    for (const line of [SHOP_DISCLOSURE, AMAZON_DISCLOSURE]) {
      expect(section.indexOf(line)).toBeGreaterThan(-1);
      expect(section.indexOf(line)).toBeLessThan(section.indexOf('<a '));
    }
    expect(section).not.toContain('earns nothing');
  });
});
