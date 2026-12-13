// URL shapes for the findable pages (docs/specs/2026-12-12-findable-pages.md).
// Dependency-free on purpose: client components link with these, and must not
// pull the page models in `findable.ts` (vault content, tracks) into a bundle.

/** The era's own page. */
export function eraPath(eraId: string): string {
  return `/era/${eraId}`;
}

/** The same era inside the full experience (the reader's existing deep link). */
export function eraExperiencePath(eraId: string): string {
  return `/?era=${eraId}`;
}

/** A story's own page. `slug` is the moment's permanent name (spec §3). */
export function storyPath(slug: string): string {
  return `/story/${slug}`;
}

/** The same moment inside the full experience (the reader's existing deep link). */
export function storyExperiencePath(slug: string): string {
  return `/?item=${encodeURIComponent(slug)}`;
}
