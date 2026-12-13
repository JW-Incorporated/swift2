import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadTree } from './lib/seed-moments.mjs';
import { applyStamp, planStamp } from './stamp-moments.mjs';

// A row the writer would place wrongly must cost only itself (review of #7652):
// the proof used to fail for the whole file, and nothing in it was stamped.
describe('applyStamp, with a row whose text misleads the writer', () => {
  const dirs: string[] = [];
  afterAll(() => dirs.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const seed = (rows: string) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'stamp-rows-'));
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
  const row = (title: string, slug?: string) =>
    `    {\n      year: 2012,\n${slug ? `      slug: '${slug}',\n` : ''}      title: '${title}',\n    },\n`;

  it('skips a row with a line starting `title:` inside a template literal, and stamps the rest', async () => {
    const tricky =
      "    {\n      year: 2012,\n      title: 'A note in backticks',\n      snippet: `She wrote:\n  title: track five\n`,\n    },\n";
    const baseDir = seed(row('Red arrives', 'red-arrives'));
    const headDir = seed(row('Red arrives', 'red-arrives') + tricky + row('A new story'));
    const base = await loadTree(baseDir);
    const plan = planStamp({ head: await loadTree(headDir), base, today: '2026-12-20' });

    const result = await applyStamp(plan, headDir);
    expect(result.files).toBe(1);
    expect(result.skipped).toEqual([
      {
        file: 'red.mjs',
        index: 1,
        fields: { slug: 'a-note-in-backticks', publishedOn: '2026-12-20' },
        reason: 'writing it would change something else in the row',
      },
    ]);
    const text = readFileSync(path.join(headDir, 'content', 'red.mjs'), 'utf8');
    expect(text).toContain("      slug: 'a-new-story',\n      publishedOn: '2026-12-20',");
    expect(text).toContain(tricky);

    const copy = mkdtempSync(path.join(os.tmpdir(), 'stamp-rows-'));
    dirs.push(copy);
    cpSync(headDir, copy, { recursive: true });
    const stamped = await loadTree(copy);
    expect(stamped.moments[1].item.snippet).toBe('She wrote:\n  title: track five\n');
    expect(planStamp({ head: stamped, base, today: '2026-12-20' }).slugs).toEqual([
      { file: 'red.mjs', index: 1, slug: 'a-note-in-backticks', was: null },
    ]);
  });
});
