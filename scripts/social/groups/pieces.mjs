// The pieces: posts worth reading for someone who never visits the site. A person or a model
// writes a piece once; code checks it every time it is used (./build.mjs).
//
// id, type ('question' | 'timeline' | 'then-now'), why (why a member would care)
// facts     [{ story, quote }]: the story's slug, and words that stand in its BODY exactly. Never
//           the headline or the lead: those have been wrong where the body was right
// rows      [{ story, say, label? }]: the lines of a timeline. `dates` says which date code puts
//           in front: 'year', 'month' or 'none' (then `label` stands there)
// wordings  [{ open, close? }]: at least two, because no text is ever used twice.
//           {years:slug} becomes the whole years since that story
// on 'MM-DD' or season ['MM-DD', 'MM-DD']: when it fits
// own       { word: reason }: a number, name or "first" that is ours and not a fact
//
// Write it the way a fan talks in a group: short and plain. No "I" and no "we", and no feeling or
// memory either ("still not over", "while we were in school"): those are for the person who posts
// to add. A question only where one belongs, never one we know the answer to, and no orders.
// Read it as a member would. If it would embarrass you, it is not finished.
import { SONG_PIECES } from './pieces-songs.mjs';
import { STAGE_PIECES } from './pieces-stage.mjs';

export const PIECES = [...SONG_PIECES, ...STAGE_PIECES];
export const pieceById = (id, pieces = PIECES) => pieces.find((piece) => piece.id === id) ?? null;

/** Does the piece fit this day of the year? Seasons do not cross New Year. */
export function inSeason({ on, season }, day) {
  const monthDay = day.slice(5);
  if (on) return on === monthDay;
  return !season || (season[0] <= monthDay && monthDay <= season[1]);
}
