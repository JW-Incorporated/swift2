// The fact gate: reads a finished sentence as a stranger would and refuses any name, number or
// date that is not in the two stories. It works from the stories, not from the template, so it
// holds for a sentence a model has polished too. An empty list means the sentence may be used.
import { escapeRe, gapLabel, MONTHS, plain, quotable, roundDays, yearsToTheDay } from './text.mjs';

const ORDER_WORDS = /\b(?:first|last|latest|earliest|again|never|ever|only|once more|since|return(?:s|ed)?|most|record)\b/i;
/** Number words are numbers: a sentence cannot get past the digits check by spelling one out. */
const NUMBER_WORDS = /\b(?:one|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|dozens?|decades?|hundreds?|thousands?|millions?)\b/i;
/** Capitalised words of ours that are not names: a sentence's first word. */
const OPENERS = new Set(['Before', 'The', 'Our', 'Exactly', 'Both', 'A', 'An', 'In', 'On', 'It']);

const textOf = (story) => [story.title, story.lead, story.body].map(plain).join(' \n ');
const has = (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(word)}(?![\\p{L}\\p{N}])`, 'u').test(text);

/** Dates as a reader sees them, as `{ year, month, day }`, with whatever was written. */
const DATE = new RegExp(`(reported )?\\b(${MONTHS.join('|')}) (?:(\\d{1,2}), )?(\\d{4})\\b`, 'g');

function checkDates(sentence, stories, problems) {
  return sentence.replace(DATE, (written, reported, month, day, year) => {
    const found = stories.find(({ date, kind }) => date.year === +year && MONTHS[date.month - 1] === month && (date.day ?? null) === (day ? +day : null) && (kind === 'live') === Boolean(reported));
    if (!found) problems.push(`the date "${written}" is not the date of either story`);
    return ' ';
  });
}

/** Distances the two dates support, removed once checked. */
function checkDistance(sentence, older, newer, problems) {
  return sentence
    .replace(/\b(?:about|more than) (?:a year|\d+ years)\b/g, (written) => {
      if (written !== gapLabel(older, newer)) problems.push(`"${written}" is not the distance between the two dates (${gapLabel(older, newer)})`);
      return ' ';
    })
    .replace(/(\d+) years? to the day\b/gi, (written, years) => {
      if (yearsToTheDay(older, newer) !== +years) problems.push(`"${written}" is not true of the two dates`);
      return ' ';
    })
    .replace(/\bExactly ([\d,]+) days\b/g, (written, days) => {
      if (roundDays(older, newer) !== +days.replace(/,/g, '')) problems.push(`"${written}" is not true of the two dates`);
      return ' ';
    });
}

/** "the first X story in our archive": allowed only as that phrase, and only when the count says so. */
function checkOrder(sentence, link, problems) {
  const rest = sentence.replace(/\bthe (first|last) (.{1,60}?) story in our archive\b/gi, (written, order, name) => {
    const counted = link.standing?.[order.toLowerCase()] === true && plain(name).replace(/"/g, '') === link.shown;
    if (!counted) problems.push(`"${written}" is not what the archive shows`);
    return ` ${name} `;
  });
  const claim = ORDER_WORDS.exec(rest);
  if (claim) problems.push(`"${claim[0]}" claims an order or a record that no source here states`);
  return rest;
}

/** Quoted text must be a headline of one of the two stories, or a name the link rests on. */
function checkQuotes(sentence, link, stories, problems) {
  const allowed = [...stories.map(({ title }) => quotable(title)), ...(link.name ? [quotable(link.name), quotable(link.shown ?? link.name)] : [])];
  return sentence.replace(/“([^”]*)”/g, (written, inside) => {
    if (!allowed.includes(inside)) problems.push(`the quote ${written} is not a headline of either story`);
    return ' ';
  });
}

function checkLink(link, older, newer, problems) {
  if (!link.name || link.type === 'clue-pair' || link.type === 'thread') return;
  for (const [side, story] of [['old', older], ['new', newer]]) {
    const { field, spelling } = link.evidence[side];
    if (!spelling || !has(plain(story[field]), plain(spelling))) problems.push(`"${link.name}" is not in the ${side} story's ${field}`);
  }
  if (!has(textOf(older) + textOf(newer), link.shown)) problems.push(`"${link.shown}" is in neither story as written`);
}

/** Problems with `sentence` as a statement about this pair; [] when every fact in it is in the evidence. */
export function factGate({ sentence, link, older, newer }) {
  const problems = [];
  const stories = [older, newer];
  if (stories.some(({ hold }) => hold)) problems.push('a story in the pair may not be used');
  checkLink(link, older, newer, problems);
  for (const story of stories) if (!sentence.includes(`“${quotable(story.title)}”`)) problems.push(`the headline "${story.title}" is missing`);

  let rest = checkQuotes(sentence.replace(/(?<=\bthe (?:first|last) )“([^”]*)”(?= story in our archive)/gi, '$1'), link, stories, problems);
  rest = checkDates(rest, stories, problems);
  rest = checkDistance(rest, older, newer, problems);
  rest = checkOrder(rest, link, problems);
  if (link.shown) rest = rest.split(link.shown.replace(/'/g, '’')).join(' ');
  if (link.type === 'clue-pair') rest = rest.split(quotable(link.name)).join(' ');

  const both = textOf(older) + textOf(newer);
  for (const number of rest.match(/\d[\d,.]*/g) ?? []) if (!has(both, number.replace(/[,.]$/, ''))) problems.push(`the number ${number} is in neither story`);
  const spelled = NUMBER_WORDS.exec(rest);
  if (spelled && !has(both.toLowerCase(), spelled[0].toLowerCase())) problems.push(`the number "${spelled[0]}" is in neither story`);
  for (const word of rest.match(/\p{Lu}[\p{L}\p{N}’'&.-]*/gu) ?? []) {
    const name = plain(word).replace(/(?:'s|[.'-])$/, '');
    if (!OPENERS.has(name) && !has(both, name)) problems.push(`the name "${name}" is in neither story`);
  }
  return problems;
}
