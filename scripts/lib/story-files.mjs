// One new story, one new file (docs/decisions.md 2026-12-21, docs/agents/content-shift.md "Where a new story goes").
//
// supabase/seed/content holds, per era, the era file `<era>.mjs` and any number of story files
// `<era>.<YYYY-MM-DD>-<name>.mjs`. Both have the same shape, `{ eraSlug, items }`. A new story is written as a new
// story file; the era file takes no new rows. Two content PRs that each add a story therefore never touch the same
// lines, which is what kept #7857 and #7886 in conflict for four days in December 2026: every daily run appended
// at the same last line of the same 20,000-line file.
//
// Every loader that lists the folder already takes each `.mjs` in it and reads `eraSlug` from the file, so a story
// file needs nothing from them. The few that go by file name use the helpers below.
import { readdirSync } from 'node:fs';

/** `<era>.<YYYY-MM-DD>-<name>.mjs` → [, era, date, name]. */
export const STORY_FILE = /^([a-z0-9-]+)\.(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.mjs$/;

/** The era a content seed file belongs to, by its name: everything before the first dot. null for `_helpers`. */
export function eraOfFile(name) {
  const base = String(name).split(/[\\/]/).pop();
  if (!base.endsWith('.mjs') || base.startsWith('_')) return null;
  return base.split('.')[0] || null;
}

/** Is this an era file (`<era>.mjs`), which takes no new rows? */
export const isEraFile = (name) => eraOfFile(name) !== null && String(name).split(/[\\/]/).pop() === `${eraOfFile(name)}.mjs`;

/** The content seed files of one era in `dir`, the era file first, then its story files in name (date) order. */
export function filesOfEra(dir, era, list = readdirSync) {
  const mine = list(dir).filter((name) => eraOfFile(name) === era);
  return [...mine.filter(isEraFile), ...mine.filter((name) => !isEraFile(name)).sort()];
}

/** Era file first, then story files by name: the order every id and tie is settled in, on any file system. */
export function byEraThenStory(a, b) {
  const [eraA, eraB] = [eraOfFile(a) ?? '', eraOfFile(b) ?? ''];
  if (eraA !== eraB) return eraA < eraB ? -1 : 1;
  if (isEraFile(a) !== isEraFile(b)) return isEraFile(a) ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * What is wrong with the story files of a loaded tree (scripts/lib/seed-moments.mjs `loadTree`): `[{ at, message }]`.
 * A story file must be named by the rule, must say the era its name says, and may not hold a story whose id an
 * earlier file of the era already has: ids come from titles, the site numbers a second one `-2`, and which row
 * got the number would then hang on the order files are read in.
 */
export function storyFileErrors({ files, moments }) {
  const errors = [];
  for (const { file, eraSlug, items } of files) {
    if (isEraFile(file)) continue;
    const named = STORY_FILE.exec(file);
    if (!named) errors.push({ at: file, message: `a story file is named <era>.<YYYY-MM-DD>-<name>.mjs, lower case with hyphens (docs/agents/content-shift.md "Where a new story goes")` });
    else if (named[1] !== eraSlug) errors.push({ at: file, message: `the file name says era "${named[1]}" but the file says eraSlug "${eraSlug}"` });
    if (items.some((item) => item?.eraSlug && item.eraSlug !== eraSlug)) errors.push({ at: file, message: 'a story file holds one era; a row here may not carry its own eraSlug' });
  }
  const firstAt = new Map();
  for (const m of [...moments].sort((a, b) => byEraThenStory(a.file, b.file) || a.index - b.index)) {
    const key = `${m.eraSlug}\n${m.id}`;
    const first = firstAt.get(key);
    if (first && first.file !== m.file) errors.push({ at: `${m.file}[${m.index}]`, message: `this story gets the id "${m.id}", which ${first.file}[${first.index}] already has. Is it the same story? Then add to that row. If not, give it its own title.` });
    else if (!first) firstAt.set(key, m);
  }
  return errors;
}

/**
 * Era files that hold more rows than at the base: `[{ at, message }]`. `base` and `head` are loaded trees. A new
 * story in the era file is what makes two content PRs conflict, so it is refused; a changed or removed row is fine.
 */
export function eraFileGrowth(base, head) {
  const count = (tree) => new Map(tree.files.filter((f) => isEraFile(f.file)).map((f) => [f.file, f.items.length]));
  const before = count(base);
  return [...count(head)]
    .filter(([file, rows]) => before.has(file) && rows > before.get(file))
    .map(([file, rows]) => ({
      at: file,
      message: `${file} has ${rows - before.get(file)} more row(s) than the base. A new story goes in its own file, supabase/seed/content/${file.replace(/\.mjs$/, '')}.<YYYY-MM-DD>-<name>.mjs (same shape: { eraSlug, items: [ … ] }), so that two content PRs never edit the same lines. See docs/agents/content-shift.md "Where a new story goes".`,
    }));
}
