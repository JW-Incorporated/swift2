import type { EggSource, TrackNote } from '@swift2/experience';
import { outletLabel } from '@swift2/shared';

import { knownTitles } from './sky';
import { quietTitle } from './sky-words';

// The sources a song page lists (docs/specs/2026-12-24-growth.md §2 and §3). A source's name is
// often its article's headline, and a headline can quote a line, so the name goes through the
// same rule as every other text on the page before it is printed.

export interface SongSource {
  url: string;
  /** The outlet or the article's name, with any quotation taken out; the outlet alone when nothing else is left. */
  label: string;
}

/** Sources by URL, first mention first: the note's, then the discussion's, then the dossier's. */
export function songSources(track: TrackNote): SongSource[] {
  const seen = new Map<string, EggSource>();
  for (const source of [
    ...(track.sources ?? []),
    ...(track.discussionSources ?? []),
    ...(track.dossier?.sources ?? []),
  ]) {
    if (source.url && !seen.has(source.url)) seen.set(source.url, source);
  }
  const known = knownTitles();
  return [...seen.values()].map((source) => ({
    url: source.url,
    label: quietTitle(outletLabel(source), known, outletLabel({ url: source.url })),
  }));
}
