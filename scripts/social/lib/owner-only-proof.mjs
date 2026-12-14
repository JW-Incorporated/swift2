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

/** The chapters this reel may name and her own words behind what it says, or '' for every other reel. */
export function ownerOnlyProof(item) {
  const reel = OWNER_ONLY_REELS[ownerOnlyReel(item)];
  if (!reel) return '';
  const { proof, chapters, sources = {} } = reel;
  return [
    `The site's "Blank Spaces" timeline has ${CHAPTERS.size} chapters. In ${SINGLE_PERIODS.length} of them she was single: the blank spaces.`,
    ...chapters.map((id) => chapterText(id, sources[id])),
    proof && `CHECKED SOURCE for "${proof.says}": "${proof.quote}" (${proof.by}; ${proof.date}; ${proof.url})`,
  ].filter(Boolean).join('\n\n');
}
