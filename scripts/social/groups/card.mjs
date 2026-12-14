// The card for the person who posts: what, where, and why it is allowed. It uses the messages and
// the channel of the other cards that a person posts (scripts/community/**, route tree-facebook):
// the card first, then the text alone in a box so it can be copied with one press. This file only
// builds them. Nothing here sends.
import { buildTextPayload } from '../../community/awareness-message.mjs';
import { buildDraftBox } from '../../community/reply-card.mjs';
import { angleWrapBareUrls } from '../../community/discord-delivery.mjs';
import { weekday } from './days.mjs';

export const CARD_ROUTE = 'tree-facebook';
const USERNAME = 'Tree · Group posts';

const FIRST = 'This is our first post here. If you have posted in this group before, take out the words about being new.';

export function siteRule(post, group) {
  if (post.namesSite) return group.site === 'saturdays' ? 'This post names the site. That is fine on Saturdays here: post it before 2 pm Pacific time or skip it.' : 'This post names the site, and that is fine here.';
  if (group.site === 'admin-permission' && group.permission.state !== 'granted') return 'The site needs the admin\'s permission here, and we do not have it. Do not name it, in comments either.';
  if (group.site === 'never') return 'No promotion in this group. Do not name the site, in comments either.';
  return 'This post does not name the site. Keep it out of the comments too.';
}

/** The card as lines of text: for Discord and for the file. */
export const cardLines = (post, group) => [
  `**Group post for ${weekday(post.day)}, ${post.day}**`,
  `${group.name} (${group.access})`,
  group.url,
  '',
  `Why this one: ${post.why}`,
  `Rules read ${group.rulesReadOn}${group.rulesRead === 'part' ? ', only in part: look at them before you post' : ''}. ${siteRule(post, group)}`,
  ...(post.first ? [FIRST] : []),
  '',
  `Text only, no photo.${post.namesSite ? ' Facebook will show a link preview: take it away with the X.' : ''}`,
  'Post it today or skip it. Skipping is fine, and skip it when something sad is going on in the group.',
  'Post from your own profile. Change any word that does not sound like you, but not the facts. How you feel about it is yours to add.',
  `If someone asks whether you work on a fan site, say yes${post.namesSite ? '' : ', without its name'}.`,
  'Afterwards tell Claude: posted, waiting for an admin, not posted, removed, or any warning from Facebook.',
];

/** The messages of one card, in order, ready for routedPost(CARD_ROUTE, ...). */
export function cardMessages(post, group) {
  const { text: box, trimmed } = buildDraftBox(post.text);
  if (trimmed) throw new Error('the post does not fit in one message');
  return [angleWrapBareUrls(cardLines(post, group).join('\n')), box].map((content) => buildTextPayload({ content, username: USERNAME }));
}

/** The same card as one readable file. */
export const cardFile = (post, group) => [...cardLines(post, group), '', '--- text to copy ---', post.text, ''].join('\n');
