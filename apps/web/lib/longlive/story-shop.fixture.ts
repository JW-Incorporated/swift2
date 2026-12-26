import type { MerchItem } from '@swift2/content-enrichment';

/**
 * A frozen copy of the official store's shelf for the story-shop tests: one record per album, under
 * the names the store used on 2026-12-24, all in stock. The live catalogue is rewritten twice a day
 * by `merch-official-sync`; a test that needs a record to be there reads this shelf instead, so a
 * sold-out pressing can never turn a build red.
 */
export const FROZEN_NOW = new Date('2026-12-24T12:00:00Z');

const NAMES = [
  'Fearless (Taylor’s Version) vinyl',
  'Speak Now (Taylor’s Version) 3LP Orchid Marbled Vinyl',
  'RED (Taylor’s Version) Red Vinyl',
  '1989 (Taylor’s Version) Vinyl',
  // No story may ever be offered this one: reputation has no shelf (story-shop.ts).
  'reputation Vinyl',
  'Lover Vinyl',
  'the “in the trees” Edition Deluxe Vinyl',
  'evermore album deluxe edition vinyl',
  'Midnights: Blood Moon Edition Vinyl',
  'The Tortured Poets Department Vinyl + Bonus Track "The Manuscript"',
  'The Life of a Showgirl: Sweat and Vanilla Perfume Cassette',
];

export const FROZEN_SHELF: MerchItem[] = NAMES.map((item, index) => ({
  brand: 'Taylor Swift Official',
  item,
  retailer: 'store.taylorswift.com',
  url: `https://store.taylorswift.com/products/frozen-shelf-${index + 1}`,
  price: '$29.99',
  inStock: true,
  verifiedAt: '2026-12-22T15:57:07.910Z',
  category: 'official-store',
}));
