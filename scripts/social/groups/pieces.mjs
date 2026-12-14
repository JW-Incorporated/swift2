// The pieces: what a fan would type in a group, one or two short lines with one easy question. A
// person or a model writes a piece once; code checks it every time it is used (./build.mjs).
//
// id, type ('hello' | 'question' | 'site'), why (why a member would care)
// facts     [{ story, quote }]: the story's slug, and words that stand in its BODY exactly. Never
//           the headline or the lead: those have been wrong where the body was right
//           A plain question has none
// wordings  [{ open }]: no text is ever used twice. Write names and titles with a capital: that is
//           how the fact check finds them. The post itself goes out in small letters.
//           {years:slug} becomes the whole years since that story
// on 'MM-DD' or season ['MM-DD', 'MM-DD']: when it fits
// own       { word: reason }: a number, name or "first" that is ours and not a fact
//
// It goes out under a real person's name. A light opinion is fine ("I'm going with ..."), because
// that person reads and edits every post. Never a life: no show attended, no years as a fan, no
// family, no memory. A fact only as something to talk about, never as a list or
// a lesson, and never as the opening line: that reads like a trivia page. Nothing about family.
// Read it as a suspicious admin would. If nobody would type it, it is not finished.
import { CHAT_PIECES } from './pieces-chat.mjs';
import { SONG_PIECES } from './pieces-songs.mjs';
import { STAGE_PIECES } from './pieces-stage.mjs';

export const PIECES = [...SONG_PIECES, ...STAGE_PIECES, ...CHAT_PIECES];
export const pieceById = (id, pieces = PIECES) => pieces.find((piece) => piece.id === id) ?? null;

/** Does the piece fit this day of the year? Seasons do not cross New Year. */
export function inSeason({ on, season }, day) {
  const monthDay = day.slice(5);
  if (on) return on === monthDay;
  return !season || (season[0] <= monthDay && monthDay <= season[1]);
}
