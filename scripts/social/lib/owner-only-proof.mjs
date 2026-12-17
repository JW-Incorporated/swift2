// What stands behind a reel of owner-only-reels.mjs beyond its stories, as text for the independent judge. Such a
// reel speaks of chapters of "Blank Spaces", and a chapter is no story, so `sources` cannot name it. All of this is
// read from the checkout the judge runs in (main), never from the draft, and it is evidence only: the judge still
// decides whether a claim is backed.
import { RELATIONSHIPS } from '../../../supabase/seed/lenses/relationships.mjs';
import { SINGLE_PERIODS } from '../../../supabase/seed/lenses/single-periods.mjs';
import { OWNER_ONLY_REELS, ownerOnlyReel } from './owner-only-reels.mjs';

const CHAPTERS = new Map([...SINGLE_PERIODS, ...RELATIONSHIPS].map((chapter) => [chapter.id, chapter]));

export function chapterText(id, extra = []) {
  const chapter = CHAPTERS.get(id);
  if (!chapter) throw new Error(`"${id}" is not a chapter of "Blank Spaces", so the judge cannot be shown what stands behind it`);
  const { name, start, end, songs, note, context, sources } = chapter;
  const from = (sources ?? extra).map((s) => [`${s.name}, ${s.url}`, s.says].filter(Boolean).join(': '));
  return [
    `CHAPTER ${id} of the site's "Blank Spaces" timeline: ${name ? `with ${name}` : 'she was single'}, ${start} to ${end ?? 'today'}`,
    `Songs the site files in it: ${songs.map((song) => song.title).join(', ') || 'none'}`,
    note && `Note: ${note}`,
    context && `Context: ${context}`,
    from.length > 0 && `Sources: ${from.join(' | ')}`,
  ].filter(Boolean).join('\n');
}

/** The whole map in numbers, the list the film shows, and the chapters this reel names, or '' for every other reel. */
export function ownerOnlyProof(item) {
  const reel = OWNER_ONLY_REELS[ownerOnlyReel(item)];
  if (!reel) return '';
  const { chapters, rows, sources = {} } = reel;
  const all = [...CHAPTERS.values()].sort((a, b) => a.start.localeCompare(b.start));
  const songs = all.reduce((sum, chapter) => sum + chapter.songs.length, 0);
  return [
    `"Blank Spaces" is the site's timeline of her relationships, named after her song: who, when, how long, the stretches she was single, and the songs the site files in each. It has ${RELATIONSHIPS.length} relationships, ${SINGLE_PERIODS.length} single stretches and ${songs} songs.`,
    rows && `The list the film shows: ${all.slice(all.findIndex(({ id }) => id === rows)).map(({ name, start, end }) => `${name ?? 'Solo'} ${start} to ${end ?? 'today'}`).join('; ')}`,
    ...chapters.map((id) => chapterText(id, sources[id])),
  ].filter(Boolean).join('\n\n');
}
