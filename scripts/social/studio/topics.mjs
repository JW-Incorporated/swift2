// Topics a reel may not touch (docs/social/guardrails.md row 4): the list the
// story links use and the site's own redline gates, made stricter here, since
// nobody reads an automatic reel before it goes out. When in doubt, refuse.
import * as GATES from '../../../packages/shared/src/redline-gates.ts';
import { PAST_ROMANCES } from '../links/entities.mjs';
import { SENSITIVE } from '../links/topics.mjs';

/** Names and phrases that only look like a blocked word. Taken out of the text before it is read. */
const HARMLESS = new RegExp(
  [
    'patient zero',
    'guilty as sin',
    'death by a thousand cuts',
    'die with a smile',
    'eldest daughter',
    'daughter from hell',
    'stray kids',
    "kids['’]? choice",
    'vance joy',
    'travis scott',
    'kiss,? or kill me',
    'dead[- ]end',
    'knife[- ]twist',
    'love bombs?',
    'bot attacks?',
    'mourning[- ]gown\\w*',
    'trademark red lip',
    'trial[- ]period',
    'as kids',
    'trial and error',
    'shooting in black and white',
    'terrors and sweet dreams',
    '(?:before|in) tax(?: revenue)?',
    "nude (?!photo|picture|image|scene|wax|body)[\\w']+",
    'body shape',
    '(?:squad|working|business|apple) relationships?',
    'highest-grossing engagement',
    "(?:fans?|critics|guild|oscar|academy|golden globe)(?:[- ]|[- ]who['’]d )vot(?:ed?|ing|ers?|es)",
  ]
    .map((phrase) => `\\b${phrase}\\b`)
    .join('|'),
  'gi',
);

const LOVE_WORDS =
  'relationships?|boyfriends?|girlfriends?|marriages?|weddings?|honeymoon|husband|fianc[eé]+s?|engagement|proposal|romance|ex(?!-)';

/**
 * Added to the shared list for reels: social may tell a confirmed wedding, but a reel nobody reads first
 * tells nothing of her private life at all.
 */
const ALWAYS = [
  [
    'her private life',
    new RegExp(
      `\\b(?:(?:her|their|taylor['’]s|(?:the|a|her) (?:january|june|july)) (?:[\\w-]+ ){0,2}(?:${LOVE_WORDS})|the engagement|(?:before|since|after|at) the wedding|wedding (?:week|bump|guests?|gown|ring)|newlyweds?|(?:hockey|dinner|movie|coffee|lunch|breakfast|bowling|pub) dates?|date nights?|double dates?|a date with|ex-(?:boy|girl)friends?|love life|got engaged|get(?:s|ting)? (?:engaged|married)|got married|(?:she|he|they|taylor)(?:['’]s|['’]re|['’]d| is| are| was| were| had| has) (?:been |once |now |briefly |secretly )?(?:dating|engaged(?! (?:with|in|by)\\b)|married)|(?:she|he|they|two|taylor) dated|romantically linked|kiss(?:es|ed|ing)? (?:at|on|goodbye))\\b`,
      'i',
    ),
  ],
  [
    'health',
    /\b(?:cancer|tumou?rs?|illness\w*|sick (?:with|from)|chemo\w*|hospitals?|patients|injur(?:y|ies|ed)|depression|eating[- ]disorders?|miscarr\w+)\b/i,
  ],
  [
    'children or family',
    /\b(?:baby (?:daughter|son|girl|boy|shower|bump)|newborns?|god(?:child\w*|mother)|gave birth|(?:her|his|their) (?:son|babies|baby))\b/i,
  ],
  [
    'grief or violence',
    /\b(?:passed away|vienna|late (?:father|mother|grandmother|grandfather|brother|son)|(?:bomb|death|security|terror) threats?|threats? (?:against|to)|security (?:guards?|teams?|details?|scare)|heavy security|evacuat\w+|domestic violence|sexual\w*|died)\b/i,
  ],
  [
    'courts',
    /\b(?:courts?|lawyers?|attorneys?|pleaded (?!for\b)|convicted|infringement|arbitration|sued|divorc\w+)\b/i,
  ],
  [
    'politics',
    /\b(?:politic\w*|endors(?:e|es|ed|ement)s?|vot(?:e|es|ed|er|ers|ing)|ballots?|presidential|congress\w*|maga|campaign trail|white house|kamala|trump)\b/i,
  ],
];
/** Love in general. A song may be about it; a story about anything else may not. */
const LOVE = [
  [
    'her private life',
    /\b(?:dating (?!back\b|to\b|from\b)|engaged(?! (?:with|in|by|the|fans)\b))/i,
  ],
  [
    'her private life',
    new RegExp(
      `\\b(?:${LOVE_WORDS}|marr(?:y|ies|ied|ying)|brid(?:e|es|al|esmaids?)|grooms?|husbands|wife|wives|first dates?|couple(?! of\\b|s\\b))\\b`,
      'i',
    ),
  ],
];
/** The men a story is about when it names them, and the games she goes to for one of them. */
const PARTNERS = new RegExp(
  `\\b(?:${[...PAST_ROMANCES, 'Travis', 'Kelces?', 'Swelce', 'Tayvis', 'Chiefs', 'Arrowhead'].join('|')})\\b`,
  'i',
);
const SHARED_LOVE = SENSITIVE.filter(([topic]) => topic === 'past relationship');
const SHARED = SENSITIVE.filter(([topic]) => topic !== 'past relationship');
const STRICT = [...ALWAYS, ...SHARED, ['her private life', PARTNERS]];

/** The redline gates' own folding: lower case, no accents or apostrophes, words apart. */
export const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * `{ topic, match }` for the first blocked topic in `text`, or null. With `song`, love and breakups in
 * general pass, since that is what songs are about; hers, and anybody she was with, never do.
 */
export function blockedTopic(text, { song = false } = {}) {
  const read = String(text).replace(HARMLESS, ' ');
  for (const [topic, pattern] of song ? STRICT : [...STRICT, ...SHARED_LOVE, ...LOVE]) {
    const match = pattern.exec(read);
    if (match) return { topic, match };
  }
  const folded = ` ${normalize(read)} `;
  for (const [name, gate] of Object.entries(GATES)) {
    const patterns = name === 'SEXUALITY' ? gate.input : gate.output;
    const match = patterns.map((pattern) => pattern.exec(folded)).find(Boolean);
    if (match) return { topic: name.toLowerCase().replaceAll('_', ' '), match };
  }
  return null;
}

/** The blocked topic of a whole story, from its tags, headline, summary and body, or null. */
export function storyTopic({ title, summary, body, tags, sources }) {
  const about = new Set(tags ?? []);
  if (about.has('Relationship'))
    return { topic: 'her private life', match: ['the tag "Relationship"'] };
  const words = [title, summary, ...[body ?? []].flat()].filter(Boolean).join('. ');
  const hit = blockedTopic(words, { song: about.has('Music') });
  if (hit) return hit;
  return politicalSource(sources) ? { topic: 'politics', match: ['its own sources'] } : null;
}

/** A story filed by its own sources under politics is political whatever its headline says. */
export const politicalSource = (sources) =>
  (sources ?? []).some(({ url }) =>
    /\/(?:politics|elections?|\d{4}-election)(?:\/|$)/i.test(url ?? ''),
  );
