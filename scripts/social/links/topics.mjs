// What keeps a story out of a Then / Now pair. The rules are docs/social/guardrails.md row 4
// (sensitive topics, nothing unconfirmed) plus two of taste: grief is not a hook, and a past
// relationship is never set beside today's news. Topics are read on the headline and the summary,
// because a long body mentions everything; names from a past relationship or a feud are read
// in the body and the photo text too, and hold the story even in passing. A hit costs a
// possible pair; it accuses nobody.
import { ACCUSATION, BODY, FAMILY, HEALTH, POLITICS, SEXUALITY } from '../../../packages/shared/src/redline-gates.ts';
import { ENTITIES, FEUDS, PAST_ROMANCES } from './entities.mjs';
import { escapeRe, plain } from './text.mjs';

/** The site's own topic gates, for prose we publish (their `output` side). */
const SHARED_GATES = { body: BODY, health: HEALTH, sexuality: SEXUALITY, family: FAMILY, accusation: ACCUSATION, politics: POLITICS };
/** The folding those patterns expect: packages/shared/src/redline.ts `normalize`, which plain node cannot load (its imports have no extension). */
const folded = (text) => ` ${plain(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

const BLOCKED = [
  ['unconfirmed', /\b(?:rumou?r(?:s|ed)?|reportedly|allegedly|unconfirmed|speculat\w+|theor(?:y|ies|i[sz]e[sd]?)|fans think|whispers?|sources? (?:say|says|claims?|told)|insiders?|linked to|not a nominee)\b/i],
  ['unconfirmed', /\b(?:said to(?! (?:him|her|them|me|us)\b)|(?:may|might|could) (?:have|be)|appears?|appeared to|seems?|believed|believes|thought to|understood to|claims?|claimed|claiming|apparently|seemingly|supposedly|possibly|perhaps|purported\w*|hint(?:s|ed) (?:at|that))\b/i],
  ['grief or violence', /\b(?:die[sd]?|dead|death|funeral|grave(?:site)?|memorial|mourn\w*|griev\w*|grief|killed|terror\w*|foiled|attack(?:s|ed)?|stabb\w+|shot dead|shielding|fallen|without dolly|cancer|gun(?:s|man|men|fire|shots?)?|shootings?(?! (?:the|a|her|for|in|on|with)\b)|stalk\w*)\b/i],
  ['legal dispute', /\b(?:lawsuits?|sue[sd]?|suing|trial|court|courtroom|judge|guilty|plagiarism|scam|testif\w+|jury|trademarks?|arrest\w*)\b/i],
  ['past relationship', /\b(?:divorc\w+|break-?ups?|broke up|breaking up|splits? (?:from|with|up))\b/i],
  ['health or pregnancy', /\b(?:pregnan\w+|baby bump|expecting a|miscarriage|abortions?|diagnos\w+|rehab|eating disorder|surgery)\b/i],
  ['politics', /\b(?:trump\w*|biden|kamala|senate|senator|election|voter registrations?|republicans?|democrats?|surtax|tax|political|charlie kirk)\b/i],
  ['children', /\b(?:toddlers?|minors|kids|child|children|daughters?|prince george|princess charlotte|prince louis)\b/i],
  ['controversy', /\b(?:controvers\w+|colonialism|racis\w+|backlash|criticized|draws .{0,30}criticism)\b/i],
  ['feud', /\b(?:feud|diss track|booed|snubbed|fakest|masters? (?:sale|dispute)|masters get sold|boos)\b/i],
];

const anyOf = (names) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'u');
const PAST = anyOf(PAST_ROMANCES);
const FEUD = anyOf(FEUDS);
/** Her marriage is confirmed, ordinary news (guardrail 4); every other story filed under relationships is a past one. */
const MARRIAGE = /\b(?:Travis|Kelces?|wedding|marriage|married|marry|newlyweds?|husband|engagement)\b/i;

const ENGAGED = /\bengage(?:d|s|ment)\b/i;
const OTHERS = anyOf(ENTITIES.filter(({ type }) => type === 'person' || type === 'collaborator').flatMap(({ name, full }) => [name, ...full]).map(plain));
/** Only her own engagement may be told: every sentence that speaks of one names Travis, or nobody else we know. */
function isAnotherEngagement({ title, lead }) {
  const told = plain(`${title}. ${lead}`).split(/(?<=[.!?]) /).filter((sentence) => ENGAGED.test(sentence));
  return told.length > 0 && (told.some((sentence) => OTHERS.test(sentence)) || !/\b(?:Travis|Kelce)\b/.test(`${title} ${lead}`));
}

/** Why this story may not be used, or null. `body` and `photoText` are read for names only. */
export function blockedTopic({ title, lead, category, body = '', photoText = '' }) {
  const text = plain(`${title}. ${lead}`);
  for (const [reason, pattern] of BLOCKED) if (pattern.test(text)) return reason;
  if (isAnotherEngagement({ title, lead })) return 'an engagement that is not hers';
  if (PAST.test(text) || (category === 'relationship' && !MARRIAGE.test(text))) return 'past relationship';
  if (FEUD.test(text)) return 'feud';
  const inPassing = plain(`${body} ${photoText}`);
  if (PAST.test(inPassing)) return 'past relationship, named in the body or a photo';
  if (FEUD.test(inPassing)) return 'feud, named in the body or a photo';
  const subject = folded(text);
  for (const [reason, gate] of Object.entries(SHARED_GATES))
    if ((gate.output ?? gate.input ?? []).some((pattern) => pattern.test(subject))) return reason;
  return null;
}

const QUOTED = /"[^"]*"|'[^']*'(?!\p{L})/gu;
const LOOKS_AHEAD = /\b(?:(?:heads?|headed|heading) (?:to|for)|set to|due to|will|upcoming|ahead of|plans? to|about to|going to|expected|up for (?:auction|sale)|for sale|tonight(?! Show)|tomorrow|coming (?:soon|to)|(?:next|this) (?:week|weekend|month)|Taylor(?: Swift)? to \p{Ll}+)\b/u;
/** A headline about what is still to come is out of date as soon as it has come, and nothing tells us when it did. */
export const looksAhead = (title) => LOOKS_AHEAD.test(plain(title).replace(QUOTED, ' '));
