// The studio refuses any number, date or distance in the words that no record stands behind
// (studio/claims.mjs). This names the record for each one, from where the words came.
import { counts, tokens } from '../studio/claims.mjs';

/** A settled story with the album's name in its headline: what stands behind the era name "1989". */
const ALBUM_1989 = 'vault-1989-1989-wins-album-of-the-year-making-her-the-first-woman-to-wi';
const FIELDS = { title: 'title', lead: 'summary' };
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
    case 'years-ago': return [{ says: `${slots.years} years ago today`, story: story.id, on }];
    case 'on-this-day': return [{ says: `day in ${slots.year}`, story: story.id, on }];
    case 'back-to': return [{ says: slots.year, story: story.id, field: 'date' }];
    case 'the-date': return [{ says: `${slots.day}, ${slots.year}`, story: story.id, field: 'date' }];
    case 'this-week': case 'her-week': return [{ says: 'week', weekTo: on }];
    case 'planted': return [{ says: slots.plantLabel, clue, at: 'plant' }];
    case 'n-days-later': return [{ says: `${slots.days} days`, clue, at: 'gap' }];
    case 'one-day-later': return [{ says: 'one day', clue, at: 'gap' }];
    default:
  }
  if (slots?.thing) return countedRuns(slots.thing).map((says) => ({ says, clue, at: 'words' }));
  return Object.values(slots ?? {}).includes('1989') ? [{ says: '1989', story: ALBUM_1989, field: 'title' }] : [];
}

export function claimsFor(text, from, facts) {
  if (from.frame) return frameClaims(from, facts);
  if (from.story === facts.clue?.id) return countedRuns(text).map((says) => ({ says, clue: from.story, at: 'words' }));
  return countedRuns(text).map((says) => ({ says, story: from.story, field: FIELDS[from.field] }));
}
