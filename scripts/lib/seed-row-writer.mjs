// Writes string fields into rows of an era seed file (`supabase/seed/content/
// <era>.mjs`) as text, leaving every other byte alone: the files are hand- and
// agent-authored, with comments that a re-serialise would lose. Used by the
// stamper and the one-off slug backfill. Callers must re-import the result and
// check it (`sameRowsExcept`) before keeping it.
import { isDeepStrictEqual } from 'node:util';
import { scanArray } from '../merch-engine/demotion-source-scan.mjs';

const literal = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * `edits` is `[{ index, fields: { slug: '…', publishedOn: '…' } }]`, `index`
 * being the row's position in `items`. A field the row already has is replaced
 * in place; a new one goes on its own line just above `title:`. Throws when a
 * row cannot be found or has no plain `title:` line to anchor on.
 */
export function writeRowFields(source, edits) {
  const at = source.indexOf('items: [');
  if (at === -1) throw new Error('seed file has no `items: [`');
  const { objects } = scanArray(source, at + 'items: ['.length - 1);
  let out = source;
  for (const { index, fields } of [...edits].sort((a, b) => b.index - a.index)) {
    const span = objects[index];
    if (!span) throw new Error(`row ${index} not found (file has ${objects.length} rows)`);
    let row = out.slice(span.start, span.end);
    // The row's own title is the least indented one; a nested `video.title` sits deeper.
    const indents = [...row.matchAll(/^( +)title:/gm)].map((m) => m[1]);
    if (indents.length === 0) throw new Error(`row ${index} has no title line`);
    const indent = indents.reduce((a, b) => (b.length < a.length ? b : a));
    for (const [name, value] of Object.entries(fields)) {
      const existing = new RegExp(`^${indent}${name}:[^\\n]*$`, 'm');
      const line = `${indent}${name}: ${literal(value)},`;
      if (existing.test(row)) {
        row = row.replace(existing, () => line);
      } else {
        const anchor = row.search(new RegExp(`^${indent}title:`, 'm'));
        row = `${row.slice(0, anchor)}${line}\n${row.slice(anchor)}`;
      }
    }
    out = out.slice(0, span.start) + row + out.slice(span.end);
  }
  return out;
}

/** True when `after` is `before` with nothing changed but the named fields of its rows. */
export function sameRowsExcept(before, after, names) {
  if (before.length !== after.length) return false;
  const strip = (item) =>
    Object.fromEntries(Object.entries(item).filter(([key]) => !names.includes(key)));
  return before.every((item, i) => isDeepStrictEqual(strip(item), strip(after[i])));
}

/**
 * Writes `[{ name, slug }]` into the `aliases` of the story ledger's source
 * text (supabase/seed/story-ledger.mjs): a new name goes after the ones
 * already there, a name already listed has its slug replaced in place (its
 * story was renamed). Nothing is ever removed.
 */
export function writeLedgerAliases(source, entries) {
  if (!source.includes('\n  aliases: {') || !source.includes('\n  },\n  gone:')) {
    throw new Error('story ledger has no `aliases: { … },` followed by `gone:`');
  }
  let out = source;
  for (const { name, slug } of entries) {
    const line = `\n    ${literal(name)}: ${literal(slug)},`;
    const start = out.indexOf(`\n    ${literal(name)}: `);
    if (start === -1) {
      const end = out.indexOf('\n  },\n  gone:');
      out = out.slice(0, end) + line + out.slice(end);
    } else {
      out = out.slice(0, start) + line + out.slice(out.indexOf('\n', start + 1));
    }
  }
  return out;
}
