// What keeps a story out of a Then / Now pair. The rules are docs/social/guardrails.md row 4
// (sensitive topics, nothing unconfirmed) plus two of taste: grief is not a hook, and a past
// relationship is never set beside today's news. Read on the headline and the summary only:
// a long body mentions everything. A hit costs a possible pair; it accuses nobody.
import { ACCUSATION, BODY, FAMILY, HEALTH, POLITICS, SEXUALITY } from '../../../packages/shared/src/redline-gates.ts';
import { FEUDS, PAST_ROMANCES } from './entities.mjs';
import { escapeRe, plain } from './text.mjs';

/** The site's own topic gates, for prose we publish (their `output` side). */
const SHARED_GATES = { body: BODY, health: HEALTH, sexuality: SEXUALITY, family: FAMILY, accusation: ACCUSATION, politics: POLITICS };
/** The folding those patterns expect: packages/shared/src/redline.ts `normalize`, which plain node cannot load (its imports have no extension). */
const folded = (text) => ` ${plain(text).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;

const BLOCKED = [
  ['unconfirmed', /\b(?:rumou?r(?:s|ed)?|reportedly|allegedly|unconfirmed|speculat\w+|theor(?:y|ies|i[sz]e[sd]?)|fans think|whispers?|sources? (?:say|says|claims?|told)|linked to|not a nominee)\b/i],
  ['grief or violence', /\b(?:die[sd]?|dead|death|funeral|grave(?:site)?|memorial|mourn\w*|griev\w*|grief|killed|terror\w*|foiled|attack(?:s|ed)?|stabb\w+|shot dead|shielding|fallen|without dolly|cancer)\b/i],
  ['legal dispute', /\b(?:lawsuits?|sue[sd]?|suing|trial|court|courtroom|judge|guilty|plagiarism|scam|testif\w+|jury|trademarks?)\b/i],
  ['health or pregnancy', /\b(?:pregnan\w+|baby bump|expecting a|miscarriage|diagnos\w+|rehab|eating disorder|surgery)\b/i],
  ['politics', /\b(?:trump\w*|biden|kamala|senate|senator|election|voter registrations?|republicans?|democrats?|surtax|tax|political)\b/i],
  ['children', /\b(?:toddlers?|minors|kids|child|children|daughters?|prince george|princess charlotte|prince louis)\b/i],
  ['controversy', /\b(?:controvers\w+|colonialism|racis\w+|backlash|criticized|draws .{0,30}criticism)\b/i],
  ['feud', /\b(?:feud|diss track|booed|snubbed|fakest|masters? (?:sale|dispute)|masters get sold|boos)\b/i],
];

const anyOf = (names) => new RegExp(`\\b(?:${names.map(escapeRe).join('|')})\\b`);
/** A past romance or a feud is out wherever the headline or summary names it. */
const PAST = anyOf([...PAST_ROMANCES, 'Alwyn', 'Hiddleston', 'Hiddleswift']);
const FEUD = anyOf(FEUDS);
/** Her marriage is confirmed, ordinary news (guardrail 4); every other story filed under relationships is a past one. */
const MARRIAGE = /\b(?:Travis|Kelces?|wedding|marriage|married|marry|newlyweds?|husband|engagement)\b/i;

/** Why this story may not be used, or null. */
export function blockedTopic({ title, lead, category }) {
  const text = plain(`${title}. ${lead}`);
  for (const [reason, pattern] of BLOCKED) if (pattern.test(text)) return reason;
  if (PAST.test(text) || (category === 'relationship' && !MARRIAGE.test(text))) return 'past relationship';
  if (FEUD.test(text)) return 'feud';
  const subject = folded(text);
  for (const [reason, gate] of Object.entries(SHARED_GATES))
    if ((gate.output ?? gate.input ?? []).some((pattern) => pattern.test(subject))) return reason;
  return null;
}
