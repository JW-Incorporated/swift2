// Are the words of a carousel true, and may they be told (docs/social/carousels.md)?
// A fact slide says nothing of its own: its date, headline and note are copied
// from one story of the site's archive that may be used (links/stories.mjs `hold`),
// and are compared with that story here. The cover and the caption are free
// words, so every number, name and big claim in them has to come from those stories;
// what else they say is for the judge. The alt text is derived from the slide.
//
// Runs three times: when the piece is built, in the draft gates, and right before
// it is sent. So a story that was withdrawn or corrected meanwhile stops the piece.
import { eras } from '../../../supabase/seed/eras-data.mjs';
import { eraIdOf } from '../../lib/story-slug.mjs';
import { blockedTopic } from '../links/topics.mjs';
import { withoutCaptionLinks } from './caption-links.mjs';
import { dateLabel } from '../links/text.mjs';
import { factSlides } from './carousel-item.mjs';
import { capitalsIn, carriesClaim, claimsIn, isWholeSentences, namesIn, numbersIn, wordsOf } from './carousel-words.mjs';
import { countText, dayMathIssues } from './day-math.mjs';

/** The last slide says one of these and points to the site. It asks nothing: a question to the reader reads as a quiz. */
export const END_LINES = [
  'There are more where these came from.',
  'Each of these has a longer story.',
  'More of these are on the way.',
  'The small details are the good part.',
];
/** The questions the last slide used to ask, still taken on a carousel that was made with one. Never chosen again. */
const RETIRED_END_LINES = ['Which one were you there for?', 'Which one do you still think about?', 'Which one still gives you chills?', 'Which one should we tell next?'];
export const END_NOTE = 'These stories, with their sources, are in our archive.';

export const ALWAYS_NAMED = new Set(['taylor', 'swift', 'taylor swift', 'swiftie', 'swifties', 'i', "i'm", "i'd", "i've", "i'll"]);
/** From the seed: the site's own list (eras.ts) has types that only exist after `sync:content`, which the poster does not run. A test keeps the two equal. */
export const ERA_NAMES = new Map(eras.map((era) => [eraIdOf(era.slug), era.album]));

/** What a screen reader says for a slide: nothing but the slide itself. */
export const altOf = (slide) =>
  [`Slide in the colors of the ${ERA_NAMES.get(slide.eraId)} era.`.replace('the The ', 'The '), 'It reads:', [slide.kicker, slide.title, slide.note].filter(Boolean).join('. ')].join(' ');

const toldBy = (story) => `${story.title} ${story.lead} ${dateLabel(story)}`;
/**
 * Is a big claim backed? On the cover it speaks for every slide, so every story must say it;
 * in the caption one story is enough. Where the story says it in other words, `claims` binds
 * it: [{ word, quotes }], one quote per fact slide, each found in its story and saying the claim.
 */
function claimIssues(item, cover, stories) {
  const issues = [];
  const bound = new Set();
  for (const { word, quotes } of item.claims ?? []) {
    const wrong = stories.findIndex((s, i) => !carriesClaim(quotes[i], word, toldBy(s)));
    if (quotes.length !== stories.length || wrong >= 0) issues.push(`claims: "${word}" needs one quote per story, of three words or more, found in it and saying "${word}" or the like; number ${wrong + 1 || quotes.length} is not`);
    else bound.add(word);
  }
  const says = stories.map((s) => new Set(claimsIn(toldBy(s))));
  for (const [where, text, backed] of [['the cover', cover, (c) => says.every((s) => s.has(c))], ['the caption', wordsOfCaption(item.body), (c) => says.some((s) => s.has(c))]]) {
    for (const claim of claimsIn(text)) if (!bound.has(claim) && !(says.length && backed(claim))) issues.push(`${where}: the claim "${claim}" is not in ${where === 'the cover' ? 'every one' : 'any'} of the stories; say it otherwise or bind it in \`claims\``);
  }
  return issues;
}

/** The caption without its links: a page's address is code's, not a claim, and a slug or an era id holds numbers and words no story has to say. */
const wordsOfCaption = withoutCaptionLinks;

/** Is one still what its archive story says? Also used by the daily stories (lib/story-facts.mjs). */
export function factSlideIssues(slide, story) {
  if (!story.date) return [`the story ${slide.story} may not be used: ${story.hold}`];
  return [
    story.hold && `the story ${slide.story} may not be used: ${story.hold}`,
    slide.eraId !== story.eraId && `the story belongs to the era ${story.eraId}`,
    slide.kicker !== dateLabel(story) && `the date must read "${dateLabel(story)}"`,
    slide.title !== story.title && !isWholeSentences(slide.title, story.lead) && "the headline is not the story's own headline or whole sentences of its summary",
    slide.note !== undefined && (slide.note === slide.title || !isWholeSentences(slide.note, story.lead)) && "the note is not whole sentences of the story's summary",
    slide.big !== undefined && !(/\d/.test(slide.big) && ` ${slide.title} `.includes(` ${slide.big} `)) && `"${slide.big}" is not a number in the headline`,
  ].filter(Boolean);
}

/** A number beside a name or another number must share one story with it: "17 songs in Tokyo" mixes two. `texts` = what each story says, `n` = the number of stories. */
export function mixedUp(text, texts, archive, n) {
  const told = texts.map((t) => ({ numbers: new Set(numbersIn(t)), words: new Set(wordsOf(t).map((w) => w.replace(/'s$/, ''))) }));
  return String(text ?? '').split(/[.,;:!?]+\s|\n|—| (?:and|then|to|while|but) /i).find((part) => {
    const numbers = numbersIn(part).filter((x) => x !== String(n));
    const names = namesIn(part, archive).filter((x) => !ALWAYS_NAMED.has(x));
    return numbers.length && numbers.length + names.length > 1 && !told.some((t) => numbers.every((x) => t.numbers.has(x)) && names.every((x) => x.split(' ').every((w) => t.words.has(w))));
  });
}

/** What is wrong with the words; `[]` when every fact stands. `archive` = links/stories.mjs `loadArchive`. */
export function carouselFactIssues(item, archive) {
  const byId = new Map(archive.map((story) => [story.id, story]));
  const issues = [];
  const stories = [];
  let last = '';
  for (const [i, slide] of item.slides.entries()) {
    const at = `slide ${i + 1}`;
    if (!ERA_NAMES.has(slide.eraId)) issues.push(`${at}: there is no era "${slide.eraId}"`);
    else if (item.altText?.[i] !== altOf(slide)) issues.push(`${at}: the alt text must be the text derived from the slide: "${altOf(slide)}"`);
    if (slide.kind !== 'fact') continue;
    const story = byId.get(slide.story);
    if (!story) {
      issues.push(`${at}: the story ${slide.story} is not in the archive (withdrawn, or a wrong id)`);
      continue;
    }
    issues.push(...factSlideIssues(slide, story).map((issue) => `${at}: ${issue}`));
    if (!story.date) continue;
    stories.push(story);
    const when = [story.date.year, story.date.month, story.date.day ?? 0].map((n) => String(n).padStart(4, '0')).join('-');
    if (when < last) issues.push(`${at}: the slides must run from the oldest to the newest`);
    last = when;
  }
  const end = item.slides.at(-1);
  if (![...END_LINES, ...RETIRED_END_LINES].includes(end.title) || (end.note !== undefined && end.note !== END_NOTE)) issues.push('the last slide: only the fixed lines of END_LINES and END_NOTE');

  const cover = item.slides[0];
  // A Day Math piece says one thing no story says, the count between its own dates (lib/day-math.mjs). It is made
  // again below, so its days and its two dates count as said by each of its stories. Nothing else of the count slide does.
  const counted = countText(item);
  const tells = (story) => (counted ? `${toldBy(story)} ${counted}` : toldBy(story));
  const told = stories.map(tells).join(' ');
  const numbers = new Set([...numbersIn(told), String(factSlides(item).length)]);
  const words = new Set(wordsOf(told));
  for (const [where, text] of [['the cover', [cover.title, cover.note].filter(Boolean).join('. ')], ['the caption', wordsOfCaption(item.body)]]) {
    const blocked = blockedTopic({ title: text, lead: '' });
    if (blocked) issues.push(`${where}: ${blocked}`);
    for (const n of numbersIn(text)) if (!numbers.has(n)) issues.push(`${where}: the number ${n} is in none of the stories`);
    const mixed = mixedUp(text, stories.map(tells), archive, factSlides(item).length);
    if (mixed) issues.push(`${where}: "${mixed.trim()}" puts together what no single story says`);
    for (const name of namesIn(text, archive)) if (!name.split(' ').every((w) => words.has(w)) && !ALWAYS_NAMED.has(name)) issues.push(`${where}: the name "${name}" is in none of the stories`);
  }
  return [...issues, ...dayMathIssues(item, stories), ...claimIssues(item, [cover.title, cover.note].filter(Boolean).join('. '), stories)];
}

const near = (a, b) => {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 2) return a === b;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) row = row.reduce((next, _, j) => [...next, j ? Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row[b.length] <= 2;
};
/** A hold that says the story itself is in doubt now. Any other one is our rule about what to post, which says nothing about its truth. */
const IN_DOUBT = /^(?:unconfirmed|no source|withdrawn)/;

/**
 * Does a posted fact slide say something its story no longer does? Looks at what matters: the
 * date, numbers, names and big claims, and whether the story is still confirmed. A typo put
 * right or a nicer headline is no correction, unless most of the slide's words are gone.
 */
export function outdatedFact(slide, story) {
  if (IN_DOUBT.test(story.hold ?? '')) return `the story is no longer confirmed: ${story.hold}`;
  if (story.date && slide.kicker !== dateLabel(story)) return `the date is now ${dateLabel(story)}`;
  const told = [slide.title, slide.note].filter(Boolean).join('. ');
  // The slide was copied from title and summary; the long text may still hold an old number.
  const source = `${story.title}. ${story.lead}`;
  const now = `${source} ${story.body ?? ''}`;
  const has = new Set([...numbersIn(source), ...claimsIn(source)]);
  const lost = [...numbersIn(told), ...claimsIn(told)].find((f) => !has.has(f));
  const words = wordsOf(now);
  const gone = (w) => !words.some((x) => near(w, x.replace(/'s$/, '')));
  const name = capitalsIn(told).find(gone);
  if (lost ?? name) return `"${lost ?? name}" is no longer in the story`;
  const long = wordsOf(told).filter((w) => w.length > 3);
  return long.filter(gone).length > long.length / 2 ? 'the story reads very differently now' : null;
}
