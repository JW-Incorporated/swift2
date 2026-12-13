// Are the words of a carousel true, and may they be told (docs/social/carousels.md)?
// A fact slide says nothing of its own: its date, headline and note are copied
// from one story of the site's archive that may be used (links/stories.mjs `hold`),
// and are compared with that story here. The cover and the caption are free
// words, so every number and name in them has to come from those stories.
//
// Runs three times: when the piece is built, in the draft gates, and right before
// it is sent. So a story that was withdrawn or corrected meanwhile stops the piece.
import { blockedTopic } from '../links/topics.mjs';
import { dateLabel, plain } from '../links/text.mjs';
import { factSlides } from './carousel-item.mjs';

/** The last slide asks one of these, or says the first line and points to the site. */
export const END_LINES = [
  'There is a story for every day of it',
  'Which one were you there for?',
  'Which one do you remember best?',
  'Which one still gives you chills?',
  'Which one should we tell next?',
];
export const END_NOTE = 'Every story, with its sources, is in our archive.';

const NUMBER_WORDS = 'two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const ALWAYS_NAMED = new Set(['taylor', 'swift', 'swiftie', 'swifties', 'i', "i'm", "i'd", "i've", "i'll"]);

/** Every number in `text`, words and digits alike, as digits. */
function numbersIn(text) {
  const spelled = (plain(text).toLowerCase().match(/\p{L}+/gu) ?? []).map((w) => NUMBER_WORDS.indexOf(w)).filter((i) => i >= 0).map((i) => String(i + 2));
  return [...(plain(text).match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, '')), ...spelled];
}
const wordsOf = (text) => plain(text).toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
/** Capitalised words that do not open a sentence or a line. */
const namesIn = (text) =>
  String(text ?? '').split(/\n+|(?<=[.!?:])\s+/).flatMap((s) => (plain(s).match(/[\p{L}\p{N}'’]+/gu) ?? []).slice(1)).filter((w) => /^\p{Lu}/u.test(w)).map((w) => w.toLowerCase());

/** Whole sentences of `lead`, from anywhere in it. A cut sentence can say something else than the story does. */
export function isWholeSentences(text, lead) {
  const sentences = plain(lead).split(/(?<=[.!?]["”']?)\s+(?=\S)/);
  return sentences.some((_, from) => sentences.slice(from).some((__, n) => sentences.slice(from, from + n + 1).join(' ') === text));
}

/** What is wrong with the words; `[]` when every fact stands. `archive` = links/stories.mjs `loadArchive`. */
export function carouselFactIssues(item, archive) {
  const byId = new Map(archive.map((story) => [story.id, story]));
  const issues = [];
  const stories = [];
  let last = '';
  for (const [i, slide] of item.slides.entries()) {
    if (slide.kind !== 'fact') continue;
    const at = `slide ${i + 1}`;
    const story = byId.get(slide.story);
    if (!story) {
      issues.push(`${at}: the story ${slide.story} is not in the archive (withdrawn, or a wrong id)`);
      continue;
    }
    if (story.hold) issues.push(`${at}: the story ${slide.story} may not be used: ${story.hold}`);
    if (!story.date) continue;
    stories.push(story);
    if (slide.eraId !== story.eraId) issues.push(`${at}: the story belongs to the era ${story.eraId}`);
    if (slide.kicker !== dateLabel(story)) issues.push(`${at}: the date must read "${dateLabel(story)}"`);
    if (slide.title !== story.title && !isWholeSentences(slide.title, story.lead)) issues.push(`${at}: the headline is not the story's own headline or whole sentences of its summary`);
    if (slide.note !== undefined && (slide.note === slide.title || !isWholeSentences(slide.note, story.lead))) issues.push(`${at}: the note is not whole sentences of the story's summary`);
    if (slide.big !== undefined && !(/\d/.test(slide.big) && ` ${slide.title} `.includes(` ${slide.big} `))) issues.push(`${at}: "${slide.big}" is not a number in the headline`);
    const when = [story.date.year, story.date.month, story.date.day ?? 0].map((n) => String(n).padStart(4, '0')).join('-');
    if (when < last) issues.push(`${at}: the slides must run from the oldest to the newest`);
    last = when;
  }
  const end = item.slides.at(-1);
  if (!END_LINES.includes(end.title) || (end.note !== undefined && end.note !== END_NOTE)) issues.push('the last slide: only the fixed lines of END_LINES and END_NOTE');

  const cover = item.slides[0];
  const told = stories.map((s) => `${s.title} ${s.lead} ${dateLabel(s)}`).join(' ');
  const numbers = new Set([...numbersIn(told), String(factSlides(item).length)]);
  const words = new Set(wordsOf(told));
  for (const [where, text] of [['the cover', [cover.title, cover.note].filter(Boolean).join('. ')], ['the caption', item.body]]) {
    const blocked = blockedTopic({ title: text, lead: '' });
    if (blocked) issues.push(`${where}: ${blocked}`);
    for (const n of numbersIn(text)) if (!numbers.has(n)) issues.push(`${where}: the number ${n} is in none of the stories`);
    for (const name of namesIn(text)) {
      const bare = name.replace(/’/g, "'").replace(/'s$/, '');
      if (!words.has(bare) && !ALWAYS_NAMED.has(bare)) issues.push(`${where}: the name "${bare}" is in none of the stories`);
    }
  }
  return issues;
}
