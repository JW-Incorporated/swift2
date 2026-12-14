// Reels made by hand that tell more than the studio's rules allow. The owner named each one himself, and
// only his own ✅ on its video may approve it: Tree's stamp never counts for one (lib/reel-item.mjs).
// Everything such a reel may show is written out here, so it cannot grow without a change to this file.
//
// Leaf module: lib/reel-item.mjs reads it for the approval and studio/by-hand.mjs for the film.
import { SERIES, TEASER_TRACK, seriesException } from './blank-spaces-series.mjs';

/**
 * By timeline id. `track`: its music. `stories`: the only stories it shows, each with the phrase of its record
 * that may stay unread by the topic rules, or null. `chapters`: the only solo chapters of "Blank Spaces" it
 * names or opens. `texts`: every word it adds, in order; `lifted`: the ones that speak of her private life. `proof`: her own
 * words behind what is lifted. `films`: sha256 of each finished file
 * that may be queued; a new render adds its own. The rest of the "Blank Spaces" series has its data in
 * blank-spaces-series.mjs. Those also have `name`, the one person the site's card may name, `opens`, the one
 * chapter they may open, and `hook`, the words that give one away.
 */
export const OWNER_ONLY_REELS = Object.freeze({
  'blank-spaces': {
    track: TEASER_TRACK,
    stories: {
      // The word is about a caricature in the papers: "once she stopped feeling attacked by it".
      'vault-1989-blank-space-and-the-joke-half-the-audience-missed': 'stopped feeling attacked by it',
      'vault-speak-now-mean-wins-two-grammys-the-same-night': null,
      'vault-1989-1989-becomes-her-third-million-copy-opening-week': null,
    },
    chapters: ['single-2011', 'single-2013'],
    texts: [
      'When Blank Space dropped, she was dating ______',
      'When Blank Space dropped, she was dating nobody.',
      'We call that a blank space.',
      'Tap it. The songs fall out.',
      'This blank space: two Grammys.',
      '2011 – 2012, for Mean',
      'Blank never meant empty.',
      'Send this to your single friend.',
      'longlivets.com',
      'made by fans',
    ],
    lifted: ['When Blank Space dropped, she was dating ______', 'When Blank Space dropped, she was dating nobody.'],
    proof: {
      says: 'dating nobody',
      quote: "I just don't date",
      by: 'Taylor Swift in Rolling Stone, two months before the single: no date in a year and a half',
      date: '2014-09-08',
      url: 'https://www.refinery29.com/en-us/2014/09/74127/taylor-swift-rolling-stone',
    },
    films: ['f7b771a861caeec448e6198cfe853404eb81af4a234f2f6a4415179ed5221d5d', '41fd736df7eded09430238bbed4a157ec7938a75b58aec8a233925dc795b202f', 'b5162faa11a61f218db5164fecaf68f10d0059b0f433433b769c0a87b730bd75', 'e7f71af4b78626c7e9f5dc7ca6bf995e4afe12725887c6ba015f59211821dae4', '4cef340c722a2bb5308a7a3a6241f0f8e9e2aec259f828d9fddf7097f9a4b5e1'],
  },
  ...Object.fromEntries(Object.entries(SERIES).map(([id, reel]) => [id, seriesException(reel)])),
});

const flat = (text) => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * The id of the hand-made reel this queue item is, or null. Its name can be chosen freely when it is queued, so
 * the finished file, its lifted words, and a story only it may tell give it away as well.
 */
export function ownerOnlyReel(item) {
  if (item?.mediaKind !== 'reel') return null;
  const said = flat([item.onScreenText ?? []].flat().join(' '));
  const sources = [item.sources ?? []].flat();
  const named = ([id]) => item.reelId === id || String(item.reelId).startsWith(`${id}-`);
  const shown = ([, { stories, lifted, hook, films }]) => {
    const own = Object.keys(stories).filter((story) => stories[story]);
    return films.includes(item.video?.sha256) || [...lifted, hook ?? []].flat().some((line) => said.includes(flat(line))) || own.some((story) => sources.includes(story));
  };
  // The longest name first: every reel of the series begins with the teaser's.
  const reels = Object.entries(OWNER_ONLY_REELS).sort(([a], [b]) => b.length - a.length);
  return (reels.find(named) ?? reels.find(shown))?.[0] ?? null;
}
