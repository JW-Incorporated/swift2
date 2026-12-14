// The fact check of a piece. Every piece quotes the BODY of its stories word for word, never the
// headline or the lead: those are shorter, and have been wrong. A quote that is no
// longer in its story (corrected or withdrawn) blocks the piece, and every number, name, song
// title and "first/most/only" in the post must stand in those quotes. The check reads words, it
// does not understand them: a person still has to read the post.
import { MONTHS, plain } from '../links/text.mjs';

const low = (text) => plain(text).toLowerCase();
/** 96,000 and 96000 are one number. */
const joined = (text) => text.replace(/(?<=\d),(?=\d{3})/g, '');
const WORD = /[\p{L}\p{N}]+(?:['.:][\p{L}\p{N}]+)*/gu;
const tokens = (text) => joined(low(text)).match(WORD) ?? [];
const bare = (word) => word.replace(/'s$/, '');

const NUMBERS = new Set('two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty ninety hundred hundreds thousand thousands million billion half twice double third fourth fifth'.split(' '));
const CLAIMS = new Set('first last only ever record most biggest smallest youngest oldest longest shortest fastest highest'.split(' '));
/** Capital letters that name nobody: words a sentence of ours may open with, and names every fan knows. */
const COMMON = new Set(
  `a about after album all and answers are as at be before best but cities did does everyone for from good grammys happy hard he how i i'm i'd if imagine important in is it later meanwhile new no not of on one or people post quick real recorded she singing so some somebody somewhere songs still tell that the then there they those to try was we were what when where which who whose write writing you
  taylor swift swiftie swifties eras tour tv grammy cmas vmas christmas ${MONTHS.join(' ').toLowerCase()}`.split(/\s+/),
);

/** The date of a story, in every form a post may use. */
const dateWords = (date) => [date.year, MONTHS[date.month - 1], date.day].filter(Boolean).join(' ');

/** All the words a set of facts allows: the quotes and the dates of their stories. */
export const evidenceFor = (facts, stories) =>
  facts.map(({ story, quote }) => [quote, stories.get(story)?.date && dateWords(stories.get(story).date)].filter(Boolean).join(' ')).join(' \n ');

/** Quotes that are not in their story any more, and stories that may not be used. */
export function sourceProblems(facts, stories) {
  return facts.flatMap(({ story: slug, quote }) => {
    const story = stories.get(slug);
    if (!story) return [`the story ${slug} is not in the archive`];
    if (story.hold) return [`the story ${slug} is held: ${story.hold}`];
    return low(story.body ?? '').includes(low(quote)) ? [] : [`the text of the story ${slug} does not say "${quote}"`];
  });
}

/** Words of fact in `text` that the evidence does not hold. `own` are words the author answers for, each with a reason. */
export function unproved(text, evidence, own = {}) {
  const known = new Set(tokens(evidence).flatMap((word) => [word, bare(word)]));
  const missing = new Set();
  for (const sentence of plain(text.replace(/\n+/g, ' | ')).split(/(?<=[.!?|]"?) /)) {
    const asks = /\?"?$/.test(sentence.replace(/[\s|]+$/, ''));
    for (const [word] of joined(sentence).matchAll(WORD)) {
      const key = bare(word.toLowerCase());
      const isFact = /\d/.test(word) || NUMBERS.has(key) || (CLAIMS.has(key) && !asks) || (/^\p{Lu}/u.test(word) && !COMMON.has(key));
      if (isFact && !known.has(key) && !known.has(word.toLowerCase()) && !Object.hasOwn(own, key)) missing.add(word);
    }
  }
  for (const [, title] of plain(text).matchAll(/"([^"]+)"/g)) if (!low(evidence).includes(low(title).replace(/[.,!?]$/, ''))) missing.add(`"${title}"`);
  return [...missing];
}
