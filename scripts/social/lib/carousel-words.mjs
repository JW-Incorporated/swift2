// Small reading rules for the words on a carousel (lib/carousel-facts.mjs): where a sentence
// ends, and which numbers, names and big claims a text holds. In doubt each says the
// stricter thing: no sentence break, and a claim rather than none.
import { ENTITIES } from '../links/entities.mjs';
import { plain } from '../links/text.mjs';

const ABBREVIATIONS = new Set('no nos vs jr sr mr mrs ms dr prof st mt ft feat co inc ltd corp bros dept est approx ca cf al ave blvd rd etc vol pt ed jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun'.split(' '));
/** Names that carry their own mark: "ME!", "...Ready for It?", "Yahoo!". */
const MARKED_NAMES = /^(?:ME|It|Yahoo|Jeopardy)[!?]$/;

/** Does a sentence surely end between `word` ("Omaha.") and `next`? */
function endsSentence(word, next) {
  const bare = word.replace(/^[^\p{L}\p{N}]+/u, '').replace(/["')\]]+$/, '');
  if (!/^["'(]*[\p{Lu}\p{N}]/u.test(next) || MARKED_NAMES.test(bare)) return false;
  if (!bare.endsWith('.')) return true;
  const stem = bare.slice(0, -1);
  // "U.S.", "p.m.", "maybe...", an initial, a listed short form, or any short capitalised word ("Ariz.", "Tenn.").
  return !(stem.includes('.') || stem.length < 2 || ABBREVIATIONS.has(stem.toLowerCase()) || /^\p{Lu}\p{L}{1,4}$/u.test(stem));
}

export function sentencesOf(text) {
  const words = plain(text).split(' ');
  const out = [[]];
  for (const [i, word] of words.entries()) {
    out.at(-1).push(word);
    if (i + 1 < words.length && /[.!?]["')\]]*$/.test(word) && endsSentence(word, words[i + 1])) out.push([]);
  }
  return out.map((s) => s.join(' '));
}

/** Whole sentences of `lead`, from anywhere in it. A cut sentence can say something else than the story does. */
export function isWholeSentences(text, lead) {
  const sentences = sentencesOf(lead);
  return sentences.some((_, from) => sentences.slice(from).some((__, n) => sentences.slice(from, from + n + 1).join(' ') === text));
}

const COUNTED = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const ORDINALS = 'third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const TENS = 'thirty forty fifty sixty seventy eighty ninety'.split(' ');
const LARGE = /^(hundred|thousand|million|billion|trillion|dozen)s?$/;
/** "one" is as often a pronoun, and "zero" a figure of speech. */
const spelled = (word) => {
  if (COUNTED.indexOf(word) > 1) return String(COUNTED.indexOf(word));
  if (ORDINALS.includes(word)) return String(ORDINALS.indexOf(word) + 3);
  if (TENS.includes(word)) return String((TENS.indexOf(word) + 3) * 10);
  return LARGE.exec(word)?.[1] ?? null;
};
const lower = (text) => plain(text).toLowerCase().replace(/\bnumber one\b/g, 'no. 1');
export const wordsOf = (text) => lower(text).match(/[\p{L}\p{N}']+/gu) ?? [];
/** Every number in `text`, words and digits alike, as digits; "million" and the like as themselves. */
export const numbersIn = (text) => [...(lower(text).match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, '')), ...(lower(text).match(/\p{L}+/gu) ?? []).map(spelled).filter(Boolean)];

const CLAIM = /\b(?:biggest|largest|highest|greatest|longest|youngest|oldest|fastest|first|last|only|every|everyone|nobody|never|always|ever|most|records?|all[- ]time|unprecedented|sold[- ]out|best|loudest|brightest|no one else|unlike any(?: other)?|top|history)\b/g;
/** The big claims a text makes, each in one spelling. */
export const claimsIn = (text) => [...new Set((lower(text).match(CLAIM) ?? []).map((c) => c.replace(/-/g, ' ').replace(/^records$/, 'record')))];

/** Other ways a story says the same. A quote that binds a claim holds the claim itself or one of these. */
const EQUALS = { first: ['opens', 'opening', 'kicks off', 'debut', 'debuts'], last: ['final', 'closes', 'closing', 'ends'], biggest: ['largest'], largest: ['biggest'], 'sold out': ['sells out', 'sellout'], 'no one else': ['only'], only: ['no one else'] };
const QUOTE_WORDS = 3;
/** Does `quote` stand in `told`, long enough to mean something, and does it carry the claim `word`? */
export function carriesClaim(quote, word, told) {
  const words = wordsOf(quote);
  const line = ` ${words.join(' ')} `;
  return words.length >= QUOTE_WORDS && ` ${wordsOf(told).join(' ')} `.includes(line) && (claimsIn(quote).includes(word) || (EQUALS[word] ?? []).some((e) => line.includes(` ${e} `)));
}

const bare = (word) => word.toLowerCase().replace(/’/g, "'").replace(/'s$|'$/, '');
/** Capitalised words that do not open a sentence or a line. */
export const capitalsIn = (text) =>
  String(text ?? '').split(/\n+|(?<=[.!?:])\s+/).flatMap((s) => (plain(s).match(/[\p{L}\p{N}'’]+/gu) ?? []).slice(1)).filter((w) => /^\p{Lu}/u.test(w)).map(bare);

const indexes = new WeakMap();
/**
 * The names the archive knows: words it writes with a capital inside a sentence and never
 * small ("kelce", not "red"), and the full names of people and places.
 */
function namesOf(archive) {
  if (indexes.has(archive)) return indexes.get(archive);
  const [capital, small] = [new Set(), new Set()];
  for (const text of archive.flatMap((s) => [s.title, s.lead, s.body])) {
    for (const w of capitalsIn(text)) capital.add(w);
    for (const w of plain(text).match(/(?<![\p{L}\p{N}'])\p{Ll}[\p{L}\p{N}']*/gu) ?? []) small.add(bare(w));
  }
  const index = { words: new Set([...capital].filter((w) => w.length > 2 && !small.has(w))), full: ENTITIES.flatMap(({ full }) => full.map(lower)).filter((n) => n.includes(' ')) };
  indexes.set(archive, index);
  return index;
}
/** Every name in `text`, however it is written: lowercase captions name people too. */
export function namesIn(text, archive) {
  const { words, full } = namesOf(archive);
  const padded = ` ${wordsOf(text).map(bare).join(' ')} `;
  return [...new Set([...capitalsIn(text), ...wordsOf(text).map(bare).filter((w) => words.has(w)), ...full.filter((n) => padded.includes(` ${n} `))])];
}
