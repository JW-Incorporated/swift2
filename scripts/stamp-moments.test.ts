import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadTree, namedMoments } from './lib/seed-moments.mjs';
import { storyHistoryErrors, storyNameErrors } from './lib/story-ledger-rules.mjs';
import { applyStamp, claimedFiles, planStamp } from './stamp-moments.mjs';

type Row = {
  title: string;
  slug?: string;
  year?: number;
  month?: number;
  day?: number;
  publishedOn?: string;
};
const NONE = { slugs: [], aliases: [], published: [] };

function tree(
  eras: Record<string, Row[]>,
  aliases: Record<string, string> = {},
  videoSlugs: string[] = [],
) {
  const files = Object.entries(eras).map(([era, items]) => ({
    file: `${era}.mjs`,
    eraSlug: era,
    eraId: era,
    items,
  }));
  const ledger = { aliases, gone: {} };
  return {
    files,
    ledger,
    videoSlugs,
    hasLedger: true,
    moments: namedMoments(files, [...videoSlugs, ...Object.keys(aliases)]),
  };
}

const BASE = {
  red: [
    { slug: 'red-arrives', title: 'Red arrives' },
    { slug: 'the-scarf', title: 'The scarf' },
  ],
};

describe('planStamp', () => {
  it('has nothing to do on a tree that is already stamped', () => {
    expect(planStamp({ head: tree(BASE), base: tree(BASE) })).toEqual(NONE);
  });

  it("gives a row with no slug the rule's slug, clear of every taken name", () => {
    const head = tree({
      red: [...BASE.red, { title: 'The scarf', year: 2021 }, { title: 'A new story' }],
    });
    expect(planStamp({ head, base: tree(BASE) }).slugs).toEqual([
      { file: 'red.mjs', index: 2, slug: 'the-scarf-2021', was: null },
      { file: 'red.mjs', index: 3, slug: 'a-new-story', was: null },
    ]);
  });

  it("replaces a new row's slug that cannot be used, and leaves a usable one alone", () => {
    const head = tree(
      {
        red: [
          ...BASE.red,
          { slug: 'Bad Slug', title: 'Malformed' },
          { slug: 'the-scarf', title: 'Copied an old slug' },
          { slug: 'a-video', title: 'Took a video name' },
          { slug: 'retired', title: 'Took a retired name' },
          { slug: 'fine-as-written', title: 'Fine' },
        ],
      },
      { retired: 'red-arrives' },
      ['a-video'],
    );
    const plan = planStamp({ head, base: tree(BASE, { retired: 'red-arrives' }, ['a-video']) });
    expect(plan.slugs.map((s) => [s.index, s.was, s.slug])).toEqual([
      [2, 'Bad Slug', 'malformed'],
      [3, 'the-scarf', 'copied-an-old-slug'],
      [4, 'a-video', 'took-a-video-name'],
      [5, 'retired', 'took-a-retired-name'],
    ]);
  });

  it('never rewrites the slug of a row the base already has', () => {
    // A bad slug on an old row is the validator's to report, not the stamper's to move.
    const base = tree({ red: [{ slug: 'Bad Slug', title: 'Old row' }] });
    expect(planStamp({ head: base, base }).slugs).toEqual([]);
  });

  it('between two new rows sharing a slug, the first keeps it', () => {
    const head = tree({
      red: [...BASE.red, { slug: 'twice', title: 'First' }, { slug: 'twice', title: 'Second' }],
    });
    expect(planStamp({ head, base: tree(BASE) }).slugs).toEqual([
      { file: 'red.mjs', index: 3, slug: 'second', was: 'twice' },
    ]);
  });

  it('leaves a claimed era alone, slugs and all', () => {
    const head = tree({
      red: [...BASE.red, { title: 'A new story' }],
      lover: [{ title: 'Another new story' }],
    });
    const claimed = claimedFiles({ claims: [{ era: 'red', owner: 'joey' }] }, [
      'red.mjs',
      'lover.mjs',
    ]);
    expect([...claimed]).toEqual(['red.mjs']);
    expect(planStamp({ head, base: tree(BASE), claimed }).slugs).toEqual([
      { file: 'lover.mjs', index: 0, slug: 'another-new-story', was: null },
    ]);
  });

  it('records the alias a headline edit needs, so the old link keeps working', () => {
    const head = tree({ red: [BASE.red[0], { slug: 'the-scarf', title: 'The scarf, retold' }] });
    const plan = planStamp({ head, base: tree(BASE) });
    expect(plan).toEqual({
      slugs: [],
      aliases: [{ name: 'vault-red-the-scarf', slug: 'the-scarf' }],
      published: [],
    });
    const fixed = tree(
      head.files.reduce((all, f) => ({ ...all, [f.eraSlug]: f.items }), {}),
      { 'vault-red-the-scarf': 'the-scarf' },
    );
    expect(storyHistoryErrors(tree(BASE), fixed)).toEqual([]);
    expect(storyNameErrors(fixed)).toEqual([]);
  });
});

describe('planStamp, the day a story goes live', () => {
  const TODAY = '2026-12-20';
  const at = (title: string, more: Partial<Row> = {}) => ({
    title,
    year: 2026,
    month: 12,
    ...more,
  });
  const plan = (rows: Row[], claimed = new Set<string>()) =>
    planStamp({
      head: tree({ red: [...BASE.red, ...rows] }),
      base: tree(BASE),
      claimed,
      today: TODAY,
    }).published;

  it('stamps today on a new row that has no publishedOn', () => {
    expect(plan([at('A new story', { day: 18 })])).toEqual([
      { file: 'red.mjs', index: 2, publishedOn: TODAY },
    ]);
  });

  it('leaves a date that is already there, and an event still to come', () => {
    expect(plan([at('Dated', { day: 18, publishedOn: '2026-12-19' })])).toEqual([]);
    expect(plan([at('Announced ahead', { day: 25 })])).toEqual([]);
  });

  it('never dates a row the base already has, under its id or its slug', () => {
    const base = tree({ red: [at('Old story', { slug: 'old-story', day: 1 })] });
    const same = tree({ red: [at('Old story', { slug: 'old-story', day: 1 })] });
    const retitled = tree({ red: [at('Old story, retold', { slug: 'old-story', day: 1 })] });
    expect(planStamp({ head: same, base, today: TODAY }).published).toEqual([]);
    expect(planStamp({ head: retitled, base, today: TODAY }).published).toEqual([]);
  });

  it('never dates a row retitled and renamed at once, when the ledger leads to it', () => {
    const base = tree({ red: [at('Old story', { slug: 'old-story', day: 1 })] });
    const rows = [at('A new headline', { slug: 'a-new-name', day: 1 })];
    const lost = tree({ red: rows });
    const kept = tree({ red: rows }, { 'old-story': 'a-new-name' });
    // With no alias nothing says the row is the old story; check:story-urls fails that change first.
    expect(planStamp({ head: lost, base, today: TODAY }).published).toHaveLength(1);
    expect(planStamp({ head: kept, base, today: TODAY }).published).toEqual([]);
  });

  it('leaves a claimed era alone', () => {
    expect(plan([at('A new story', { day: 18 })], new Set(['red.mjs']))).toEqual([]);
  });
});

describe('planStamp, when a story is renamed', () => {
  it("keeps the old slug as an alias and points the story's older names at the new one", () => {
    const ledger = { 'vault-red-the-scarf': 'the-scarf', 'vault-red-red-arrives': 'red-arrives' };
    const base = tree(BASE, ledger);
    const head = tree(
      { red: [BASE.red[0], { slug: 'the-scarf-as-metaphor', title: 'The scarf' }] },
      ledger,
    );
    const plan = planStamp({ head, base });
    expect(plan.aliases).toEqual([
      { name: 'the-scarf', slug: 'the-scarf-as-metaphor' },
      { name: 'vault-red-the-scarf', slug: 'the-scarf-as-metaphor' },
    ]);
    const fixed = tree(
      { red: head.files[0].items },
      { ...ledger, ...Object.fromEntries(plan.aliases.map((a) => [a.name, a.slug])) },
    );
    expect(storyNameErrors(fixed)).toEqual([]);
    expect(storyHistoryErrors(base, fixed)).toEqual([]);
    expect(planStamp({ head: fixed, base })).toEqual(NONE);
  });
});

describe('applyStamp, on a seed tree on disk', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const seed = (rows: string) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'stamp-test-'));
    dirs.push(dir);
    mkdirSync(path.join(dir, 'content'));
    writeFileSync(
      path.join(dir, 'content', 'red.mjs'),
      `export default {\n  eraSlug: 'red',\n  items: [\n${rows}  ],\n};\n`,
    );
    writeFileSync(
      path.join(dir, 'story-ledger.mjs'),
      'export default {\n  aliases: {\n  },\n  gone: {},\n};\n',
    );
    return dir;
  };
  // Node caches an imported file, so a written tree is read back from a copy.
  const reread = (dir: string) => {
    const copy = mkdtempSync(path.join(os.tmpdir(), 'stamp-test-'));
    dirs.push(copy);
    cpSync(dir, copy, { recursive: true });
    return loadTree(copy);
  };
  const row = (title: string, slug?: string) =>
    `    {\n      year: 2012,\n${slug ? `      slug: '${slug}',\n` : ''}      title: '${title}',\n    },\n`;

  it('writes slugs and aliases, and a second run changes no file', async () => {
    const baseDir = seed(row('Red arrives', 'red-arrives') + row('The scarf', 'the-scarf'));
    const headDir = seed(
      row('Red arrives', 'red-arrives') +
        row('The scarf, retold', 'the-scarf') +
        row('A new story'),
    );
    const base = await loadTree(baseDir);
    const plan = planStamp({ head: await loadTree(headDir), base, today: '2026-12-20' });
    expect(await applyStamp(plan, headDir)).toEqual({ files: 2, skipped: [] });

    const text = readFileSync(path.join(headDir, 'content', 'red.mjs'), 'utf8');
    expect(text).toContain(
      "      slug: 'a-new-story',\n      publishedOn: '2026-12-20',\n      title: 'A new story',",
    );
    expect(text.match(/publishedOn/g)).toHaveLength(1);
    expect(readFileSync(path.join(headDir, 'story-ledger.mjs'), 'utf8')).toContain(
      "    'vault-red-the-scarf': 'the-scarf',\n  },",
    );

    const stamped = await reread(headDir);
    expect(stamped.moments.every((m) => m.explicit)).toBe(true);
    expect(storyNameErrors(stamped)).toEqual([]);
    expect(storyHistoryErrors(base, stamped)).toEqual([]);
    const again = planStamp({ head: stamped, base, today: '2026-12-21' });
    expect(again).toEqual(NONE);
    expect(await applyStamp(again, headDir)).toEqual({ files: 0, skipped: [] });
    expect(readFileSync(path.join(headDir, 'content', 'red.mjs'), 'utf8')).toBe(text);
  });

  it('skips and names a row written on one line, and still stamps the row beside it', async () => {
    const oneLine = "    { year: 2012, title: 'Squeezed onto one line' },\n";
    const baseDir = seed(row('Red arrives', 'red-arrives'));
    const headDir = seed(row('Red arrives', 'red-arrives') + oneLine + row('A new story'));
    const base = await loadTree(baseDir);
    const plan = planStamp({ head: await loadTree(headDir), base, today: '2026-12-20' });
    const result = await applyStamp(plan, headDir);
    expect(result.files).toBe(1);
    expect(result.skipped).toEqual([
      {
        file: 'red.mjs',
        index: 1,
        fields: { slug: 'squeezed-onto-one-line', publishedOn: '2026-12-20' },
        reason: 'row 1 has no title line',
      },
    ]);
    const text = readFileSync(path.join(headDir, 'content', 'red.mjs'), 'utf8');
    expect(text).toContain("      slug: 'a-new-story',\n      publishedOn: '2026-12-20',");
    expect(text).toContain(oneLine);

    // The skipped row still works under the slug the rule gives it, and is asked for again.
    const stamped = await reread(headDir);
    expect(storyNameErrors(stamped)).toEqual([]);
    expect(storyHistoryErrors(base, stamped)).toEqual([]);
    expect(planStamp({ head: stamped, base, today: '2026-12-20' }).slugs).toEqual([
      { file: 'red.mjs', index: 1, slug: 'squeezed-onto-one-line', was: null },
    ]);
  });
});
