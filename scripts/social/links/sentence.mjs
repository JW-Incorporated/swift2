// One plain sentence per pair, from a template. Both stories speak through their own headlines,
// in quotes and with their dates, so the sentence never claims more than the archive does. The
// only words of ours are the link itself, the distance, and "in our archive" for an order the
// engine has counted. ./fact-gate.mjs checks the result without trusting this file.
import { dateLabel, gapLabel, gapYears, quotable } from './text.mjs';

/** From here on a gap is worth saying as an absence: "the last ... in our archive was". */
const LONG_GAP_YEARS = 4;
const label = (name) => name.replace(/'/g, '’');
const capital = (text) => text[0].toUpperCase() + text.slice(1);

function subject({ type, shown }) {
  return type === 'song' ? `“${label(shown)}”` : label(shown);
}

const told = (story) => `“${quotable(story.title)}” (${dateLabel(story)})`;

function namedSentence(link, older, newer) {
  const gap = gapLabel(older, newer);
  const it = subject(link);
  if (link.standing.last && !link.standing.first && gapYears(older, newer) >= LONG_GAP_YEARS)
    return `Before ${told(newer)}, the last ${it} story in our archive was ${told(older)}, ${gap} earlier.`;
  if (link.standing.first) return `The first ${it} story in our archive is ${told(older)}; ${gap} later comes ${told(newer)}.`;
  return `${capital(it)} links two stories ${gap} apart: ${told(older)} and ${told(newer)}.`;
}

export function sentenceFor(link, older, newer) {
  switch (link.type) {
    case 'same-day':
      return `${link.years} ${link.years === 1 ? 'year' : 'years'} to the day after ${told(older)} came ${told(newer)}.`;
    case 'round-days':
      return `Exactly ${link.days.toLocaleString('en-US')} days lie between ${told(older)} and ${told(newer)}.`;
    case 'clue-pair':
      return `“${quotable(link.name)}” is a clue in our archive: planted with ${told(older)} and paid off with ${told(newer)}.`;
    case 'thread':
      return `Our “${quotable(link.name)}” thread runs from ${told(older)} to ${told(newer)}, ${gapLabel(older, newer)} later.`;
    case 'related':
      return `Our archive links ${told(older)} with ${told(newer)}, ${gapLabel(older, newer)} later.`;
    default:
      return namedSentence(link, older, newer);
  }
}
