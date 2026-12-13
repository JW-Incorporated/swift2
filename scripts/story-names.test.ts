// The proof that giving every moment a slug (2026-12-12) moved nothing that
// other systems hold: exemptions, review approvals, stored keys and links all
// still lead to the same moment. `story-names.before.json` was taken with
// main's code and seed before any slug was written. The checks are written to
// stay true as headlines change, which is the point of the slug.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadCorpus } from './content-engine/lib/corpus.mjs';
import { MOMENT_LEGACY_KEYS } from './lib/moment-legacy-keys.mjs';
import { MEDIA_LEGACY } from './lib/moment-media-gate.mjs';
import { PROSE_REDLINE_LEGACY } from './lib/rumor-redlines.mjs';
import { loadTree, resolver } from './lib/seed-moments.mjs';
import { SINGLE_OUTLET_LEGACY, UNSOURCED_LEGACY, momentKey } from './lib/sourcing-gate.mjs';
import { mapMoment } from './tidewatch/adapters/files.mjs';

type Row = [id: string, slug: string, hadSlug: 0 | 1, tidewatchKey: string, corpusKey: string];
type Before = {
  moments: Row[];
  gates: Record<string, Record<string, string>>;
  review: Record<string, Record<string, string>>;
  links: Record<string, Record<string, string>>;
};
const before: Before = JSON.parse(
  readFileSync(path.join(__dirname, 'story-names.before.json'), 'utf8'),
);

const tree = await loadTree();
const names = resolver(tree.moments, tree.ledger);
type Moment = (typeof tree.moments)[number];
const retired = (name: string) =>
  Object.hasOwn(tree.ledger.aliases, name) || Object.hasOwn(tree.ledger.gone, name);

// The content engine's item for each moment: same file, same order.
const corpusKeyOf = new Map<Moment, string>();
{
  const byFile = new Map<string, { key: string }[]>();
  for (const item of (await loadCorpus()).filter((c: { type: string }) => c.type === 'moment')) {
    const file = path.basename(item.file);
    byFile.set(file, [...(byFile.get(file) ?? []), item]);
  }
  for (const m of tree.moments) corpusKeyOf.set(m, byFile.get(m.file)![m.index].key);
}

/**
 * The moment a row of the fixture is today: under the slug it had, or the one
 * it was renamed to (a ledger alias). Null only once the story was withdrawn.
 */
const own = (row: Row): Moment | null =>
  names.bySlug.get(row[1]) ?? names.bySlug.get(tree.ledger.aliases[row[1]]) ?? null;

/**
 * The moment whose stored keys a row still speaks for. Only the 408 have frozen
 * keys that follow a rename. A story that already had a slug is keyed on that
 * slug, so renaming it or merging it into another row moves the keys, as it
 * always has; that must not turn the day's content red.
 */
const keyed = (row: Row): Moment | null =>
  row[2] === 1 && !names.bySlug.has(row[1]) ? null : own(row);

describe('the 833 moments of 2026-12-12', () => {
  it('the evidence is whole', () => {
    expect(before.moments).toHaveLength(833);
    expect(before.moments.filter((row) => row[2] === 0)).toHaveLength(408);
    expect(new Set(before.moments.map((row) => row[0])).size).toBe(833);
    expect(new Set(before.moments.map((row) => row[1])).size).toBe(833);
  });

  it('every id of that day still opens its own story', () => {
    for (const row of before.moments) {
      const [id, slug] = row;
      const story = own(row);
      if (!story) {
        expect(retired(slug), `${slug} is neither live nor retired`).toBe(true);
        expect(names.known(id), `${id} no longer opens anything`).toBe(true);
        continue;
      }
      expect(names.resolve(id), id).toBe(story);
    }
  });

  it('every id of that day is written down in the ledger', () => {
    for (const [id] of before.moments) expect(retired(id), id).toBe(true);
  });

  it('a slug a moment had is the slug it has, or is kept in the ledger as its old name', () => {
    for (const row of before.moments) {
      const story = own(row);
      if (!story) continue;
      expect(story.explicit, `${row[1]} lost its slug`).toBe(true);
      if (story.item.slug !== row[1]) expect(tree.ledger.aliases[row[1]], row[1]).toBe(story.slug);
    }
  });

  it('no story is skipped: each of the 833 is live or withdrawn on the record', () => {
    for (const row of before.moments) {
      if (!own(row)) expect(Object.hasOwn(tree.ledger.gone, row[1]), row[1]).toBe(true);
    }
  });

  it('tidewatch still files every moment under the key it stored', () => {
    for (const row of before.moments) {
      const story = keyed(row);
      if (!story) continue;
      const key = mapMoment(story.item, story.eraSlug, '2026-12-12T00:00:00.000Z', {
        slug: story.slug,
        aliases: tree.ledger.aliases,
      }).item.item_key;
      expect(key, row[0]).toBe(row[3]);
    }
  });

  it('the content engine still files every moment under the key its issues, markers and reviews hold', () => {
    for (const row of before.moments) {
      const story = keyed(row);
      if (story) expect(corpusKeyOf.get(story), row[0]).toBe(row[4]);
    }
  });

  it('the frozen legacy keys are exactly those of the 408 moments that had no slug', () => {
    const expected = Object.fromEntries(
      before.moments
        .filter((row) => row[2] === 0)
        .map(([id, slug, , tidewatchKey, corpusKey]) => {
          const era = tree.files.find(
            (f) =>
              tidewatchKey.startsWith(`moment:${f.eraSlug}:`) && id.startsWith(`vault-${f.eraId}-`),
          )!;
          return [slug, [tidewatchKey.slice(`moment:${era.eraSlug}:`.length), corpusKey]];
        }),
    );
    expect(MOMENT_LEGACY_KEYS).toEqual(expected);
  });
});

describe('exemption lists', () => {
  const lists: [string, Iterable<string>][] = [
    ['SINGLE_OUTLET_LEGACY', SINGLE_OUTLET_LEGACY],
    ['UNSOURCED_LEGACY', UNSOURCED_LEGACY],
    ['PROSE_REDLINE_LEGACY', PROSE_REDLINE_LEGACY],
    ['MEDIA_LEGACY', MEDIA_LEGACY.keys()],
  ];
  const byKey = new Map(tree.moments.map((m) => [momentKey(m.file, m.item), m]));

  it.each(lists)(
    '%s exempts only moments it exempted before, and each entry matches one',
    (name, list) => {
      const exemptBefore = new Set(
        Object.values(before.gates[name]).map((id) => names.resolve(id)),
      );
      const keys = [...list];
      expect(keys.length).toBeLessThanOrEqual(Object.keys(before.gates[name]).length);
      for (const key of keys) {
        const story = byKey.get(key);
        expect(story, `${name} "${key}" matches no moment`).toBeDefined();
        expect(
          exemptBefore.has(story!),
          `${name} "${key}" exempts a moment that was not exempt on 2026-12-12`,
        ).toBe(true);
      }
    },
  );
});

describe('review approvals', () => {
  it.each(['factual', 'safety'])(
    'every %s review key still belongs to the moment it was written for',
    (kind) => {
      const entries = Object.entries(before.review[kind]);
      expect(entries.length).toBeGreaterThan(0);
      for (const [key, id] of entries) {
        const row = before.moments.find((r) => r[0] === id)!;
        const story = keyed(row);
        if (!story) continue;
        const corpusKey = corpusKeyOf.get(story)!;
        expect(
          key === corpusKey || key.startsWith(`${corpusKey}|`),
          `${key} no longer matches ${id}`,
        ).toBe(true);
      }
    },
  );
});

describe('links already posted or scheduled', () => {
  it.each(Object.keys(before.links))('every ?item= link in %s opens what it opened', (group) => {
    for (const [value, id] of Object.entries(before.links[group])) {
      const row = before.moments.find((r) => r[0] === id)!;
      const story = own(row);
      if (!story) {
        expect(names.known(value), `${value} no longer opens anything`).toBe(true);
        continue;
      }
      expect(names.resolve(value), value).toBe(story);
    }
  });
});
