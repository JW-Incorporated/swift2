// Reels made by hand that tell more than the studio's rules allow. The owner named each one himself, and
// only his own ✅ on its video may approve it: Tree's stamp never counts for one (lib/reel-item.mjs).
// Everything such a reel may show is written out here, so it cannot grow without a change to this file.
//
// Leaf module: lib/reel-item.mjs reads it for the approval and studio/by-hand.mjs for the film.

/**
 * By timeline id. `track`: its music. `stories`: the only stories it shows, each with the phrase of its record
 * that may stay unread by the topic rules, or null. `chapters`: the only solo chapters of "Blank Spaces" it
 * names or opens. `texts`: every word it adds, in order; `lifted`: the ones that speak of her private life.
 */
export const OWNER_ONLY_REELS = Object.freeze({
  'blank-spaces': {
    track: 'neon-drive.0.0.1989.32',
    stories: {
      // The word is about a caricature in the papers: "once she stopped feeling attacked by it".
      'vault-1989-blank-space-and-the-joke-half-the-audience-missed': 'stopped feeling attacked by it',
      'vault-speak-now-mean-wins-two-grammys-the-same-night': null,
      'vault-1989-1989-becomes-her-third-million-copy-opening-week': null,
    },
    chapters: ['single-2011', 'single-2013'],
    texts: [
      'Blank Space came out. She was dating ______',
      'Blank Space came out. She was dating nobody.',
      'We call that a blank space.',
      'Tap it. The songs fall out.',
      'In another, Mean won two Grammys.',
      'Blank never meant empty.',
      'Send this to your single friend.',
      'longlivets.com',
      'made by fans',
    ],
    lifted: ['Blank Space came out. She was dating ______', 'Blank Space came out. She was dating nobody.'],
  },
});

const flat = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The id of the hand-made reel this queue item is, or null. Its name can be chosen freely when it is queued, so
 * its lifted words, and a story only it may tell, give it away as well.
 */
export function ownerOnlyReel(item) {
  if (item?.mediaKind !== 'reel') return null;
  const said = flat([item.onScreenText ?? []].flat().join(' '));
  const sources = [item.sources ?? []].flat();
  for (const [id, { stories, lifted }] of Object.entries(OWNER_ONLY_REELS)) {
    const own = Object.keys(stories).filter((story) => stories[story]);
    if (item.reelId === id || String(item.reelId).startsWith(`${id}-`) || lifted.some((line) => said.includes(flat(line))) || own.some((story) => sources.includes(story))) return id;
  }
  return null;
}
