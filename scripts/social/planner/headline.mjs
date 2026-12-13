// One short line from a headline, by leaving words off its end at a natural border and nowhere else.
// Nothing is rewritten. When leaving words off could change what the headline says, there is no short
// line, and the video shows the whole headline on the site's own page instead.
import { clean, curly } from './words.mjs';

/** Longest line that reads in one look. A song title in quotes counts as one word. */
export const MOST_WORDS = 8;
const LEAST_WORDS = 4;

/** A figure, a rank or a "no" may hang on the very words that would go: "the first artist to do it — twice". */
const HANGS_ON_THE_REST = /\d|(?<!\p{L})(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|only|most|best|biggest|largest|longest|youngest|highest|record|ever|never|no|not|every|all|last|almost|nearly|more|less|than|up|is|are|was|were|may|might|could|would|will|says?|said|credits|rumou?red|\p{L}+n[’']t)(?!\p{L})/iu;
/** Words at the head of what is left off that take something back, or say who claims it. */
const TAKES_BACK = /\b(?:not|but|except|unless|if|until|without|reportedly|allegedly|rumou?red|per|says?|said|claims?|according|denie[sd]|maybe|may|might|could|source|sources)\b/i;
/** A closing phrase with a figure or a rank in it is the news itself: "for the first time", "for $3 million". */
const WEIGHTY = /\d|\b(?:first|only|last|record|most|million|billion)\b/i;
/** Where a closing phrase may begin. "from", "of", "to", "as", "by" and "after" stay: the thought needs them. */
const TAIL = /^(?:at|for|with|on|during)$/i;
const VERB = /^(?:\p{Ll}+s|\p{Ll}+ed|won|sang|wore|got|gave|took|made|met|led|sold|hit|set|went|came|told|brought|sent|kept|wrote)$/u;

/** After one of these comes a thing or what it is like, not what it does: "a married man". */
const DETERMINER = /^(?:an?|the|her|his|their|its)$/i;

const bareWord = (word) => word.replace(/[“”"‘’'.,;:!?()]/g, '');
const inQuotes = (words, i) => {
  const before = words.slice(0, i).join(' ');
  return (before.match(/“/g) ?? []).length > (before.match(/”/g) ?? []).length;
};
const weight = (text) => clean(text.replace(/“[^”]+”/g, 'title')).split(' ').length;

/** True when `head` can stand alone: a name, a verb after it, and something said about it. */
function stands(head) {
  const words = head.split(' ');
  if (words.length < LEAST_WORDS - 1 || weight(head) > MOST_WORDS) return false;
  if (!/^\p{Lu}|^“/u.test(head) || /[“(]/.test(words.at(-1))) return false;
  return words.slice(1, -1).some((word, i) => VERB.test(bareWord(word)) && !inQuotes(words, i + 1) && !/[’'](?:s|)$/.test(word) && !DETERMINER.test(words[i]));
}

/** Her name may go only when nobody else is left holding the line. */
const keepsHer = (head, whole) => !/\bTaylor\b/.test(whole) || /\bTaylor\b/.test(head);

/** `title` as one line of at most `MOST_WORDS`, or null. Always the title's own words from its start. */
export function shortLine(title) {
  const whole = curly(title).replace(/\.$/, '');
  if (weight(whole) <= MOST_WORDS && !/[:;—]/.test(whole)) return whole;
  const words = whole.split(' ');
  const cuts = [];
  for (let i = LEAST_WORDS - 1; i < words.length; i += 1) {
    if (inQuotes(words, i)) continue;
    const strong = /[,:;]$/.test(words[i - 1]) || /^[—–]/.test(words[i]);
    if (strong || TAIL.test(words[i])) cuts.push({ i, strong });
  }
  // The longest line that fits says the most; a stop in the sentence is a better place than a phrase.
  for (const { i, strong } of cuts.sort((a, b) => Number(b.strong) - Number(a.strong) || b.i - a.i)) {
    const head = words.slice(0, i).join(' ').replace(/[,:;—–]$/, '').trim();
    const rest = words.slice(i).join(' ');
    if (!strong && WEIGHTY.test(rest)) continue;
    if (stands(head) && keepsHer(head, whole) && !HANGS_ON_THE_REST.test(head.replace(/“[^”]+”/g, '')) && !TAKES_BACK.test(rest.split(/[,:;]/)[0])) return head;
  }
  return null;
}
