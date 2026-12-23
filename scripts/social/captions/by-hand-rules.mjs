// What code refuses in a rewritten caption of a hand-made reel before the judge sees it (docs/decisions.md 2026-12-23).
// Called by captions/by-hand.mjs. Round 1 of this guard knew ten full names and a few phrases, and let "the song about
// travis", "harry and taylor" and a quoted lyric through. So the first rule is a list of what MAY be written, not of
// what may not:
//
//   words     every word is one the piece already has (its old lead, its on-screen text), or an everyday word: one the
//             site's own archive writes in small letters somewhere, or one of EVERYDAY (everyday-words.mjs). A name is
//             neither. The archive writes "Travis", "Selena" and "Nashville" with a capital and never small, so a
//             lower-case caption cannot bring one in. Her own name is always allowed. A first name or surname from
//             the timeline (RELATIONSHIPS) and a full name the site knows (links/entities.mjs) are refused by name.
//             Two things may come in from the sources, where the lead writes them whole and the sources state
//             them: a title of a song or an album of hers, and an award show or a venue the site's entity list
//             knows ("the acms"). A person never comes from the sources. A word of EVERYDAY is never a name, even
//             where the archive only has it in a title ("forgotten").
//   capitals  a word with a capital letter must already be in the piece, whatever its case there. "I" is fine, and
//             so is a word written all in capitals ("a TEN minute song"): it is judged like the small word.
//   numbers   every number, spelled out or in digits, is in the piece's sources or on its screen, or is the count
//             of a range of places they state ("Nos. 2 through 107" are 106; never a range of years). A month and a weekday are treated the same way,
//             and so is a one-word count: "twice" needs the word or a 2 in the sources, "half" needs the word.
//   quotes    a run of three or more words in quotation marks, or set off with * _ `, must already stand in the
//             piece: its old lead or its on-screen text. Never because the sources hold it: stored stories and
//             their summaries quote lyric lines too, and code cannot tell a lyric from what somebody said. So
//             code refuses the form a lyric takes; a title is written without quotes.
//
// Then two lists of what may not be written, because meaning cannot be listed as allowed words:
//   PRIVATE   a break-up, blame, falling in love, hurt feelings, a rumour, whom a song is about or was written for.
//             Dashes of every kind count as "-" and invisible characters are dropped first ("break‑up").
//             "about" is allowed only before a number or a length ("about six years", "about how long") and
//             before it/time/to, and before this/that/the followed by nothing or by a thing of the site; and after
//             think/talk/know and the like, where what follows is the piece's own work: a title the sources state
//             ("i think about mean winning") or "that number", "this song". Any other "about" is refused.
//   series    "Blank Spaces" is the name of the whole timeline: never singular unless the piece already writes the
//             song's title, never after a/this/her/two/each and the like, never as things that last or lie between
//             or that are "in her" life. As the name in front of timeline/page/series/map it is always right
//             ("our blank spaces timeline", "taylor's blank spaces page").
//             And never "gap" or "gaps", unless the piece already says so: the series is not about the gaps.
//
// What is left for the judge, and said so in the decision: a name that is also an everyday word ("rose"), somebody
// pointed at without a name ("the tight end"), a lyric written without quotes, and anything about her private life
// that no listed word carries. The bar for those is the
// judge's facts check at the strict bar, which every hand-made reel gets.
import { namesIn as knownNames, numbersIn } from '../lib/carousel-words.mjs';
import { ENTITIES } from '../links/entities.mjs';
import { plain } from '../links/text.mjs';
import { RELATIONSHIPS } from '../../../supabase/seed/lenses/relationships.mjs';
import { EVERYDAY } from './everyday-words.mjs';

export { EVERYDAY };

/** Herself. "taylor" is also Taylor Lautner's first name; alone it is her, and "lautner" is refused. */
const SELF = new Set(['taylor', 'swift', 'swiftie', 'swifties']);
/** First names and surnames of everyone on the timeline. */
const PARTNER = new Set(RELATIONSHIPS.flatMap(({ name }) => String(name ?? '').toLowerCase().split(/\s+/)).filter(Boolean));
/** Months and weekdays: a date is a fact, so it comes from the sources or the screen like a number. */
const CALENDAR = new Set('january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday'.split(' '));
/**
 * A length or a count in one word that numbersIn does not read: a fact like a number. With the number it stands for,
 * which the sources may hold in its place ("won two Grammys" carries "twice"); null where only the word itself will do.
 */
const QUANTITY = new Map(Object.entries({ twice: '2', thrice: '3', couple: '2', double: '2', triple: '3', decade: '10', century: '100', half: null, quarter: null, decades: null, centuries: null, dozens: null, fortnight: null }));
/** "may" and "march" are also everyday words. */
const ALSO_A_WORD = new Set(['may', 'march']);

const LINKS = /(?:https?:\/\/)?(?:www\.)?longlivets\.com(?:[/?#]\S*)?|https?:\/\/\S+|(?<![\w&])#\w+/gi;
/** A caption without its links and tags: those are checked on their own (by-hand.mjs). */
export const proseOf = (text) => String(text ?? '').replace(LINKS, ' ');
const tokensOf = (text) => plain(text).match(/[\p{L}\p{N}']+/gu) ?? [];
const bare = (word) => word.toLowerCase().replace(/^'+/, '').replace(/'s$|'+$/, '');
const flat = (text) => ` ${tokensOf(text).map((w) => w.toLowerCase()).join(' ')} `;
/** The text the two lists below are read on: every kind of dash is "-", and what cannot be seen is gone ("break‑up"). */
const clean = (text) => plain(proseOf(text)).normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/\p{Pd}/gu, '-');
/** Award shows and venues the site knows. Not people: a person comes from the piece only. */
const PLACES = ENTITIES.filter(({ type }) => type === 'award' || type === 'venue').flatMap(({ full = [], short = [] }) => [...full, ...short]).map(flat);
/** The titles of hers, and the award shows and venues, that the lead writes whole and the sources or the piece state. A name of the timeline inside one ("dear john") stays a name. */
function statedIn(lead, { piece, reference = '', titles = [] }) {
  const [written, stated] = [flat(proseOf(lead)), flat(reference) + flat(proseOf(piece))];
  const names = [...new Set([...titles.map(flat), ...PLACES])].filter((t) => t.trim() && written.includes(t) && stated.includes(t));
  return { names: names.filter((t) => !t.trim().split(' ').some((w) => PARTNER.has(w))), words: new Set(names.flatMap((t) => t.trim().split(' ').map(bare)).filter((w) => !PARTNER.has(w))) };
}
/**
 * A range of places the sources state gives its count too: "the Nos. 2 through 107 albums" are 106 albums. Only places
 * in a list ("Nos.", "#"): a range of years is no count ("2016 to 2023" is not "seven years"; the site says how long).
 */
const spans = (text) => [...plain(text).replace(/\p{Pd}/gu, '-').matchAll(/(?:\bnos?\.?|\bnumbers?|#)\s*(\d{1,3})\s*(?:through|thru|to|-)\s*(?:nos?\.?\s*|#)?(\d{1,3})\b/gi)].flatMap(([, a, b]) => (Number(b) > Number(a) ? [String(Number(b) - Number(a) + 1)] : []));

const smalls = new WeakMap();
/** Every word the archive writes in small letters somewhere: its everyday words. A name never is one. */
function smallOf(archive) {
  if (!smalls.has(archive)) {
    const set = new Set();
    for (const text of archive.flatMap((s) => [s.title, s.lead, s.body])) for (const w of plain(text).match(/(?<![\p{L}\p{N}'])\p{Ll}[\p{L}\p{N}']*/gu) ?? []) set.add(bare(w));
    smalls.set(archive, set);
  }
  return smalls.get(archive);
}

const list = (words) => [...new Set(words)].map((w) => `"${w}"`).join(', ');

/** Her albums; her songs come from the seed (links/vocabulary.mjs loadSongs). */
export const ALBUMS = ['taylor swift', 'fearless', 'speak now', 'red', '1989', 'reputation', 'lover', 'folklore', 'evermore', 'midnights', 'the tortured poets department', 'the life of a showgirl'];

/**
 * The word rules. `piece` = the old lead and the on-screen text; `reference` = the sources; `numbers` = the numbers
 * of the sources and the screen; `archive` = the site's stories; `titles` = her songs and albums.
 */
export function wordFindings(lead, { piece, reference = '', numbers = new Set(), archive = [], titles = [] }) {
  const have = new Set(tokensOf(proseOf(piece)).map(bare));
  const told = new Set(tokensOf(reference).map(bare));
  const small = smallOf(archive);
  const stated = statedIn(lead, { piece, reference, titles }).words;
  const fine = (w) => have.has(w) || SELF.has(w) || stated.has(w);
  const known = (text) => knownNames(proseOf(text).toLowerCase(), archive);
  const had = new Set(known(piece));
  const [capitals, names, dates, unknown] = [[], [], [], []];
  // A word of EVERYDAY is no name, even where the archive only writes it in a title ("Forgotten").
  for (const name of known(lead)) if (!had.has(name) && !CALENDAR.has(name) && !EVERYDAY.has(name) && !name.split(' ').every(fine)) names.push(name);
  const named = new Set(names.flatMap((n) => n.split(' ')));
  for (const raw of tokensOf(proseOf(lead))) {
    const w = bare(raw);
    if (!w || /^\d+(?:s|st|nd|rd|th)?$/.test(w) || have.has(w)) continue;
    // "a TEN minute song" is loud, not a name: a word all in capitals is judged like the small word.
    const loud = raw.length > 1 && raw === raw.toUpperCase();
    if (/\p{Lu}/u.test(raw) && !loud && !/^I(?:'(?:m|ve|d|ll))?$/.test(raw)) capitals.push(raw);
    else if (fine(w) || named.has(w)) continue;
    else if (PARTNER.has(w)) names.push(w);
    else if (CALENDAR.has(w) && !(ALSO_A_WORD.has(w) && small.has(w))) dates.push(...(told.has(w) ? [] : [w]));
    else if (QUANTITY.has(w)) dates.push(...(told.has(w) || numbers.has(QUANTITY.get(w)) ? [] : [w]));
    else if (!small.has(w) && !EVERYDAY.has(w)) unknown.push(w);
  }
  return [
    ...(capitals.length ? [`rewrite: ${list(capitals)} is written with a capital; write lower case, and give a capital only to a word the old caption or the film already has.`] : []),
    ...(names.length ? [`rewrite: it names ${list(names)}, whom or which the piece did not name; a name comes only from the old caption or the on-screen text (an award show or a venue also from the sources).`] : []),
    ...(dates.length ? [`rewrite: ${list(dates)} is a date, a length or a count that is in none of the piece's sources and not on its screen.`] : []),
    ...(unknown.length ? [`rewrite: ${list(unknown)} is neither in the piece nor an everyday word of the site (a name?); name nobody new and say it in plainer words.`] : []),
  ];
}

/** Numbers, spelled out or in digits, that `allowed` (the sources and the screen) does not hold. */
export function numberFindings(lead, allowed) {
  const extra = [...new Set(numbersIn(proseOf(lead)))].filter((n) => !allowed.has(n));
  return extra.length ? [`rewrite: the number ${extra.join(', ')} is in none of the piece's sources and not on its screen.`] : [];
}

const QUOTED = [/["«„‹]([^"«»„‹›\n]+)["»›]/g, /(?<![\p{L}\p{N}])'((?:[^'\n]|(?<=\p{L})'(?=\p{L}))+)'(?![\p{L}\p{N}])/gu, /(?<![\p{L}\p{N}])([*_`])([^*_`\n]+)\1(?![\p{L}\p{N}])/gu];
/**
 * A run of three or more words in quotation marks, or set off with * _ `, that the piece does not already hold: the
 * form a lyric takes. The sources do not open this: the stored stories quote lyric lines as well as what people said.
 */
export function quoteFindings(lead, piece) {
  const have = flat(piece);
  const runs = QUOTED.flatMap((re) => [...plain(lead).matchAll(re)].map((m) => m.at(-1).trim())).filter((q) => tokensOf(q).length >= 3 && !have.includes(flat(q)));
  return runs.length ? [`rewrite: ${list(runs)} is quoted and is not in the old caption or on screen; quote nothing, and never a lyric (a song's title is written without quotes).`] : [];
}

const NUMBER = /^(?:\d[\d.,]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|half)$/;
const LENGTH = /^(?:year|month|week|day|decade|dozen|hundred|thousand|minute|second|third|quarter|half)s?$/;
const OF_THE_SITE = /^(?:one|timeline|site|series|page|map|chart|math|dates|numbers|years|months|songs|albums|music|eras|video|reel|same|whole)$/;
/** What a fan does with a fact: "i think about that number all the time". */
const THINK = /(?:^|[^\p{L}\p{N}'])(?:think|thinks|thinking|thought|talk|talks|talking|talked|know|knows|knew|forget|forgets|forgot|care|cares|cared|normal|obsessed|cry|crying|scream|screaming|wonder|wondering|hear|heard|read|learn|learned|learnt)(?: (?:a lot|so much|too much|enough|constantly|nonstop|daily|still|always|often))? *$/u;
const WORK = /^(?:number|numbers|song|songs|album|albums|record|records|week|night|year|stretch|bar|chart|tour|stat|stats|fact|story|detail|part|bit|moment|show|one|era)$/;
/**
 * Every "about" of the lead. `ok`: it means "roughly", or points at the site's own things, or comes after think/talk/
 * know with the piece's own work behind it (`thought`): a title or an award show that `stated` holds, or
 * this/that/the with a thing like "number" or "song". Never a person: "think about him", "talk about joe".
 */
function abouts(lead, stated = []) {
  const text = clean(lead).toLowerCase();
  return [...text.matchAll(/\babout\b(?: +([\p{L}\p{N}']+))?(?: +([\p{L}\p{N}']+))?/gu)].map((m) => {
    const [, next = '', after = ''] = m;
    const pointed = ['this', 'that', 'the', 'these', 'those'].includes(next);
    const rough = NUMBER.test(next) || ((next === 'a' || next === 'an') && LENGTH.test(after)) || ['it', 'time', 'to'].includes(next) || (next === 'how' && /^(?:long|many|much|short|few)$/.test(after)) || (pointed && (after === '' || OF_THE_SITE.test(after)));
    const rest = flat(text.slice(m.index + 'about'.length));
    const thought = !rough && THINK.test(text.slice(0, m.index)) && ((pointed && WORK.test(after)) || stated.some((t) => rest.startsWith(t)));
    return { said: m[0].trim(), at: m.index, ok: rough || thought, thought };
  });
}
function aboutFindings(lead, stated) {
  const bad = abouts(lead, stated).filter(({ ok }) => !ok).map(({ said }) => said);
  return bad.length ? [`rewrite: ${list(bad)} says what or whom something is about; "about" may only mean "roughly" ("about six years") or point at the site's own things.`] : [];
}

const BREAK = '(?:break|breaks|breaking|broke|broken)';
/** "about" as "roughly" is no statement about a song: "13 songs in about six years". */
const ROUGHLY = '(?! +(?:\\d|a |an |half|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))';
/** For whom: a person. "wrote it for him", "for joe", "for her ex". Not "wrote it alone for her ninth-grade talent show". */
const WHOM = `(?:him|them|her(?! +[a-z])|(?:her|his|their|my|a|an|the|some|that|this) (?:boyfriend|girlfriend|ex|lover|man|guy|boy|husband|fianc(?:e|é)?|crush|partner|love|one)|someone|somebody|${[...PARTNER].filter((w) => !SELF.has(w)).join('|')})`;
/** Why something ended, who was at fault, how anybody felt, whom a song is about (docs/social/blank-spaces-series.md): never, in any words listed here. */
export const PRIVATE = new RegExp(`\\b(?:${[
  `${BREAK}[ -]?ups?`, 'breakups?', `${BREAK} (?:it|things) off`, 'split(?:s|ting)?(?:[ -]up)?', 'part(?:ed|ing|s)? ways', 'call(?:s|ed|ing)? it (?:off|quits)', 'ended (?:it|things)', 'end(?:s|ing)? things',
  'dump(?:ed|s|ing)?', 'cheat(?:ed|ing|s|er|ers)?', 'affairs?', 'unfaithful', 'infidelity', 'betray(?:ed|s|ing|al|als)?', 'ghost(?:ed|ing)', 'left (?:her|him)', 'walk(?:ed|s|ing)? (?:away|out)',
  'mov(?:e|ed|es|ing) on from', '(?:she|he|they) moved on', 'rebounds?', 'got away', 'relationship (?:ended|ends|ending|failed|fell)', 'better off', 'did (?:her|him) wrong', 'worth it', 'went back', 'back together', 'never ever', 'meant to be', '(?:in|out of) love', 'love of (?:her|his) life', 'soul ?mates?', 'love (?:letters?|songs?) (?:to|for|about)', 'f(?:a|e)ll(?:s|ing)? (?:out|apart)', 'divorc\\w*', 'drama', 'messy', 'toxic', 'scandal\\w*', 'feud\\w*',
  'rumou?r\\w*', 'alleged\\w*', 'reportedly', 'supposedly', 'secretly', 'gossip\\w*', 'pregnan\\w*', 'hook(?:ed|ing|s)? up', 'flings?', 'slept',
  'at fault', 'faults?', 'blam(?:e|ed|es|ing)', 'guilty', 'because of (?:him|her|them)', 'why (?:it|they|she|he|things) (?:ended|began|started|left|broke|split|fell|did|didn\'t)',
  `heart[ -]?(?:break|breaks|breaking|broken|ache)`, `${BREAK} (?:her|his|their|my|your|our|a|the) hearts?`, 'hearts? (?:was |were |is |are |got |gets )?(?:broken|shattered|crushed)',
  'hurt(?:s|ing)?', 'devastat\\w*', 'miserable', 'lonel(?:y|iness)', 'happ(?:y|ier|iest) (?:with|together)', 'griev\\w*', 'mourn\\w*', 'regret\\w*', 'bitter(?:ness)?', 'jealous\\w*', 'resent\\w*', 'revenge', 'aveng\\w*',
  'inspir\\w*', 'muses?', 'dedicat\\w*', 'diss(?:es|ed|ing)?', 'shade', 'aimed at', 'refer(?:s|red|ring)? to', 'call(?:s|ed|ing)? (?:him |her |them )?out',
  `(?:wrote|writes?|writing|written|penned|sang|sings?|sung)\\b[^.!?]{0,40}\\b(?:for ${WHOM}|about${ROUGHLY})`, `(?:songs?|tracks?|albums?|bridges?|verses?|chorus(?:es)?|lyrics?|ballads?|anthems?)\\b[^.!?]{0,60}\\babout${ROUGHLY}`,
  'ex(?:es)?', 'ex[- ](?:boyfriends?|girlfriends?|partners?|lovers?)',
].join('|')})\\b`, 'i');

function privateFindings(lead, stated) {
  // An "about" after think/talk/know that the rule above lets through is no statement of what a song is about.
  let text = clean(lead).toLowerCase(); // as abouts() reads it, so that `at` points at the same place
  for (const { at } of abouts(lead, stated).filter(({ thought }) => thought).reverse()) text = `${text.slice(0, at)}ab0ut${text.slice(at + 'about'.length)}`;
  const told = PRIVATE.exec(text);
  return told ? [`rewrite: "${told[0]}" speaks of a break-up, of blame, of how somebody felt or of whom a song is about; the piece says who, when and how long, nothing else.`] : [];
}

const BEFORE = /^(?:a|an|this|that|these|those|her|his|their|my|your|our|its|each|every|some|any|no|another|both|all|which|what|whose|few|many|several|more|most|first|last|next|final|longest|shortest|biggest|long|short|big|little|new|old|other|whole|between|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/;
const AFTER = /^(?:are|were|between|after|before|lasted|lasts|last|got|grew|add|where|she|he|they|of)$/;
/** In front of one of these it is the name of the thing: "our blank spaces timeline", "taylor's blank spaces page". */
const NAMES = /^(?:timeline|page|series|map|chart|reel|reels|site|bar|video|videos|post|posts)$/;
/** "Blank Spaces" is the timeline's name, after the song. Never one stretch of her life, never the gaps. */
export function seriesFindings(lead, piece) {
  const bad = [];
  const titled = /\bblank[ -]space\b/i.test(clean(piece));
  const text = clean(lead);
  for (const m of text.matchAll(/(?:([\p{L}\p{N}']+) +)?\bblank[ -]space(s?)\b(?: +([\p{L}\p{N}']+))?/giu)) {
    const [whole, before = '', plural, after = ''] = m;
    const owned = BEFORE.test(before.toLowerCase()) || /'s$/.test(before);
    if ((!plural && !titled) || (owned && !(plural && NAMES.test(after.toLowerCase()))) || (plural && AFTER.test(after.toLowerCase()))) bad.push(whole.trim());
  }
  const within = /\bblank[ -]spaces +(?:in|during|through|throughout|across|from) +(?:her|his|their|taylor'?s?|a|each|every)\b/i.exec(text);
  if (within) bad.push(within[0]);
  const gap = /\bgaps?\b/i.test(clean(piece)) ? null : /\bgaps?\b/i.exec(text);
  return [
    ...(bad.length ? [`rewrite: ${list(bad)} treats a blank space as a stretch of her life; "Blank Spaces" is only the name of the site's whole timeline.`] : []),
    ...(gap ? [`rewrite: "${gap[0]}" makes it about the gaps; the piece is about who, when and how long, and never about the gaps.`] : []),
  ];
}

/** Every rule above, in one list. Empty means code has nothing against these words. */
export function ruleFindings(lead, { piece, reference = '', numbers = new Set(), archive = [], titles = [] }) {
  const counted = new Set([...numbers, ...spans(`${reference}\n${proseOf(piece)}`)]);
  const stated = statedIn(lead, { piece, reference, titles }).names;
  return [...wordFindings(lead, { piece, reference, numbers: counted, archive, titles }), ...numberFindings(lead, counted), ...quoteFindings(lead, piece), ...aboutFindings(lead, stated), ...privateFindings(lead, stated), ...seriesFindings(lead, piece)];
}
