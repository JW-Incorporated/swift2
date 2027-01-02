import { getEra, isSubConfirmed, type ContentItem, type EraId, type Product } from '@swift2/experience';
import type { MerchItem } from '@swift2/content-enrichment';
import { AMAZON_DISCLOSURE, SHOP_DISCLOSURE, createShopLinkBuilder, type ShopLinkContext } from './shop';
import { albumEraOf, straight } from './story-shop-album';

export { albumEraOf };

// The shop slots a story page can carry (docs/specs/2026-12-24-affiliate.md): "Get the record" on a
// music story, fed by the official-store catalogue the merch engine keeps current, and "Shop the
// look" for the products the reader already shows on the same moment. Switched off by default.
// Every href goes through the one affiliate seam (`shop.ts`), so nothing here stores a paid link.

/** Off unless `STORY_SHOP_ENABLED` is exactly `true`. */
export function storyShopEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.STORY_SHOP_ENABLED === 'true';
}

export type ShopLinks = Pick<
  ReturnType<typeof createShopLinkBuilder>,
  'buildUrl' | 'isAffiliate' | 'isAmazonAffiliate'
>;

/** The site's own ids, read per call: with none set every link is the plain retailer URL. */
export function siteShopLinks(env: Record<string, string | undefined> = process.env): ShopLinks {
  return createShopLinkBuilder({
    awinId: env.NEXT_PUBLIC_AWIN_ID,
    amazonAssociatesTag: env.NEXT_PUBLIC_AMAZON_ASSOCIATES_TAG,
  });
}

export interface StoryShopLink {
  href: string;
  retailer: string;
  /** True when the link earns Long Live a commission: the slot must then print the disclosure. */
  paid: boolean;
}

export interface StoryShopRow extends StoryShopLink {
  key: string;
  /** The line above the name: the format of a record, the brand of a piece. */
  label: string;
  name: string;
  /** Absent when it is not fresh enough to print, or the link is an Amazon affiliate link. */
  price?: string;
  /** Why a piece is not the exact one she wore. Never dropped: a close match must not pass as hers. */
  note?: string;
  /** A second, separately verified place to buy the same record. */
  alt?: StoryShopLink;
}

export interface StoryShopSlot {
  kind: 'record' | 'look';
  heading: string;
  intro: string;
  /** Printed before the links, never after them. */
  disclosures: string[];
  rows: StoryShopRow[];
}

const FORMATS = [
  { label: 'Vinyl', test: /\bvinyl\b/i },
  { label: 'CD', test: /\bcd\b/i },
  { label: 'Cassette', test: /\bcassette\b/i },
] as const;
/** Named after a format without being a record: a display case, a download. */
const NOT_A_RECORD = /\b(case|display|frame|digital|download)\b/i;
const CLEAN_EDIT = /\(clean/i;

/**
 * How the official store opens the name of each era's album. Matched on the start of the name
 * only, so a "Red Vinyl" pressing of Fearless stays a Fearless record. An era with no entry never
 * gets the slot: the debut's album is her own name and "reputation" is also a plain word, so
 * neither can be told apart in a headline. The store lists no record of either today.
 */
const ERA_RECORD_NAMES: Partial<Record<EraId, readonly string[]>> = {
  fearless: ["fearless (taylor's version)"],
  'speak-now': ["speak now (taylor's version)"],
  red: ["red (taylor's version)"],
  '1989': ["1989 (taylor's version)"],
  lover: ['lover'],
  // The store sells folklore's deluxe pressings under their edition names.
  folklore: ['folklore', 'the "in the trees" edition'],
  evermore: ['evermore'],
  midnights: ['midnights'],
  ttpd: ['the tortured poets department'],
  tloas: ['the life of a showgirl'],
};

function opensWith(name: string, opening: string): boolean {
  const plain = straight(name).trim().toLowerCase();
  return plain.startsWith(opening) && !/[a-z0-9]/.test(plain.charAt(opening.length));
}

function formatOf(item: MerchItem): (typeof FORMATS)[number]['label'] | undefined {
  if (NOT_A_RECORD.test(item.item)) return undefined;
  return FORMATS.find((format) => format.test.test(item.item))?.label;
}

const dollars = (price: string | undefined) => {
  const amount = Number.parseFloat((price ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(amount) ? amount : Number.POSITIVE_INFINITY;
};

const PRICE_FRESH_MS = 7 * 24 * 60 * 60 * 1000;
/** The same week `merchProductJsonLd` gives a machine-verified price before it stops publishing it. */
function freshPrice(item: Pick<Product, 'price' | 'verifiedAt'>, now: Date): string | undefined {
  const verifiedAt = item.verifiedAt ? Date.parse(item.verifiedAt) : Number.NaN;
  const age = now.getTime() - verifiedAt;
  return Number.isFinite(verifiedAt) && age >= 0 && age <= PRICE_FRESH_MS ? item.price : undefined;
}

/**
 * The era's album as the official store sells it today: one in-stock listing per format, vinyl
 * first, the standard pressing (the cheapest, an explicit edit over a clean one) of each.
 */
export function recordsForEra(eraId: EraId, official: readonly MerchItem[]): MerchItem[] {
  const openings = ERA_RECORD_NAMES[eraId] ?? [];
  const records = official.filter(
    (item) =>
      item.inStock === true &&
      formatOf(item) !== undefined &&
      openings.some((opening) => opensWith(item.item, opening)),
  );
  return FORMATS.flatMap(({ label }) => {
    const [standard] = records
      .filter((item) => formatOf(item) === label)
      .sort(
        (a, b) =>
          Number(CLEAN_EDIT.test(a.item)) - Number(CLEAN_EDIT.test(b.item)) ||
          dollars(a.price) - dollars(b.price) ||
          a.item.localeCompare(b.item),
      );
    return standard ? [standard] : [];
  });
}

interface SlotDeps {
  official: readonly MerchItem[];
  links?: ShopLinks;
  now?: Date;
}

const EARNS_NOTHING = 'Long Live is a fan site and earns nothing from these links.';

function disclosuresFor(rows: readonly StoryShopRow[], amazon: boolean): string[] {
  if (!rows.some((row) => row.paid || row.alt?.paid)) return [EARNS_NOTHING];
  return amazon ? [SHOP_DISCLOSURE, AMAZON_DISCLOSURE] : [SHOP_DISCLOSURE];
}

function recordSlot(story: ContentItem, { official, links, now }: Required<SlotDeps>): StoryShopSlot | undefined {
  if (!story.tags.includes('Music')) return undefined;
  const albumEra = albumEraOf(story);
  if (!albumEra) return undefined;
  const context: ShopLinkContext = { eraId: story.eraId, momentId: story.id };
  const { album } = getEra(albumEra);
  let amazon = false;
  const rows = recordsForEra(albumEra, official).map((item): StoryShopRow => {
    const twin = item.altListing;
    amazon ||= twin ? links.isAmazonAffiliate(twin, context) : false;
    return {
      key: item.url,
      label: formatOf(item)!,
      // A pressing sold under its edition's name alone still says which album it is.
      name: opensWith(item.item, album.toLowerCase()) ? item.item : `${album} — ${item.item}`,
      price: freshPrice(item, now),
      // The official store link is always the stored address (docs/decisions.md 2026-08-30, D1-a).
      href: item.url,
      retailer: item.retailer,
      paid: false,
      ...(twin
        ? { alt: { href: links.buildUrl(twin, context), retailer: twin.retailer, paid: links.isAffiliate(twin, context) } }
        : {}),
    };
  });
  if (rows.length === 0) return undefined;
  return {
    kind: 'record',
    heading: 'Get the record',
    intro: 'In stock at Taylor Swift’s official store.',
    disclosures: disclosuresFor(rows, amazon),
    rows,
  };
}

function lookSlot(story: ContentItem, { links, now }: Required<SlotDeps>): StoryShopSlot | undefined {
  const context: ShopLinkContext = { eraId: story.eraId, momentId: story.id };
  let amazon = false;
  const rows = (story.products ?? [])
    // A sold-out piece is left to the reader's record of the look; here it would only be a dead end.
    .filter((product: Product) => product.inStock !== false)
    .map((product, i): StoryShopRow => {
      const onAmazon = links.isAmazonAffiliate(product, context);
      amazon ||= onAmazon;
      return {
        key: `${product.url}-${i}`,
        label: product.brand,
        name: product.item,
        // Never a stored price beside an Amazon affiliate link; elsewhere only a freshly checked one.
        price: onAmazon ? undefined : freshPrice(product, now),
        note: product.isAlternative
          ? `Similar style, not the exact piece.${product.altNote ? ` ${product.altNote}` : ''}`
          : undefined,
        href: links.buildUrl(product, context),
        retailer: product.retailer,
        paid: links.isAffiliate(product, context),
      };
    });
  if (rows.length === 0) return undefined;
  return {
    kind: 'look',
    heading: 'Shop the look',
    intro: 'Pieces from this look, or the closest match on sale today.',
    disclosures: disclosuresFor(rows, amazon),
    rows,
  };
}

/** The shop slots for one story's page, in page order. Empty for most stories. */
export function storyShopSlots(story: ContentItem, deps: SlotDeps): StoryShopSlot[] {
  // Nothing is sold beside a rumour or an unconfirmed report: a shop link would lend it weight.
  if (story.confidence && isSubConfirmed(story.confidence)) return [];
  const full = { official: deps.official, links: deps.links ?? siteShopLinks(), now: deps.now ?? new Date() };
  return [lookSlot(story, full), recordSlot(story, full)].filter((slot) => slot !== undefined);
}
