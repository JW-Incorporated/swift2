import { describe, expect, it } from 'vitest';
import { namedMoments } from './seed-moments.mjs';
import { missingAliases, storyHistoryErrors, storyNameErrors } from './story-ledger-rules.mjs';

type Row = { title: string; slug?: string; year?: number; month?: number; day?: number };
type Ledger = {
  aliases?: Record<string, string>;
  gone?: Record<string, { on: string; reason: string }>;
};

/** A seed tree with one era file per entry of `eras`. */
function tree(
  eras: Record<string, Row[]>,
  ledger: Ledger = {},
  videoSlugs: string[] = [],
  hasLedger = true,
) {
  const files = Object.entries(eras).map(([era, items]) => ({
    file: `${era}.mjs`,
    eraSlug: era,
    eraId: era,
    items,
  }));
  const full = { aliases: ledger.aliases ?? {}, gone: ledger.gone ?? {} };
  const reserved = [...videoSlugs, ...Object.keys(full.aliases), ...Object.keys(full.gone)];
  return { files, ledger: full, videoSlugs, hasLedger, moments: namedMoments(files, reserved) };
}
const messages = (errors: { message: string }[]) => errors.map((e) => e.message).join('\n');

const BASE = {
  red: [
    { slug: 'red-arrives', title: 'Red arrives' },
    { slug: 'the-scarf', title: 'The scarf' },
  ],
};

describe('storyNameErrors: one tree', () => {
  it('accepts authored slugs, a row with no slug yet, and a ledger that points at live stories', () => {
    const t = tree(
      { red: [...BASE.red, { title: 'A brand-new story' }] },
      {
        aliases: { 'vault-red-red-arrives': 'red-arrives', 'old-scarf-name': 'the-scarf' },
        gone: { withdrawn: { on: '2026-12-12', reason: 'duplicate' } },
      },
    );
    expect(storyNameErrors(t)).toEqual([]);
  });

  it('rejects a malformed slug and a slug two stories claim', () => {
    const t = tree({
      red: [
        { slug: 'Red_Arrives', title: 'a' },
        { slug: 'same', title: 'b' },
      ],
      lover: [{ slug: 'same', title: 'c' }],
    });
    const text = messages(storyNameErrors(t));
    expect(text).toContain('"Red_Arrives" must be lower-case words');
    expect(text).toContain('slug "same" is already the slug of red.mjs[1]');
    expect(storyNameErrors(t)).toHaveLength(2);
  });

  it('rejects a slug that is a video slug: the story would hide the video', () => {
    const t = tree(BASE, {}, ['the-scarf']);
    expect(messages(storyNameErrors(t))).toContain('slug "the-scarf" is a video\'s slug');
  });

  it("rejects a slug that is another story's id, since ids are looked up first", () => {
    const t = tree({
      red: [
        { slug: 'vault-red-the-scarf', title: 'Red arrives' },
        { slug: 'the-scarf', title: 'The scarf' },
      ],
    });
    expect(messages(storyNameErrors(t))).toContain('is the id of red.mjs[1]');
    // A story may carry its own id as its slug (one authored row does).
    expect(
      storyNameErrors(tree({ red: [{ slug: 'vault-red-the-scarf', title: 'The scarf' }] })),
    ).toEqual([]);
  });

  it('never lets a retired name become a live slug again', () => {
    const t = tree(BASE, { aliases: { 'red-arrives': 'the-scarf' } });
    expect(messages(storyNameErrors(t))).toContain('slug "red-arrives" is a retired name');
    const g = tree(BASE, { gone: { 'the-scarf': { on: '2026-12-12', reason: 'withdrawn' } } });
    expect(messages(storyNameErrors(g))).toContain('slug "the-scarf" was withdrawn');
  });

  it('never lets a live id equal a retired name that leads elsewhere', () => {
    // "The scarf" was renamed; its old id is an alias. A new row then takes the old headline.
    const t = tree(
      {
        red: [
          { slug: 'the-scarf', title: 'The scarf, retold' },
          { slug: 'another-scarf', title: 'The scarf' },
        ],
      },
      { aliases: { 'vault-red-the-scarf': 'the-scarf' } },
    );
    expect(messages(storyNameErrors(t))).toContain('is also the id of red.mjs[1]');
    // The same alias is fine while the id still belongs to the story it points at.
    expect(
      storyNameErrors(tree(BASE, { aliases: { 'vault-red-the-scarf': 'the-scarf' } })),
    ).toEqual([]);
    const g = tree(BASE, {
      gone: { 'vault-red-the-scarf': { on: '2026-12-12', reason: 'withdrawn' } },
    });
    expect(messages(storyNameErrors(g))).toContain('is the id of red.mjs[1]');
  });

  it('rejects an alias that does not point straight at a live slug, and chains', () => {
    const t = tree(BASE, { aliases: { 'old-one': 'not-a-story', 'old-two': 'old-one' } });
    const text = messages(storyNameErrors(t));
    expect(text).toContain('points at "not-a-story", which is not a live slug');
    expect(text).toContain('points at "old-one", which is not a live slug');
  });

  it('rejects a ledger name that is a video slug, a malformed name, and an incomplete `gone` entry', () => {
    const t = tree(
      BASE,
      {
        aliases: { 'a-video': 'the-scarf', 'bad name': 'the-scarf' },
        gone: { 'no-date': { on: 'soon', reason: '' } },
      },
      ['a-video'],
    );
    const text = messages(storyNameErrors(t));
    expect(text).toContain("is a video's slug");
    expect(text).toContain('is not a name a link can carry');
    expect(text).toContain("needs `on: 'YYYY-MM-DD'` and a `reason`");
  });

  it('keeps a rule-given slug off video slugs and retired names', () => {
    const t = tree(
      {
        red: [
          { title: 'The scarf', year: 2012 },
          { title: 'A video name', year: 2013 },
        ],
      },
      { aliases: {}, gone: { 'the-scarf': { on: '2026-12-12', reason: 'x' } } },
      ['a-video-name'],
    );
    expect(t.moments.map((m) => m.slug)).toEqual(['the-scarf-2012', 'a-video-name-2013']);
    expect(storyNameErrors(t)).toEqual([]);
  });
});

describe('storyHistoryErrors: what a change does to published names', () => {
  it('passes when nothing published changes, and when a row with no slug is added', () => {
    expect(storyHistoryErrors(tree(BASE), tree(BASE))).toEqual([]);
    expect(
      storyHistoryErrors(tree(BASE), tree({ red: [...BASE.red, { title: 'A brand-new story' }] })),
    ).toEqual([]);
  });

  it('fails when a slug is dropped', () => {
    const head = tree({ red: [BASE.red[0]] });
    const text = messages(storyHistoryErrors(tree(BASE), head));
    expect(text).toContain('the slug "the-scarf"');
    expect(text).toContain('the id "vault-red-the-scarf"');
  });

  it('fails when a slug is changed without an alias, and passes with one', () => {
    const rows = [BASE.red[0], { slug: 'the-scarf-retold', title: 'The scarf' }];
    expect(messages(storyHistoryErrors(tree(BASE), tree({ red: rows })))).toContain(
      'the slug "the-scarf"',
    );
    expect(
      storyHistoryErrors(
        tree(BASE),
        tree({ red: rows }, { aliases: { 'the-scarf': 'the-scarf-retold' } }),
      ),
    ).toEqual([]);
  });

  it('fails when a headline edit strands the id, and passes once the id is an alias', () => {
    // The gap this closes: the id is built from the headline, and shared links carry it.
    const rows = [BASE.red[0], { slug: 'the-scarf', title: 'The scarf, retold' }];
    const text = messages(storyHistoryErrors(tree(BASE), tree({ red: rows })));
    expect(text).toContain('the id "vault-red-the-scarf"');
    expect(text).toContain('npm run stamp:moments');
    expect(
      storyHistoryErrors(
        tree(BASE),
        tree({ red: rows }, { aliases: { 'vault-red-the-scarf': 'the-scarf' } }),
      ),
    ).toEqual([]);
  });

  it('covers ids of rows added after the first backfill too (the base decides, not a fixed list)', () => {
    const base = tree({ red: [...BASE.red, { slug: 'added-later', title: 'Added later' }] });
    const head = tree({
      red: [...BASE.red, { slug: 'added-later', title: 'Added later, new headline' }],
    });
    expect(messages(storyHistoryErrors(base, head))).toContain('the id "vault-red-added-later"');
  });

  it('fails when a slug is reused for a different story', () => {
    // Two rows swap slugs: every old link would open the other story.
    const head = tree({
      red: [
        { slug: 'the-scarf', title: 'Red arrives' },
        { slug: 'red-arrives', title: 'The scarf' },
      ],
    });
    expect(messages(storyHistoryErrors(tree(BASE), head))).toContain('would open a different one');
  });

  it('fails when an alias is removed or re-pointed, and when a withdrawn name comes back', () => {
    const base = tree(BASE, {
      aliases: { old: 'the-scarf' },
      gone: { withdrawn: { on: '2026-12-12', reason: 'x' } },
    });
    expect(messages(storyHistoryErrors(base, tree(BASE)))).toContain('the alias "old" was removed');
    const moved = tree(BASE, { aliases: { old: 'red-arrives' }, gone: base.ledger.gone });
    expect(messages(storyHistoryErrors(base, moved))).toContain('the alias "old" was re-pointed');
    const back = tree(BASE, { aliases: { old: 'the-scarf' } });
    expect(messages(storyHistoryErrors(base, back))).toContain(
      '"withdrawn" was withdrawn and must stay',
    );
  });

  it('lets a story be withdrawn, and lets one story absorb another', () => {
    const withdrawn = tree(
      { red: [BASE.red[0]] },
      {
        gone: {
          'the-scarf': { on: '2026-12-13', reason: 'not true' },
          'vault-red-the-scarf': { on: '2026-12-13', reason: 'not true' },
        },
      },
    );
    expect(storyHistoryErrors(tree(BASE), withdrawn)).toEqual([]);
    const absorbed = tree(
      { red: [BASE.red[0]] },
      { aliases: { 'the-scarf': 'red-arrives', 'vault-red-the-scarf': 'red-arrives' } },
    );
    expect(storyHistoryErrors(tree(BASE), absorbed)).toEqual([]);
    expect(storyNameErrors(absorbed)).toEqual([]);
  });

  it('does not hold a base that had no ledger to slugs it never published', () => {
    const base = tree(
      { red: [{ title: 'A very long headline that the rule would name one way' }] },
      {},
      [],
      false,
    );
    const head = tree({
      red: [
        {
          slug: 'a-hand-picked-name',
          title: 'A very long headline that the rule would name one way',
        },
      ],
    });
    expect(storyHistoryErrors(base, head)).toEqual([]);
    // Once the ledger exists, a rule-given slug is published and is held to.
    const later = tree({
      red: [{ title: 'A very long headline that the rule would name one way' }],
    });
    expect(messages(storyHistoryErrors(later, head))).toContain(
      'the slug "a-very-long-headline-that-the-rule-would-name-one-way"',
    );
  });
});

describe('missingAliases: what the stamper can repair by itself', () => {
  it('finds the id a headline edit stranded and the slug a slug edit stranded', () => {
    const headline = tree({
      red: [BASE.red[0], { slug: 'the-scarf', title: 'The scarf, retold' }],
    });
    expect(missingAliases(tree(BASE), headline)).toEqual([
      { name: 'vault-red-the-scarf', slug: 'the-scarf' },
    ]);
    const slug = tree({ red: [BASE.red[0], { slug: 'the-scarf-retold', title: 'The scarf' }] });
    expect(missingAliases(tree(BASE), slug)).toEqual([
      { name: 'the-scarf', slug: 'the-scarf-retold' },
    ]);
  });

  it('finds the id of a row moved to another era file', () => {
    const moved = tree({ red: [BASE.red[0]], lover: [BASE.red[1]] });
    expect(missingAliases(tree(BASE), moved)).toEqual([
      { name: 'vault-red-the-scarf', slug: 'the-scarf' },
    ]);
  });

  it('does not guess when both names are gone, or when nothing is missing', () => {
    expect(missingAliases(tree(BASE), tree({ red: [BASE.red[0]] }))).toEqual([]);
    expect(missingAliases(tree(BASE), tree(BASE))).toEqual([]);
  });
});
