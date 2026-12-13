// The site's side of scripts/story-names.test.ts: every link that existed the
// day moments got permanent slugs (2026-12-12) still opens the same moment
// through the reader's own lookup. `story-names.before.json` was taken on main
// before any slug was written.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import ledger from '../../../../supabase/seed/story-ledger.mjs';
import { CONTENT, getContentItem, getContentItemByIdOrSlug } from './content';

type Before = {
  moments: [id: string, slug: string, hadSlug: 0 | 1][];
  links: Record<string, Record<string, string>>;
};
const before: Before = JSON.parse(
  readFileSync(path.join(__dirname, '../../../../scripts/story-names.before.json'), 'utf8'),
);
const gone = ledger.gone as Record<string, unknown>;
const slugOf = new Map(before.moments.map(([id, slug]) => [id, slug]));

describe('story links', () => {
  it('every id and slug of 2026-12-12 opens one and the same moment', () => {
    for (const [id, slug] of before.moments) {
      const bySlug = getContentItemByIdOrSlug(slug);
      const byId = getContentItemByIdOrSlug(id);
      if (!bySlug) {
        expect(Object.hasOwn(gone, slug), `${slug} opens nothing and is not withdrawn`).toBe(true);
        continue;
      }
      expect(byId, id).toBe(bySlug);
    }
  });

  it('every ?item= link already posted, scheduled or in the On This Day pool opens what it opened', () => {
    const links = Object.values(before.links).flatMap((group) => Object.entries(group));
    expect(links.length).toBeGreaterThan(50);
    for (const [value, id] of links) {
      const expected = getContentItemByIdOrSlug(slugOf.get(id)!);
      if (expected) expect(getContentItemByIdOrSlug(value), value).toBe(expected);
    }
  });

  it("every moment has a slug, and no slug is shared or is another moment's id", () => {
    const slugs = CONTENT.map((item) => item.slug);
    expect(slugs.every((slug) => typeof slug === 'string' && slug.length > 0)).toBe(true);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const item of CONTENT) {
      const sameName = getContentItem(item.slug!);
      expect(sameName === undefined || sameName === item, item.slug).toBe(true);
    }
  });

  it('a name the ledger retired still opens the moment it points at', () => {
    for (const item of CONTENT) {
      for (const name of item.aliases ?? [])
        expect(getContentItemByIdOrSlug(name), name).toBe(item);
    }
  });
});
