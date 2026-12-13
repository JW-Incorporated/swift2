// `coveredBy: '<slug>'` on a seed row (spec docs/specs/2026-12-12-findable-pages.md
// §4.4): this moment is another write-up of a story that already has a page.
// It keeps its card in the reader and its `?item=` link; on the site its
// `/story/` address answers with the covering story, which prints it in full.
// `moments` are scripts/lib/seed-moments.mjs namedMoments().

/** The slug a row says covers it, or null. */
export const coveredByOf = (item) =>
  typeof item?.coveredBy === 'string' && item.coveredBy !== '' ? item.coveredBy : null;

/** Errors in one tree's `coveredBy` marks. Each is `{ at, message }`. */
export function coveredByErrors(moments) {
  const errors = [];
  const bySlug = new Map(moments.map((m) => [m.slug, m]));
  for (const m of moments) {
    if (m.item?.coveredBy === undefined) continue;
    const at = `${m.file}[${m.index}]`;
    const target = coveredByOf(m.item);
    if (target === null) {
      errors.push({ at, message: 'coveredBy must be the slug of the story that covers this one' });
      continue;
    }
    const cover = bySlug.get(target);
    if (!cover) {
      errors.push({
        at,
        message: `coveredBy "${target}" is not the slug of a live story (a renamed story is named by its new slug)`,
      });
    } else if (cover === m) {
      errors.push({ at, message: 'coveredBy names the story itself' });
    } else if (cover.item?.coveredBy !== undefined) {
      errors.push({
        at,
        message: `coveredBy "${target}" is itself covered by "${cover.item.coveredBy}": name the story that has the page`,
      });
    }
  }
  return errors;
}
