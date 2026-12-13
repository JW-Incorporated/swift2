import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore — The executable authoring runner is intentionally plain ESM.
import {
  authorFanmadeCatalog,
  authorOfficialCatalog,
  catalogChange,
  VERIFIED_REFRESH_DAYS,
  moduleSource,
} from './author-catalogs.mjs';

const fetchedAt = '2026-08-30T00:00:00.000Z';

const official = {
  sourceId: '101',
  brand: 'Taylor Swift Official',
  item: 'The Tortured Poets Department Vinyl',
  retailer: 'store.taylorswift.com',
  url: 'https://store.taylorswift.com/products/ttpd-vinyl',
  price: '$31.99',
  imageUrl: 'https://cdn.shopify.com/ttpd-vinyl.jpg',
  inStock: true,
  kind: 'music',
  discoveredVia: 'shopify-sync',
  discoveredAt: fetchedAt,
  verifiedAt: fetchedAt,
};

describe('catalogChange', () => {
  const now = Date.parse('2026-12-12T00:00:00Z');
  const at = (days: number) => new Date(now - days * 86_400_000).toISOString();
  const row = (id: string, days: number, extra = {}) => ({ ...official, sourceId: id, verifiedAt: at(days), ...extra });

  it('ignores a run that only moved fresh timestamps, whatever the key order', () => {
    const { item, ...rest } = row('1', 0);
    expect(catalogChange([row('1', 1.9)], [{ ...rest, item }], now)).toBe('timestamps-only');
  });
  it('leaves over a day to merge after the next run and a 3-day PR block', () => {
    expect(VERIFIED_REFRESH_DAYS + 0.5 + 3).toBeLessThanOrEqual(6);
  });
  it('refreshes before the 7-day reader drops the price', () => {
    expect(catalogChange([row('1', 2), row('2', 1)], [row('1', 0), row('2', 0)], now)).toBe('refresh');
  });
  it('an old row the sync no longer sees does not force a refresh', () => {
    expect(catalogChange([row('1', 60), row('2', 1)], [row('1', 60), row('2', 0)], now)).toBe('timestamps-only');
  });
  it('an unreadable committed timestamp counts as due', () => {
    expect(catalogChange([row('1', 1, { verifiedAt: 'x' })], [row('1', 0)], now)).toBe('refresh');
  });
  it('a price, stock, added or removed row is a real change', () => {
    expect(catalogChange([row('1', 1)], [row('1', 0, { price: '$1.00' })], now)).toBe('content');
    expect(catalogChange([row('1', 1)], [row('1', 0, { inStock: false })], now)).toBe('content');
    expect(catalogChange([row('1', 1)], [row('1', 0, { imageUrl: 'https://cdn.shopify.com/new.jpg' })], now)).toBe('content');
    expect(catalogChange([row('1', 1)], [row('1', 1), row('2', 0)], now)).toBe('content');
    expect(catalogChange([row('1', 1), row('2', 1)], [row('1', 1)], now)).toBe('content');
    expect(catalogChange([row('1', 1)], [row('1', 1)], now)).toBe('none');
  });
});

describe('author-catalogs command', () => {
  it('rewrites the catalog for a new image, and leaves the file untouched when only timestamps moved', () => {
    const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
    const out = join(dir, 'official.mjs');
    const plan = join(dir, 'plan.json');
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const committed = moduleSource('OFFICIAL', [{ ...official, verifiedAt: ago(24) }]);
    const run = (product: object) => {
      writeFileSync(out, committed);
      writeFileSync(plan, JSON.stringify({ products: [product] }));
      const stdout = execFileSync(process.execPath, ['scripts/merch-engine/author-catalogs.mjs', '--official-plan', plan, '--write-official', out], { encoding: 'utf8' });
      return { change: JSON.parse(stdout).official.change, file: readFileSync(out, 'utf8') };
    };
    expect(run({ ...official, verifiedAt: ago(0) })).toEqual({ change: 'timestamps-only', file: committed });
    const changed = run({ ...official, verifiedAt: ago(0), imageUrl: 'https://cdn.shopify.com/new.jpg' });
    expect(changed.change).toBe('content');
    expect(changed.file).toContain('new.jpg');
  });
});

describe('E4/E5 catalog authoring', () => {
  it('authors only direct, detector-verified official rows and adds an era only from a proven collection mapping', () => {
    const result = authorOfficialCatalog({
      plan: {
        products: [
          { ...official, collectionHandles: ['the-tortured-poets-department'], altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0TEST' } },
          { ...official, sourceId: 'unverified', verifiedAt: null },
          { ...official, sourceId: 'redirected', url: 'https://example.test/products/ttpd-vinyl' },
        ],
      },
      collectionEraMap: { 'the-tortured-poets-department': 'the-tortured-poets-department' },
      verifiedAmazonTwins: new Map([['101', 'https://www.amazon.com/dp/B0TEST']]),
    });

    expect(result.catalog).toEqual([{ ...official, eraId: 'the-tortured-poets-department', altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0TEST' } }]);
    expect(result.rejected).toEqual([
      { sourceId: 'unverified', reason: 'official-verification-required' },
      { sourceId: 'redirected', reason: 'direct-official-url-required' },
    ]);
    expect(result.summary).toEqual({ eraAttributed: 1, verifiedAlternate: 1 });
    expect(result.socialDraft).toEqual({ type: 'merch-drop-draft', products: [{ sourceId: '101', item: official.item, url: official.url }] });
    // Full-field rows for the same new product socialDraft.products narrows
    // (Codex review, PR #4140) -- build-drop-draft.mjs's intent needs price/
    // inStock/discoveredAt, not just {sourceId, item, url}.
    expect(result.newProducts).toEqual([{ ...official, eraId: 'the-tortured-poets-department', altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0TEST' } }]);
  });

  it('never attaches an unverified Amazon twin or guesses an era for an unmapped collection', () => {
    const result = authorOfficialCatalog({
      plan: { products: [{ ...official, collectionHandles: ['new-arrivals'], altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0TEST' } }] },
      collectionEraMap: { 'the-tortured-poets-department': 'the-tortured-poets-department' },
      verifiedAmazonTwins: new Set(),
    });

    expect(result.catalog).toEqual([official]);
  });

  it('rejects a claimed Amazon twin unless its exact direct URL appears in the verification artifact', () => {
    const candidate = {
      ...official,
      altListing: { retailer: 'amazon.com', url: 'https://www.amazon.com/dp/B0TEST' },
    };

    expect(
      authorOfficialCatalog({
        plan: { products: [candidate] },
        verifiedAmazonTwins: new Map([['101', 'https://www.amazon.com/dp/DIFFERENT']]),
      }).catalog,
    ).toEqual([official]);
    expect(
      authorOfficialCatalog({ plan: { products: [candidate] }, verifiedAmazonTwins: new Set(['101']) }).catalog,
    ).toEqual([official]);
  });

  it('consumes the detector plan rather than its raw Shopify payload', () => {
    const result = authorOfficialCatalog({
      plan: { products: [{ id: 101, title: official.item }], plan: { added: [official], updated: [], discontinued: [] } },
    });

    expect(result.catalog).toEqual([official]);
  });

  it('merges an update-only delta plan into the existing catalog instead of discarding unchanged rows', () => {
    const unchanged = { ...official, sourceId: '202', item: 'Unrelated Unchanged Product', url: 'https://store.taylorswift.com/products/unrelated' };
    const updated = { ...official, price: '$99.99' };

    const result = authorOfficialCatalog({
      plan: { plan: { added: [], updated: [updated], discontinued: [] } },
      currentCatalog: [official, unchanged],
    });

    expect(result.catalog).toEqual(
      [unchanged, updated].sort((left, right) => left.sourceId.localeCompare(right.sourceId)),
    );
  });

  it('marks a discontinued-only delta plan out of stock while preserving unrelated rows', () => {
    const unchanged = { ...official, sourceId: '202', item: 'Unrelated Unchanged Product', url: 'https://store.taylorswift.com/products/unrelated' };
    const discontinuedRow = { ...official, inStock: false };

    const result = authorOfficialCatalog({
      plan: { plan: { added: [], updated: [], discontinued: [discontinuedRow] } },
      currentCatalog: [official, unchanged],
    });

    expect(result.catalog).toEqual(
      [unchanged, discontinuedRow].sort((left, right) => left.sourceId.localeCompare(right.sourceId)),
    );
    expect(result.catalog.find((row: { sourceId: string }) => row.sourceId === official.sourceId)?.inStock).toBe(false);
  });

  it('limits the social draft to newly added products only, never updated or discontinued rows', () => {
    const unchanged = { ...official, sourceId: '202', item: 'Unrelated Unchanged Product', url: 'https://store.taylorswift.com/products/unrelated' };
    const updated = { ...official, price: '$99.99' };
    const discontinuedRow = { ...official, sourceId: '303', inStock: false, url: 'https://store.taylorswift.com/products/discontinued' };
    const newProduct = { ...official, sourceId: '404', item: 'Brand New Drop', url: 'https://store.taylorswift.com/products/brand-new-drop' };

    const updateOnly = authorOfficialCatalog({
      plan: { plan: { added: [], updated: [updated], discontinued: [] } },
      currentCatalog: [official, unchanged],
    });
    expect(updateOnly.socialDraft).toEqual({ type: 'merch-drop-draft', products: [] });

    const discontinuedOnly = authorOfficialCatalog({
      plan: { plan: { added: [], updated: [], discontinued: [discontinuedRow] } },
      currentCatalog: [official, unchanged],
    });
    expect(discontinuedOnly.socialDraft).toEqual({ type: 'merch-drop-draft', products: [] });

    const mixed = authorOfficialCatalog({
      plan: { plan: { added: [newProduct], updated: [updated], discontinued: [discontinuedRow] } },
      currentCatalog: [official, unchanged],
    });
    expect(mixed.socialDraft).toEqual({
      type: 'merch-drop-draft',
      products: [{ sourceId: newProduct.sourceId, item: newProduct.item, url: newProduct.url }],
    });
  });

  it('authors only D3-approved fan-made seeds with provenance and both E1/E2 evidence', () => {
    const accepted = {
      brand: 'LavenderMaker', item: 'Original lavender lyric bracelet', kind: 'accessory',
      url: 'https://www.etsy.com/listing/7/original-bracelet', price: '$28.00', imageUrl: 'https://images.example.test/bracelet.jpg',
      provenance: [{ discoveredVia: 'etsy-search', sourceUrl: 'https://openapi.etsy.test/listings/7', discoveredAt: fetchedAt }],
      judgment: 'inspired-original', prohibitedMaterial: 'none', listingVerified: true, imageVerified: true,
    };
    const result = authorFanmadeCatalog({
      curation: [accepted, { ...accepted, prohibitedMaterial: 'official-artwork' }, { ...accepted, provenance: [] }],
      verifiedAt: fetchedAt,
    });

    expect(result.catalog).toEqual([{
      brand: accepted.brand, item: accepted.item, kind: accepted.kind, retailer: 'www.etsy.com', url: accepted.url,
      price: accepted.price, imageUrl: accepted.imageUrl, inStock: true, discoveredVia: 'etsy-search', discoveredAt: fetchedAt,
      verifiedAt: fetchedAt, provenance: accepted.provenance,
    }]);
    expect(result.rejected).toEqual([
      { sourceId: null, reason: 'd3-prohibited-material' },
      { sourceId: null, reason: 'provenance-required' },
    ]);
    expect(result.socialDraft).toEqual({
      type: 'fanmade-drop-draft',
      products: [{ item: accepted.item, url: accepted.url }],
    });
  });

  it('writes executable seed module source without network wrappers or live social actions', () => {
    const source = moduleSource('OFFICIAL', [official]);
    expect(source).toContain('export const OFFICIAL = [');
    expect(source).toContain(official.url);
    expect(source).not.toMatch(/awin1|post-queue|social\/post/i);
  });
});

// Codex review, PR #4140 (HIGH): merch-official-sync.yml read
// summary.official.catalog from the real CLI's stdout, but the CLI never
// wrote that field -- only authorOfficialCatalog()'s in-process return
// value has it, never serialized to JSON. Every merch drop silently
// produced zero intents. This spawns the actual CLI (not just the
// exported pure function) so the real stdout contract is what's under
// test, matching exactly what the workflow parses.
describe('author-catalogs.mjs CLI: the real stdout summary the workflow parses', () => {
  it('writes newProducts (full-field rows) on summary.official, not just the narrowed socialDraft handoff', () => {
    const root = process.cwd();
    const fixtureDir = mkdtempSync(join(tmpdir(), 'author-catalogs-cli-'));
    const planPath = join(fixtureDir, 'plan.json');
    const officialOutPath = join(fixtureDir, 'official.mjs');
    writeFileSync(
      planPath,
      JSON.stringify({
        plan: { added: [official], updated: [], discontinued: [] },
      }),
    );

    try {
      const stdout = execFileSync(
        'node',
        ['scripts/merch-engine/author-catalogs.mjs', '--official-plan', planPath, '--write-official', officialOutPath],
        { cwd: root, encoding: 'utf8' },
      );
      const summary = JSON.parse(stdout);
      expect(Array.isArray(summary.official?.newProducts)).toBe(true);
      expect(summary.official.newProducts).toEqual([official]);
      // The field the workflow used to (wrongly) read never existed on the
      // real CLI output -- confirms the bug's actual shape, not a guess.
      expect(summary.official).not.toHaveProperty('catalog');
    } finally {
      rmSync(fixtureDir, { recursive: true, force: true });
    }
  });
});
