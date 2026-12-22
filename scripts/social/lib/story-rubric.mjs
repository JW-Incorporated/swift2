// How the judge and the peer reviewer are told to read a daily STORY (docs/social/stories.md).
//
// WHY. Both rubrics were written for captions: lowercase, first-person fan gush, no stock question lead. A story has
// no caption. Its words are drawn on the still, and most are fixed by the format: the label at the top ("On this day",
// "This or that"), the line that asks for a reply, a headline copied from the archive. Read as a caption, every
// story fails for being what a story is. The one story the judge has scored so far (PR #7896, 2026-12-19) got
// formula 3 with "a stock this-or-that quiz lead with a reply call to action. That's normal for a story, but it's
// still one clear formula frame", onVoice 3 for "no gush or first-person warmth", and from the peer reviewer voice 2
// for "Title case, flat punctuation and the 'Reply with your pick' call to action". The peer reviewer was never told
// it was a story at all, and its platform line read "undefined".
//
// WHAT THIS DOES NOT DO. No threshold moves: a story still needs 4 on every score, 4 on engaging and voice, and every
// check on the still. These lines say which words are the format's and which were chosen for this one still, and
// that the chosen ones are what is scored. A dull question still fails, and both texts say so.
//
// Leaf module: only lib/story-item.mjs, so judge-drafts.mjs can load it without the story judge's picture code.
import { PICK_NOTE, STORY_LABELS, isStoryItem } from './story-item.mjs';

const LABELS = Object.values(STORY_LABELS).map((l) => `"${l}"`).join(', ');

/** The opening of the story judge's prompt (lib/story-judge.mjs puts the caption rubric above it and the checks below). */
export const STORY_INTRO = [
  'This post is a STORY: one still, gone after 24 hours. Both attached images show the same still, in full and at phone size. It has no caption: the text given as the caption is the list of words on the still. Most of them are copied or fixed and meant to be plain, so judge by whether a fan would be glad to see this still. It may ask for a reply; it cannot have a link or a poll.',
  `The four dimensions above were written for captions, so read them for a still like this. The label at the top (${LABELS}) and the line that asks for a reply are the same on every story of their kind, and a headline is copied from the archive. Fixed and copied words are not a formula frame, and being plain does not make them a brand or announcement voice. A "${STORY_LABELS.pick}" still IS a question with two things to pick between: that is the format, not "a question or quiz lead used by reflex".`,
  'Score onVoice and formula on what was chosen for this one still: the question and the two things it sets against each other, or the moment it brings back. A question no fan would care to answer, two things that do not belong together, a moment told like a press line, or a still any brand could post about any artist still scores 3 or lower.',
].join('\n');

/**
 * The peer reviewer's PIECE line for a story, '' for anything else. The reviewer sees only words, so it has to be
 * told that they are drawn on a still and which of them the format fixes. Those come from the format's own constants,
 * never from the draft: a `day` story's note is copied from its archive story and differs every day.
 */
export function storyPeerPiece(item) {
  if (!isStoryItem(item)) return '';
  const kind = item.slides?.[0]?.kind;
  const pick = kind === 'pick';
  const fixed = [Object.hasOwn(STORY_LABELS, kind ?? '') ? STORY_LABELS[kind] : null, pick ? PICK_NOTE : null].filter(Boolean).map((w) => `"${w}"`);
  const copied = pick ? '' : 'The headline, and a note under it when there is one, are copied from the archive.';
  const chosen = pick
    ? 'the question and the two things it sets against each other: would a Swiftie stop and answer it, and is it a question one fan would ask another?'
    : 'the moment it brings back: would a Swiftie stop for it, and is it one a fan would want to be reminded of?';
  return [
    'a 24-hour story: one still with no caption. The text in the caption block is every word drawn on the still, in order.',
    [fixed.length ? `${fixed.join(' and ')} ${fixed.length > 1 ? 'are' : 'is'} the same on every story of this kind.` : '', copied].filter(Boolean).join(' '),
    'Fixed or copied words, and the capitals a still is set in, are not a brand voice on their own, and the format is not generic on its own.',
    `Decide engaging and swiftieVoice on what was chosen for this still, ${chosen}`,
    'A question nobody would care to answer, or a still any brand could post about any artist, still scores 3 or lower.',
  ].join(' ');
}

/** The platform line for the peer reviewer: a story, a reel or a carousel has `targets`, not `platform`. */
export const peerPlatform = (item) => item?.platform ?? (Array.isArray(item?.targets) && item.targets.length ? item.targets.join(', ') : 'instagram');
