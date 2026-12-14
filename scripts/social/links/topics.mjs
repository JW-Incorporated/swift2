// What keeps a story out of a Then / Now pair. The rules are docs/social/guardrails.md row 4
// (sensitive topics, nothing unconfirmed) plus two of taste: grief is not a hook, and a past
// relationship is never set beside today's news. Topics are read on the headline and the summary,
// because a long body mentions everything; names from a past relationship or a feud are read
// in the body and the photo text too, and hold the story even in passing. A hit costs a
// possible pair; it accuses nobody.
import { ACCUSATION, BODY, FAMILY, HEALTH, POLITICS, SEXUALITY } from '../../../packages/shared/src/redline-gates.ts';
import { ENTITIES, FEUDS, PAST_ROMANCES } from './entities.mjs';
import { escapeRe, MONTHS, plain } from './text.mjs';

/** The site's own topic gates, for prose we publish (their `output` side). */
const SHARED_GATES = { body: BODY, health: HEALTH, sexuality: SEXUALITY, family: FAMILY, accusation: ACCUSATION, politics: POLITICS };
/** The folding those patterns expect: packages/shared/src/redline.ts `normalize`, which plain node cannot load (its imports have no extension). */
const folded = (text) => ` ${plain(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

const UNCONFIRMED = [
  ['unconfirmed', /\b(?:rumou?r(?:s|ed)?|reportedly|allegedly|unconfirmed|speculat\w+|theor(?:y|ies|i[sz]e[sd]?)|fans (?:think|believe|suspect|are convinced)|word is|reports (?:say|claim|suggest)|(?:looks?|sounds?) (?:like (?:she|he|they|it|taylor|travis)\b|set|poised)|eye(?:s|ing) an? |whispers?|sources? (?:[\w']+ ){0,4}(?:say|says|said|claims?|told|tells?|confirm(?:s|ed)?)|insiders?|linked to|not a nominee|alleged|likely|potentially|unverified|reported to|(?:not|yet to be|never) confirmed|in talks|poised to|tipped)\b/i],
  ['unconfirmed', /\b(?:said to(?! (?:him|her|them|me|us)\b)|(?:may|might|could) (?:have|be)|appears?|appeared to|seems?|believed|believes|thought to|understood to|claims?|claimed|claiming|apparently|seemingly|supposedly|possibly|perhaps|purported\w*|hint(?:s|ed) (?:at|that))\b/i],
];
/** Topics social stays away from, by guardrail 4. The reel studio reads this list too (../studio/topics.mjs). */
export const SENSITIVE = [
  ['grief or violence', /\b(?:die[sd]?|dead|death|funeral|grave(?:site)?|memorial|mourn\w*|griev\w*|grief|killed|terror\w*|foiled|attack(?:s|ed)?|assault\w*|stabb\w+|shot (?:dead|and)|fatally shot|shots fired|was shot (?:near|outside|in the)|knife|bomb(?:s|ings?)?|burglar\w*|break-ins?|intruders?|opened fire|murdere\w+|homicide|manslaughter|kidnap\w*|suicid\w+|overdos\w+|shielding|fallen|without dolly|cancer|gun(?:s|man|men|fire|shots?)?|shootings?(?! stars?\b)|shooters?|stalk\w*)\b/i],
  ['legal dispute', /\b(?:lawsuits?|sue[sd]?|suing|trial|court|courtroom|judge|guilty|plagiarism|scam|testif\w+|jury|trademarks?|arrest\w*|police|jail\w*|prison|restraining order|harass\w+|grop(?:ed|ing))\b/i],
  ['past relationship', /\b(?:divorc\w+|break[- ]?ups?|breaks up|broke up|breaking up|splits? (?:from|with|up)|(?:and \w+|taylor) splits?|separated from|exes|ex-(?:boy|girl)friends?|(?:her|his|their|taylor's) ex)\b/i],
  ['health or pregnancy', /\b(?:pregnan\w+|baby bump|expecting (?:a|her|their)|hospitali[sz]ed|miscarriage|abortions?|diagnos\w+|rehab|eating disorder|surgery)\b/i],
  ['politics', /\b(?:trump\w*|biden|kamala|senate|senator|election|voter registrations?|republicans?|democrats?|surtax|tax|political|charlie kirk|vance|israel\w*|gaza|protests|protesters?)\b/i],
  ['children', /\b(?:toddlers?|minors|kids|child|children|daughters?|prince george|princess charlotte|prince louis)\b/i],
];
const TASTE = [
  ['controversy', /\b(?:controvers\w+|colonialism|racis\w+|backlash|deepfakes?|nudes|nude (?:photos?|pictures?|images?)|criticized|draws .{0,30}criticism)\b/i],
  ['feud', /\b(?:feud(?:s|ing)?|fall(?:ing|en)?[- ]out|fell out|rift|kanye|kimye|censori|diss track|booed|snubbed|fakest|masters? (?:sale|dispute)|masters get sold|boos)\b/i],
];
const BLOCKED = [...UNCONFIRMED, ...SENSITIVE, ...TASTE];

const anyOf = (names) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'u');
const PAST = anyOf(PAST_ROMANCES);
const FEUD = anyOf(FEUDS);
/** Her marriage is confirmed, ordinary news (guardrail 4); every other story filed under relationships is a past one. */
const MARRIAGE = /\b(?:Travis|Kelces?|wedding|marriage|married|marry|newlyweds?|husband|engagement)\b/i;

const ENGAGED = /\b(?:engage(?:d|s|ments?)|fianc[eé]+s?|propos(?:als?|e[sd]?)|betrothed)(?![\p{L}\p{N}])/iu;
const TRAVIS = /\b(?:Travis|Kelce)\b/;
/** The names a sentence about her own engagement may hold: the couple, the ring's maker, and places and brands we know. */
const OURS = new RegExp(`(?<![\\p{L}\\p{N}])(?:${['Taylor', 'Swift', 'Travis', 'Kelce', 'Chiefs', 'Instagram', 'Kindred Lubeck', 'Artifex Fine(?: Jewelry)?', 'Old Mine Cut', 'US', 'English', 'Cincinnati', 'Nebraska', 'Frankie Shop', ...MONTHS, 'Aug', 'Dec', 'Christmas', 'Thursday', ...ENTITIES.filter(({ type }) => ['venue', 'brand', 'designer'].includes(type)).flatMap(({ full, short }) => [...full, ...short]).map(plain).map(escapeRe)].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
/** Words that open a sentence with a capital and name nobody. */
const OPENERS = /^["']?(?:An?|The|First|Her|She|They|Their|Two|Three|After|Before|In|On|At|No|Since|When|With|Your|It|Promoting)\b/;
/** Only her own engagement may be told. Every sentence that speaks of one holds no name we do not know to be hers, and the story names Travis. */
function isAnotherEngagement({ title, lead, body }) {
  const told = plain(`${title}. ${lead}`).split(/(?<=[.!?]) /).filter((sentence) => ENGAGED.test(sentence));
  const namesSomeone = (sentence) => /\p{Lu}/u.test(sentence.replace(OPENERS, '').replace(OURS, ''));
  return told.length > 0 && (told.some(namesSomeone) || !TRAVIS.test(`${title} ${lead} ${body}`));
}

/** The first of the site's own topic gates that `text` trips, or null. */
export function sharedGate(text) {
  const subject = folded(text);
  return Object.entries(SHARED_GATES).find(([, gate]) => (gate.output ?? gate.input ?? []).some((pattern) => pattern.test(subject)))?.[0] ?? null;
}

/** Why this story may not be used, or null. `body` and `photoText` are read for names only. */
export function blockedTopic({ title, lead, category, body = '', photoText = '' }) {
  const text = plain(`${title}. ${lead}`);
  for (const [reason, pattern] of BLOCKED) if (pattern.test(text)) return reason;
  if (/\bdating\b/i.test(text) && !TRAVIS.test(text)) return 'past relationship';
  if (isAnotherEngagement({ title, lead, body })) return 'an engagement that may not be hers';
  if (PAST.test(text) || (category === 'relationship' && !MARRIAGE.test(text))) return 'past relationship';
  if (FEUD.test(text)) return 'feud';
  const inPassing = plain(`${body} ${photoText}`);
  if (PAST.test(inPassing)) return 'past relationship, named in the body or a photo';
  if (FEUD.test(inPassing)) return 'feud, named in the body or a photo';
  return sharedGate(text);
}

const QUOTED = /"[^"]*"|'[^']*'(?!\p{L})/gu;
const LOOKS_AHEAD = /\b(?:(?:heads?|headed|heading) (?:to|for)|set to|(?:is|are|looks?|all) set for|planned|arrives (?:on )?\p{Lu}\p{Ll}+day|due to|will|upcoming|ahead of|plans? to|about to|going to|expected|up for (?:auction|sale)|for sale|tonight(?! Show)|tomorrow|coming (?:soon|to)|(?:next|this) (?:week|weekend|month)|scheduled|goes on sale|soon|Taylor(?: Swift)? to \p{Ll}+|\p{Lu}[\p{L}']* to (?:receive|perform|host|open|headline|appear|release|honou?r|present|join|play|sing|star|direct|attend|return|premiere|air|start|begin|launch|debut|drop))\b/u;
const DAY_NAMED = new RegExp(`\\b(${MONTHS.map((month) => `${month.slice(0, 3)}(?:${month.slice(3)})?`).join('|')}|Sept)\\.? (\\d{1,2})(?!\\d)`, 'g');
/** A headline about what is still to come is out of date as soon as it has come, and nothing tells us when it did. */
export function looksAhead(title, date) {
  const text = plain(title);
  const days = [...text.matchAll(DAY_NAMED)].map(([, month, day]) => MONTHS.findIndex((name) => name.startsWith(month.slice(0, 3))) * 31 + Number(day));
  return LOOKS_AHEAD.test(text.replace(QUOTED, ' ')) || days.some((day) => day > (date.month - 1) * 31 + (date.day ?? 31));
}
