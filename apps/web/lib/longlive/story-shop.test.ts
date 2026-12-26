import { describe, expect, it } from 'vitest';
import { ERAS, isSubConfirmed, type Confidence, type ContentItem } from '@swift2/experience';
import type { MerchItem } from '@swift2/content-enrichment';

import { MERCH_CATALOGUE } from './merch';
import { AMAZON_DISCLOSURE, SHOP_DISCLOSURE, createShopLinkBuilder } from './shop';
import { stories } from './story';
import {
  albumEraOf,
  recordsForEra,
  siteShopLinks,
  storyShopEnabled,
  storyShopSlots,
  type StoryShopSlot,
} from './story-shop';
import { FROZEN_SHELF } from './story-shop.fixture';

const NOW = new Date('2026-12-24T12:00:00Z');
const STORE = 'store.taylorswift.com';

const record = (item: string, extra: Partial<MerchItem> = {}): MerchItem => ({
  brand: 'Taylor Swift Official',
  item,
  retailer: STORE,
  url: `https://${STORE}/products/${item.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  price: '$29.99',
  inStock: true,
  verifiedAt: '2026-12-22T15:57:07.910Z',
  category: 'official-store',
  ...extra,
});

const story = (extra: Partial<ContentItem> = {}): ContentItem =>
  ({
    id: 'midnights-arrives',
    eraId: 'midnights',
    date: '2022-10-21',
    dateLabel: 'October 21, 2022',
    title: 'Midnights arrives',
    summary: 'Thirteen songs written in the middle of the night.',
    body: ['It sold more in a week than any album in years.'],
    tags: ['Music'],
    images: [],
    ...extra,
  }) as ContentItem;

const noIds = createShopLinkBuilder({});
const withAmazon = createShopLinkBuilder({ amazonAssociatesTag: 'longlive-20' });
const slot = (slots: StoryShopSlot[], kind: StoryShopSlot['kind']) =>
  slots.find((found) => found.kind === kind);

describe('the switch', () => {
  it('is off unless STORY_SHOP_ENABLED is exactly "true"', () => {
    for (const value of [undefined, '', 'false', '1', 'TRUE', 'yes']) {
      expect(storyShopEnabled({ STORY_SHOP_ENABLED: value }), String(value)).toBe(false);
    }
    expect(storyShopEnabled({ STORY_SHOP_ENABLED: 'true' })).toBe(true);
  });
});

describe('recordsForEra', () => {
  const shelf = [
    record('Midnights: Mahogany Edition Vinyl'),
    record('Midnights: Moonstone Blue Edition Vinyl', { price: '$27.99' }),
    record('Midnights: Lavender Edition Vinyl', { price: '$9.99', inStock: false }),
    record('Midnights: Moonstone Blue Edition CD (Clean)', { price: '$11.99' }),
    record('Midnights: Moonstone Blue Edition CD', { price: '$12.99' }),
    record('Midnights Vinyl Display Case', { price: '$5.00' }),
    record('Midnights Digital Download', { price: '$4.99' }),
    record('Midnights Cardigan'),
    record('Fearless (Taylor’s Version) Red Vinyl', { price: '$39.99' }),
    record('RED (Taylor’s Version) CD', { price: '$14.99' }),
    record('Lovers Lane Cassette'),
    record('Taylor Swift Vinyl'),
    record('reputation Vinyl'),
  ];

  it('gives one in-stock listing per format, vinyl first, the standard pressing of each', () => {
    expect(recordsForEra('midnights', shelf).map((item) => item.item)).toEqual([
      'Midnights: Moonstone Blue Edition Vinyl',
      'Midnights: Moonstone Blue Edition CD',
    ]);
  });

  it('matches on the start of the name, so a red pressing of Fearless is a Fearless record', () => {
    expect(recordsForEra('fearless', shelf).map((item) => item.item)).toEqual([
      'Fearless (Taylor’s Version) Red Vinyl',
    ]);
    expect(recordsForEra('red', shelf).map((item) => item.item)).toEqual(['RED (Taylor’s Version) CD']);
    expect(recordsForEra('lover', shelf)).toEqual([]);
  });

  it('gives the debut and reputation nothing: a headline cannot tell either name apart', () => {
    expect(recordsForEra('debut', shelf)).toEqual([]);
    expect(recordsForEra('reputation', shelf)).toEqual([]);
  });

  it('never gives one catalogue record to two eras, and only ever in-stock records', () => {
    const claimed = new Map<string, string>();
    for (const { id: eraId } of ERAS) {
      const rows = recordsForEra(eraId, MERCH_CATALOGUE.officialStore);
      expect(rows.length, eraId).toBeLessThanOrEqual(3);
      for (const item of rows) {
        expect(item.inStock, item.item).toBe(true);
        expect(item.item, item.item).toMatch(/vinyl|\bcd\b|cassette/i);
        expect(item.item, item.item).not.toMatch(/case|download/i);
        expect(claimed.get(item.url), item.item).toBeUndefined();
        claimed.set(item.url, eraId);
      }
    }
  });
});

describe('Get the record', () => {
  const official = [
    record('Midnights: Moonstone Blue Edition Vinyl'),
    record('Midnights: Moonstone Blue Edition CD', {
      price: '$12.99',
      verifiedAt: '2026-12-01T00:00:00.000Z',
      altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0EXAMPLE1' },
    }),
  ];
  const slots = (item: ContentItem, links = noIds) => storyShopSlots(item, { official, links, now: NOW });

  it('lists the era’s records on a confirmed music story, direct to the official store', () => {
    const found = slot(slots(story()), 'record')!;
    expect(found.heading).toBe('Get the record');
    expect(found.rows.map((row) => [row.label, row.href, row.paid])).toEqual([
      ['Vinyl', official[0].url, false],
      ['CD', official[1].url, false],
    ]);
    expect(found.disclosures).toEqual(['Long Live is a fan site and earns nothing from these links.']);
  });

  it('prints a price only while its verification is under a week old', () => {
    const [vinyl, cd] = slot(slots(story()), 'record')!.rows;
    expect(vinyl.price).toBe('$29.99');
    expect(cd.price).toBeUndefined();
  });

  it('stays off a story that is not about the music, and off a rumour', () => {
    expect(slots(story({ tags: ['Fashion'] }))).toEqual([]);
    expect(slots(story({ confidence: 'plausible' }))).toEqual([]);
    expect(slots(story({ title: 'A song arrives' }))).toEqual([]);
  });

  // The content model's rule (ContentItem.confidence): no label means a confirmed fact.
  it('reads a story with no confidence as confirmed, and stays off every tier below confirmed', () => {
    expect(story().confidence).toBeUndefined();
    expect(slot(slots(story()), 'record')).toBeDefined();
    const tiers: Record<Confidence, boolean> = {
      official: true,
      confirmed_interview: true,
      reputable_reporting: false,
      strong_fan_consensus: false,
      plausible: false,
      clowning: false,
      disproven: false,
      joke_meme: false,
    };
    for (const [confidence, shown] of Object.entries(tiers) as [Confidence, boolean][]) {
      expect(slots(story({ confidence })).length > 0, confidence).toBe(shown);
    }
  });

  it('keeps the official link direct and pays only on a verified second listing, once an id is set', () => {
    const unpaid = slot(slots(story()), 'record')!.rows[1];
    expect(unpaid.alt).toEqual({ href: 'https://www.amazon.com/dp/B0EXAMPLE1', retailer: 'amazon.com', paid: false });

    const found = slot(slots(story(), withAmazon), 'record')!;
    const paid = found.rows[1];
    expect(paid.href).toBe(official[1].url);
    expect(paid.paid).toBe(false);
    expect(paid.alt?.paid).toBe(true);
    const twin = new URL(paid.alt!.href);
    expect(twin.searchParams.get('tag')).toBe('longlive-20');
    expect(twin.searchParams.get('ascsubtag')).toBe('midnights.midnights-arrives');
    expect(found.disclosures).toEqual([SHOP_DISCLOSURE, AMAZON_DISCLOSURE]);
  });
});

describe('Shop the look', () => {
  const checked = '2026-12-22T15:57:07.910Z';
  const look = story({
    tags: ['Fashion'],
    products: [
      { brand: 'Etro', item: 'Paisley dress', retailer: 'etro.com', url: 'https://etro.com/p/1', price: '$1,950', verifiedAt: checked },
      {
        brand: 'Mac Duggal',
        item: 'Sequin gown',
        retailer: 'amazon.com',
        url: 'https://www.amazon.com/dp/B0EXAMPLE2',
        price: '$398',
        verifiedAt: checked,
        isAlternative: true,
        altNote: 'The original was custom.',
      },
      { brand: 'Gone', item: 'Sold-out bag', retailer: 'gone.com', url: 'https://gone.com/p/2', inStock: false },
    ],
  });
  const slots = (links = noIds) => storyShopSlots(look, { official: [], links, now: NOW });

  it('lists the pieces still for sale and says when one is not the exact piece', () => {
    const found = slot(slots(), 'look')!;
    expect(found.rows.map((row) => [row.label, row.name, row.href, row.price, row.paid])).toEqual([
      ['Etro', 'Paisley dress', 'https://etro.com/p/1', '$1,950', false],
      ['Mac Duggal', 'Sequin gown', 'https://www.amazon.com/dp/B0EXAMPLE2', '$398', false],
    ]);
    expect(found.rows[1].note).toBe('Similar style, not the exact piece. The original was custom.');
    expect(found.disclosures).toEqual(['Long Live is a fan site and earns nothing from these links.']);
  });

  it('discloses a paid link, names Amazon, and drops the stored price', () => {
    const found = slot(slots(withAmazon), 'look')!;
    const [direct, amazon] = found.rows;
    expect(direct.paid).toBe(false);
    expect(direct.price).toBe('$1,950');
    expect(amazon.paid).toBe(true);
    expect(amazon.price).toBeUndefined();
    expect(new URL(amazon.href).searchParams.get('tag')).toBe('longlive-20');
    expect(found.disclosures).toEqual([SHOP_DISCLOSURE, AMAZON_DISCLOSURE]);
  });

  it('prints a price only while its check is under a week old', () => {
    const [etro, gown] = look.products!;
    const aged = { ...look, products: [{ ...etro, verifiedAt: '2026-09-13T19:02:13.189Z' }, { ...gown, verifiedAt: undefined }] };
    const rows = slot(storyShopSlots(aged, { official: [], links: noIds, now: NOW }), 'look')!.rows;
    expect(rows.map((row) => row.price)).toEqual([undefined, undefined]);
  });

  it('stays off a rumour', () => {
    const rumoured = { ...look, confidence: 'plausible' as const };
    expect(storyShopSlots(rumoured, { official: [], links: noIds, now: NOW })).toEqual([]);
  });

  it('has no slot when every piece is sold out', () => {
    const soldOut = story({ tags: ['Fashion'], products: look.products!.slice(2) });
    expect(storyShopSlots(soldOut, { official: [], links: noIds, now: NOW })).toEqual([]);
  });
});

describe('over the real vault and catalogue', () => {
  const official = MERCH_CATALOGUE.officialStore;
  const all = stories().map((item) => ({ item, slots: storyShopSlots(item, { official, links: noIds, now: NOW }) }));

  // Counted against the frozen shelf: what the live store has in stock today must not decide a build.
  it('gives real stories the record when the shelf holds it', () => {
    const offered = stories().filter((item) =>
      slot(storyShopSlots(item, { official: FROZEN_SHELF, links: noIds, now: NOW }), 'record'),
    );
    expect(offered.length).toBeGreaterThan(0);
  });

  it('with no id set, links every row to the stored address and pays on none', () => {
    for (const { item, slots } of all) {
      for (const found of slots) {
        expect(found.disclosures, item.id).toEqual([
          'Long Live is a fan site and earns nothing from these links.',
        ]);
        for (const row of found.rows) {
          expect(row.paid || row.alt?.paid, row.name).toBeFalsy();
          expect(row.href, row.name).toMatch(/^https:\/\//);
        }
      }
    }
  });

  it('never sells beside a rumour, and never puts the record on a story that is not about the music', () => {
    for (const { item, slots } of all) {
      if (item.confidence && isSubConfirmed(item.confidence)) expect(slots, item.id).toEqual([]);
      if (!slot(slots, 'record')) continue;
      expect(item.tags, item.id).toContain('Music');
      expect(albumEraOf(item), item.id).toBeDefined();
    }
  });

  it('reads the site’s ids from the environment, and none means direct links', () => {
    const listing = { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0EXAMPLE3' };
    const context = { eraId: 'midnights', momentId: 'm' };
    expect(siteShopLinks({}).isAffiliate(listing, context)).toBe(false);
    expect(siteShopLinks({ NEXT_PUBLIC_AMAZON_ASSOCIATES_TAG: 'longlive-20' }).isAffiliate(listing, context)).toBe(true);
  });
});
