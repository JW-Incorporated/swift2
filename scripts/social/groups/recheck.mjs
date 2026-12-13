// The last look, right before Post is pressed: everything is asked again with today's clock, a
// fresh ledger, fresh switches and the current archive, and the post is built anew. It must come
// out the same, letter by letter, in the card, in the steps and in the messages. Any doubt is a no.
import { isDeepStrictEqual } from 'node:util';
import { buildPost } from './build.mjs';
import { cardFile, cardMessages } from './card.mjs';
import { dayOf } from './days.mjs';
import { pieceById } from './pieces.mjs';
import { groupById } from './registry.mjs';
import { stepsFor } from './steps.mjs';

/**
 * Who may press Post: a person, whose press is the approval of the post. A browser worker needs
 * an approval it can read, and nothing here can give one yet. Adding 'worker' is a decision for
 * docs/decisions.md, not an edit.
 */
export const MAY_PRESS = new Set(['person']);

/** Everything one card is made of. The card that was saved has to be equal to this. */
export const cardOf = (post, group) => ({ ...stepsFor(post, group), messages: cardMessages(post, group), file: cardFile(post, group) });

/** Reasons not to post now; an empty list means go. `switches` are the reasons from switchReasons(). */
export function recheck({ card, now, events, stories, switches, groups, pieces }) {
  const { post } = card;
  const reasons = [...switches];
  if (dayOf(now) !== post.day) reasons.push(`the card is for ${post.day}, and it is ${dayOf(now)}`);

  const mine = events.filter(({ postId }) => postId === post.postId).map(({ event }) => event);
  if (!mine.includes('offered')) reasons.push('this card was never offered');
  for (const done of ['pressing', 'pending', 'posted', 'skipped', 'unused', 'unanswered', 'unseen']) if (mine.includes(done)) reasons.push(`this card is already marked "${done}"; never press twice`);

  const group = groupById(post.groupId, groups);
  const piece = pieceById(post.pieceId, pieces);
  if (!group || !piece) return [...reasons, 'the group or the piece is gone'];
  const others = events.filter(({ postId, event }) => postId !== post.postId || event !== 'offered');
  const again = buildPost({ group, groups, piece, wording: post.wording, day: post.day, now, events: others, stories, site: post.namesSite });
  reasons.push(...again.reasons);
  if (again.post) {
    const fresh = JSON.parse(JSON.stringify(cardOf(again.post, group)));
    for (const part of Object.keys({ ...fresh, ...card })) if (!isDeepStrictEqual(fresh[part], card[part])) reasons.push(`the saved card is not what the builder makes now (${part}): a story, a rule or the file has changed`);
  }
  return reasons;
}
