// Which groups and which posts the comments page may use. Pure functions. A hit here costs one
// post; it accuses nobody. The model gets the posts that are left and skips again (./write.mjs).
import { POST_LANGUAGE, RULES_MAX_AGE_DAYS, rulesAge, sameAdmin } from '../registry.mjs';
import { FEUDS, PAST_ROMANCES } from '../../links/entities.mjs';
import { escapeRe, plain } from '../../links/text.mjs';
import { SENSITIVE, sharedGate } from '../../links/topics.mjs';
import { dayOf } from '../days.mjs';

const HOUR_MS = 3_600_000;
const FRESH_MS = 48 * HOUR_MS;
/** Where little is new, a post is still talked about after some days. */
export const MAX_AGE_MS = 96 * HOUR_MS;
export const MAX_COMMENTS = 15;
const LIVELY = 3;
const SLOW = 2;
/** Reactions plus twice the comments. Below the first nobody is there to answer; three posts above the second make a lively group. */
const MIN_SIZE = 8;
export const LIVELY_SIZE = 60;
/** How many posts per group the model may choose from. */
const CHOICE = 14;
/** With fewer fresh posts than this, the older ones may join. */
const ENOUGH_FRESH = 6;

/** Why our comments may not go into this group at all, or null. A group without a clear answer about AI text counts as one that bans it. */
export function closedReason(group, now) {
  if (group.aiText !== 'no-rule-found') return 'it bans AI text, or may ban it';
  if (group.state !== 'active') return `it is ${group.state}`;
  if (group.language !== POST_LANGUAGE) return 'it does not talk in English, or nobody has checked';
  const age = rulesAge(group, dayOf(now));
  if (!(age >= 0 && age <= RULES_MAX_AGE_DAYS)) return `its rules were read on ${group.rulesReadOn}, and that is too long ago`;
  return null;
}

/** A group that removed something of ours, or shares its admin with one that did, waits until a person has looked. */
export function removedThere(group, groups, events) {
  const ids = sameAdmin(group, groups).map(({ id }) => id);
  return events.findLast(({ event, groupId }) => ids.includes(groupId) && ['removed', 'resumed'].includes(event))?.event === 'removed';
}

const names = (list) => new RegExp(`\\b(?:${list.map(escapeRe).join('|')})\\b`);
/** The topics the owner named, as fans write about them. ../../links/topics.mjs has the ones that all our social text shares. */
const SKIP = [
  ['health or pregnancy', /\b(?:pregnan\w*|preggo|baby (?:bump|news|watch|shower)|(?:is|she.?s) expecting|due date|maternity|hospital\w*|surgery|illness|chemo\w*|depress\w+|anxiety|therap(?:y|ist)|disab\w+|seizures?|anorexi\w+|bulimi\w+|mental health|sick|in recovery|swell\w*|swollen|allerg\w+|injur\w+|autis\w+|adhd)\b/i],
  ['her relationships or family', /\b(?:travis|kelces?|tayvis|fianc[eé]+s?|husband|wife|hubby|engaged|engagement|wedding|married|marriage|newlyweds?|honeymoon|boyfriends?|exes|ex-\w+|dating|divorc\w+|andrea|austin swift|scott swift|marjorie|(?:her|taylor's|taylors) (?:mom|mum|mother|mama|dad|father|brother|parents|family|grand\w+|in-laws?)|mama swift|papa swift|kids|bab(?:y|ies)|gaylors?|kaylor|lesbian|gay|bisexual)\b/i],
  ['politics or religion', /\b(?:politic\w*|president|trump|maga|democrats?|republicans?|elections?|vot(?:e|ed|ing) (?:for|blue|red)|liberals?|conservatives?|jesus|god|lord|pray(?:ers?|ing|ed)?|bible|church|christian\w*|satan\w*|demon\w*|muslim|islam\w*|jewish)\b/i],
  ['lawsuit', /\b(?:lawsuits?|sue[sd]?|suing|court|judge|lawyers?|attorney|depositions?|subpoena\w*|blake|lively|baldoni|legal)\b/i],
  ['leak', /\b(?:leak\w*|unreleased|snippets?|stolen|google drive)\b/i],
  ['fight', /\b(?:haters?|hat(?:e|es|ed|ing) (?:on|her|taylor|this group)|drama|toxic|bull(?:y|ied|ying)|trolls?|fights?|arguing|rude|mean comments?|shut up|stupid|idiots?|block(?:ed|ing)|banned|admins?|mods?|moderators?|cancel(?:led|ed)?|boycott\w*|racis\w*|feud\w*|overrated|unfollow\w*|leav(?:e|ing) (?:this|the) group|disgust\w+|pathetic|snubbed|beef)\b/i],
  ['grief', /\b(?:passed (?:away)?|pass away|died|dies|dying|dead|death|r\.?i\.?p|funeral|in memory|memorial|mourn\w*|griev\w*|grief|heaven|lost my|losing my|miss (?:him|her|my) |cancer|suicid\w*|put down|rainbow bridge|widow\w*|condolences|tragedy)\b/i],
  ['selling or a lost order', /\b(?:for sale|selling|sell|sold out|resale|resell\w*|(?:iso|wts|wtb|wtt|obo|dm me|pm me|inbox me|venmo|paypal|cash ?app|zelle|etsy|ebay|depop|mercari|poshmark)|tickets?|face value|giveaway|raffle|promo|discount|coupon|link in|my shop|shipping|shipped|tracking|refund\w*|orders?|ordered|customer service|never (?:arrived|came)|scam\w*|deliver(?:y|ed))\b/i],
  ['her body', /\b(?:body|weight|skinny|thin|fat|curv(?:y|es)|boobs?|breasts?|butt|booty|legs|cleavage|plastic|botox|fillers?|facelift|nose job|had work done|sexy|hot(?:test)?|thicc|nude\w*|naked|bikini|lingerie|aging|aged|wrinkles?|looks (?:tired|old|different))\b/i],
  ['a minor', /\b(?:my (?:little |oldest |youngest )?(?:daughter|son|kid|kiddo|child|girls?|niece|nephew|grand\w+|toddler|baby|student|cousin|sister|brother)s?|daughters?|toddlers?|(?:year|yr|month)s?[- ]old|\d+ ?y\/?o|i'?m (?:[89]|1[0-7])\b|(?:[1-9]|1[0-7])(?:st|nd|rd|th) birthday|kindergart\w*|(?:elementary|middle|high) school|first grade\w*|teen(?:s|ager)?|minors?|child(?:ren)?|school project)\b/i],
  ['a lookalike or an AI picture', /\b(?:look[- ]?a[- ]?likes?|doppelg\w+|look like (?:her|taylor)|impersonat\w+|tribute (?:act|band|artist)|a\.?i\.?|chat ?gpt|gemini|grok|midjourney|generated|deepfake\w*|photoshop\w*|edit(?:ed|s)?|prompt|filter)\b/i],
  ['an old love or a feud of hers', names([...PAST_ROMANCES, ...FEUDS])],
];
/** A birthday wish alone is no talk. A birthday post that asks something is. */
const isWish = (text) => /\bhbd\b|\b(?:happy|wish\w*|feliz)\b.*\b(?:birth[- ]?(?:day|tay)|b-?day|cumplea\w+)\b/is.test(text) && !text.includes('?');
/** Her words as they stand in an album or a song are no topic, so a title costs no post. */
const TITLES = /\b(?:marjorie|but daddy i love him|thank you aimee|death by a thousand cuts|i can do it with a broken heart|would've,? could've,? should've|the tortured poets department|bad blood|dear john|you're losing me|anti[- ]hero|no body,? no crime|champagne problems|epiphany|ronan|haunted|father figure|cancelled!?|actually romantic|wi\$h li\$t|ruin the friendship|ivy|bigger than the whole sky|we are never ever getting back together|high infidelity|paper rings)\b/gi;

/** Why this post gets no comment, or null. The picture's own description counts as well. */
export function skipReason({ text, shared = '', picture = '' }) {
  const said = plain(text);
  if (said.length < 8 || !/\p{L}{2}/u.test(said)) return 'it says too little';
  if (isWish(said)) return 'a birthday wish';
  const all = plain(`${said}. ${shared}. ${picture}`).replace(TITLES, ' ');
  for (const [why, pattern] of [...SKIP, ...SENSITIVE]) if (pattern.test(all)) return why;
  if (/\b(?:child|baby|toddler)\b/i.test(picture)) return 'a minor';
  return sharedGate(all);
}

export const sizeOf = ({ reactions, comments }) => reactions + 2 * comments;
export const ageMs = ({ postedAt }, now) => now - Date.parse(postedAt);
/** Size against age. The first hours count less, so ten likes after five minutes do not win. */
export const pace = (post, now) => sizeOf(post) / (ageMs(post, now) / HOUR_MS + 4);

/** The liveliest posts of one group that he may get, best first, and how many of them he should get. */
export function choose(posts, { now, isOffered, big = 0 }) {
  const seen = new Set();
  const skipped = {};
  const lively = Math.max(big, posts.filter((post) => sizeOf(post) >= LIVELY_SIZE && ageMs(post, now) <= FRESH_MS).length) >= LIVELY;
  const open = posts.filter((post) => {
    const age = ageMs(post, now);
    if (seen.has(post.url) || !(age >= 0 && age <= MAX_AGE_MS) || sizeOf(post) < MIN_SIZE) return false;
    seen.add(post.url);
    const why = isOffered(post.url) ? 'he got it before' : skipReason(post);
    if (why) skipped[why] = (skipped[why] ?? 0) + 1;
    return !why;
  });
  const fresh = open.filter((post) => ageMs(post, now) <= FRESH_MS);
  return { want: lively ? LIVELY : SLOW, skipped, posts: (fresh.length >= ENOUGH_FRESH ? fresh : open).sort((a, b) => pace(b, now) - pace(a, now)).slice(0, CHOICE) };
}
