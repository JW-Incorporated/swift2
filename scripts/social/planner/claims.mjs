// The studio refuses any number, date or distance in the words that no record stands behind
// (studio/claims.mjs). This names the record for each one, from where the words came.
import { counts, tokens } from '../studio/claims.mjs';
import { linesOf } from './written.mjs';

/** A settled story with the album's name in its headline: what stands behind the era name "1989". */
const ALBUM_1989 = 'vault-1989-1989-wins-album-of-the-year-making-her-the-first-woman-to-wi';
const FIELDS = { title: 'title', hook: 'title', lead: 'summary', body: 'body' };
const dayOf = ({ year, month, day }) => [year, month, day].map((n) => String(n).padStart(2, '0')).join('-');

/** Runs of neighbouring words that count something, as they stand in the line. */
function countedRuns(text) {
  const runs = [];
  let open = false;
  for (const word of text.split(/\s+/)) {
    const counted = tokens(word).some(counts);
    if (counted && open) runs[runs.length - 1] += ` ${word}`;
    else if (counted) runs.push(word);
    open = counted;
  }
  return runs;
}

function frameClaims({ frame, slots }, facts) {
  const [story] = facts.stories;
  const on = facts.date && dayOf(facts.date);
  const clue = facts.clue?.id;
  switch (frame) {
    case 'week-date': return [{ says: `week to ${slots.until}`, weekTo: on }];
    case 'years-ago': return [{ says: `${slots.years} years ago today`, story: story.id, on }];
    case 'n-days-later': return [{ says: `${slots.days} days`, clue, at: 'gap' }];
    case 'one-day-later': return [{ says: 'one day', clue, at: 'gap' }];
    default:
  }
  return Object.values(slots ?? {}).includes('1989') ? [{ says: '1989', story: ALBUM_1989, field: 'title' }] : [];
}

export function claimsFor(text, from, facts) {
  if (from.frame) return frameClaims(from, facts);
  if (from.written) {
    const field = linesOf(facts.script)[from.line]?.field;
    return countedRuns(text).map((says) => (from.written === facts.clue?.id ? { says, clue: from.written, at: 'words' } : { says, story: from.written, field: FIELDS[field] }));
  }
  return countedRuns(text).map((says) => ({ says, story: from.story, field: FIELDS[from.field] }));
}
