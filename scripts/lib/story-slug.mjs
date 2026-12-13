// The slug of a vault moment: its permanent public name (`/story/<slug>`,
// `?item=<slug>`), spec docs/specs/2026-12-12-findable-pages.md §3.2. A slug is
// authored once and never follows the headline again; this module only decides
// what a moment is called when nobody has named it yet. It does not use
// `slugify` (scripts/lib/longlive-sync-shared.mjs): ids keep that rule.
import { SLUG_TO_ERA_ID } from './longlive-sync-shared.mjs';

export const STORY_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const STORY_SLUG_MAX = 72;

const JOINING = new Set(
  'a an the and or but of to in on at for with by from as is her his its their she he it that this onto into over after before than about during under while when who which'.split(
    ' ',
  ),
);

export const eraIdOf = (eraSlug) => SLUG_TO_ERA_ID[eraSlug] ?? eraSlug;

function words(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’‘"“”]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/**
 * The slug a headline gets by rule, before clashes are resolved: its own
 * words, whole, at most STORY_SLUG_MAX characters. No era prefix: a moment
 * filed under one era is often about another's album, and a corrected date can
 * move it. A headline too long is cut at its last dash, colon, semicolon or
 * comma that fits and leaves three words or more; failing that at a whole
 * word, without ending on half a phrase.
 */
export function storySlug(title) {
  const clauses = String(title ?? '')
    .split(/\s[—–-]\s|[—–:;]|,(?!\d)/)
    .map(words)
    .filter((clause) => clause.length > 0);
  const all = clauses.flat();
  const fits = (kept) => kept.join('-').length <= STORY_SLUG_MAX;
  if (all.length === 0) return 'story';
  if (fits(all)) return all.join('-');

  for (let n = clauses.length - 1; n >= 1; n--) {
    const run = clauses.slice(0, n).flat();
    if (run.length >= 3 && fits(run)) return run.join('-');
  }
  let kept = [];
  for (const word of all) {
    if (!fits([...kept, word])) break;
    kept.push(word);
  }
  if (kept.length === 0) return all[0].slice(0, STORY_SLUG_MAX);
  for (let back = 3; back >= 1; back--) {
    const at = kept.length - back;
    if (at >= 3 && JOINING.has(kept[at])) {
      kept = kept.slice(0, at);
      break;
    }
  }
  while (kept.length > 2 && JOINING.has(kept.at(-1))) kept.pop();
  return kept.join('-');
}

/** `base`, or `base` with the event's year, then month, then day, then -2, -3…: the first not in `taken`. */
export function claimStorySlug(base, { year, month, day } = {}, taken) {
  const pad = (n) => String(n).padStart(2, '0');
  const dated = [];
  if (year) dated.push(`${base}-${year}`);
  if (year && month) dated.push(`${base}-${year}-${pad(month)}`);
  if (year && month && day) dated.push(`${base}-${year}-${pad(month)}-${pad(day)}`);
  let slug = [base, ...dated].find((candidate) => !taken.has(candidate));
  for (let n = 2; !slug; n++) if (!taken.has(`${base}-${n}`)) slug = `${base}-${n}`;
  taken.add(slug);
  return slug;
}

/**
 * The slug one row goes by when it is looked at alone: its authored slug, else
 * the rule's. Good enough for a gate's key on a row nobody has stamped yet;
 * `effectiveSlugs` is the collision-aware version for whole files.
 */
export const effectiveSlug = (item) =>
  typeof item?.slug === 'string' && item.slug ? item.slug : storySlug(item?.title);

/**
 * The slug of every row of every era file: authored ones as they are, the rest
 * by rule, each unique against every authored slug and everything `reserved`
 * (retired names, video slugs, ids). `files` is `[{ items }]`; the
 * result is one array of slugs per file, in row order.
 */
export function effectiveSlugs(files, reserved = []) {
  const taken = new Set(reserved);
  for (const { items } of files) {
    for (const item of items ?? [])
      if (typeof item?.slug === 'string' && item.slug) taken.add(item.slug);
  }
  return files.map(({ items }) =>
    (items ?? []).map((item) =>
      typeof item?.slug === 'string' && item.slug
        ? item.slug
        : claimStorySlug(storySlug(item?.title), item, taken),
    ),
  );
}
