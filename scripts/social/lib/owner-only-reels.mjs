// Reels made by hand that tell more than the studio's rules allow. The owner named each one himself, and
// only his own ✅ on its video may approve it: Tree's stamp never counts for one (lib/reel-item.mjs).
// Everything such a reel may show is written out here, so it cannot grow without a change to this file.
//
// Leaf module: lib/reel-item.mjs reads it for the approval and studio/by-hand.mjs for the film.
import { HIDDLESTON_SOURCES, SERIES, TEASER_TRACK, seriesException } from './blank-spaces-series.mjs';

/**
 * By timeline id. `track`: its music. `stories`: the only stories it shows, each with the phrase of its record
 * that may stay unread by the topic rules, or null. `tells`: those its words stand on. `chapters`: the only chapters
 * of "Blank Spaces" it names, `opens`: those of them it opens, `rows`: where the site's list may begin. `name`: who
 * the site may name in the film. `sources`: what stands behind a chapter the site gives no source for. `texts`: every
 * word it adds, in order; `lifted`: the ones that speak of her private life. `hook`: the words that give one away.
 * `bare`: the lifted lines that state nothing to count. `films`: sha256 of each finished file that may be queued; a new
 * render adds its own. `retired`: files that may not be queued any more, kept so that they are still recognised. The rest of the series has
 * its data in blank-spaces-series.mjs.
 */
export const OWNER_ONLY_REELS = Object.freeze({
  'blank-spaces': {
    track: TEASER_TRACK,
    stories: {
      // The word is about a caricature in the papers: "once she stopped feeling attacked by it".
      'vault-1989-blank-space-and-the-joke-half-the-audience-missed': 'stopped feeling attacked by it',
      'vault-1989-1989-becomes-her-third-million-copy-opening-week': null,
    },
    tells: ['vault-1989-1989-becomes-her-third-million-copy-opening-week'],
    chapters: ['rel-hiddleston', 'rel-alwyn', 'single-2013'],
    opens: ['rel-alwyn', 'single-2013'],
    rows: 'rel-harris',
    name: ['Calvin Harris', 'Tom Hiddleston', 'Joe Alwyn', 'Travis Kelce'],
    sources: {
      'rel-hiddleston': HIDDLESTON_SOURCES,
      'rel-alwyn': SERIES['blank-spaces-rel-alwyn'].sources['rel-alwyn'],
    },
    texts: [
      'Taylor’s dating history, to scale.',
      'Tom Hiddleston: three months.',
      'Joe Alwyn: six years.',
      'Tap it. The songs fall out.',
      'Two years single: 1989 came out.',
      '10 relationships, 8 single stretches.',
      '39 songs, each in its place',
      'Blank Spaces, named after the song.',
      'longlivets.com',
      'made by fans',
    ],
    lifted: [
      'Taylor’s dating history, to scale.',
      'Tom Hiddleston: three months.',
      'Joe Alwyn: six years.',
      'Two years single: 1989 came out.',
      '10 relationships, 8 single stretches.',
    ],
    bare: ['Taylor’s dating history, to scale.'],
    films: ['b2337bbda8014f420a13b12672d2765da5ae2113251f333f7232254f795c6e5d'],
    retired: ['f7b771a861caeec448e6198cfe853404eb81af4a234f2f6a4415179ed5221d5d', '41fd736df7eded09430238bbed4a157ec7938a75b58aec8a233925dc795b202f', 'b5162faa11a61f218db5164fecaf68f10d0059b0f433433b769c0a87b730bd75', 'e7f71af4b78626c7e9f5dc7ca6bf995e4afe12725887c6ba015f59211821dae4', '4cef340c722a2bb5308a7a3a6241f0f8e9e2aec259f828d9fddf7097f9a4b5e1', '16c94d7a02a631cfcf0116b6cca98fc0d5fbffc0a6618a5accd323729f2653fb'],
  },
  ...Object.fromEntries(Object.entries(SERIES).map(([id, reel]) => [id, seriesException(reel)])),
});

const flat = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The id of the hand-made reel this queue item is, or null. Its name can be chosen freely when it is queued, so
 * the finished file, its lifted words, and its stories give it away as well: one that its words stand on or that
 * is excused only for it, or two of those it shows. One shown picture alone proves nothing, any reel may use it.
 * Too wide is the safe side: the owner is asked himself.
 */
export function ownerOnlyReel(item) {
  if (item?.mediaKind !== 'reel') return null;
  const said = flat([item.onScreenText ?? []].flat().join(' '));
  const sources = [item.sources ?? []].flat();
  const named = ([id]) => item.reelId === id || String(item.reelId).startsWith(`${id}-`);
  const shown = ([, { stories, tells = [], lifted, hook, films, retired }]) => {
    const uses = Object.keys(stories).filter((story) => sources.includes(story));
    const told = uses.some((story) => stories[story]) || tells.some((story) => sources.includes(story)) || uses.length > 1;
    return [...films, ...retired].includes(item.video?.sha256) || [...lifted, hook ?? []].flat().some((line) => said.includes(flat(line))) || told;
  };
  // The longest name first: every reel of the series begins with the teaser's.
  const reels = Object.entries(OWNER_ONLY_REELS).sort(([a], [b]) => b.length - a.length);
  return (reels.find(named) ?? reels.find(shown))?.[0] ?? null;
}

/** "Blank Spaces" is the whole map and "Blank Space" a song. These words make it one single stretch. */
const ONE_GAP = /\b(?:an?|this|these|another|older|next|every|each|her|\d+|two|three|four|five|six|seven|eight|nine|ten) blank spaces?\b/i;

/** Why a hand-made reel may not be queued, whoever approves it, or null. */
export function ownerOnlyFault(item) {
  const id = ownerOnlyReel(item);
  if (!id) return null;
  if (Object.values(OWNER_ONLY_REELS).some(({ retired }) => retired.includes(item.video?.sha256))) return 'video.sha256: this version was retired (lib/owner-only-reels.mjs) and may not be queued.';
  // A chapter that has not ended is counted to the day of the render: its words stop being true on a later day.
  const { until } = OWNER_ONLY_REELS[id];
  const day = String(item.scheduledAt ?? item.postedAt ?? '').slice(0, 10);
  if (until && (!day || day > until)) return `scheduledAt: ${id} counts a chapter that has not ended, and its words are true only up to ${until}; render it again for a later day.`;
  const gap = ONE_GAP.exec([item.title, item.body, ...[item.onScreenText ?? []].flat()].join('\n'));
  return gap && `"${gap[0]}": "Blank Spaces" is the name of the whole map, never of a single stretch.`;
}
