// URL shapes for the findable pages (docs/specs/2026-12-12-findable-pages.md),
// and the one phrase that names an era in a link to them.
// Dependency-free on purpose: client components and the request proxy use these,
// and must not pull the page models in `findable.ts` (vault content, tracks) into a bundle.

/** "Fearless era", "Tortured Poets Department era", "debut era" — reads after "Taylor Swift’s" or "The". */
export function eraPhrase(era: { id: string; name: string }): string {
  if (era.id === 'debut') return 'debut era';
  return `${era.name.replace(/^The\s+/, '')} era`;
}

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

/** Every song, by album (docs/specs/2026-12-24-growth.md). */
export const SONGS_PATH = '/songs';

/** A song's own page. `slug` is the track's permanent name in the track guide. */
export function songPath(slug: string): string {
  return `/song/${slug}`;
}

/** The same song inside the full experience (the reader's existing `?song=` deep link). */
export function songExperiencePath(trackKey: string): string {
  return `/?song=${encodeURIComponent(trackKey)}`;
}

/** The Blank Spaces page: the Love Story thread's relationship timeline. */
export const BLANK_SPACES_PATH = '/blank-spaces';

/** Where a link to a thread goes: its own page when it has one, else the reader's `?lens=` deep link. */
export function threadPath(threadId: string): string {
  return threadId === 'love-story' ? BLANK_SPACES_PATH : `/?lens=${threadId}`;
}

/** The Sky: every story as a star in one galaxy (docs/specs/2026-12-23-the-sky.md). */
export const SKY_PATH = '/sky';

/**
 * A place in the Sky. The view rides after `#` (`parseSkyHash` in `sky-data.ts` reads it), so
 * every one of these is the same page with the same canonical.
 */
export function skyStarPath(slug: string): string {
  return `${SKY_PATH}#star=${encodeURIComponent(slug)}`;
}
export function skyEraPath(eraId: string): string {
  return `${SKY_PATH}#era=${encodeURIComponent(eraId)}`;
}
export function skyThreadPath(threadId: string): string {
  return `${SKY_PATH}#thread=${encodeURIComponent(threadId)}`;
}

/** The same moment inside the full experience (the reader's existing deep link). */
export function storyExperiencePath(slug: string): string {
  return `/?item=${encodeURIComponent(slug)}`;
}
