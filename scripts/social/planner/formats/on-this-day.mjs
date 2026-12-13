// On this day: one story from the archive on its own date, told in the words someone wrote for it
// (written/on-this-day.mjs). A story with no script, or one whose record changed since, is left out.
import { startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { lookOf, oncePerEvent } from '../material.mjs';
import { reelIdOf } from '../memory.mjs';
import { TELLINGS, scriptBeats, tellScript } from '../telling.mjs';
import { viewsFor } from '../views.mjs';
import { scriptFor } from '../written.mjs';

export const KIND = 'on-this-day';
/** Below this a story is an errand or a footnote, and the day goes without. */
export const BAR = 20;

/** Stories whose calendar day is `date` and that are at least two years old, best first. */
export function candidates({ vault }, date) {
  const [year, month, day] = date.split('-').map(Number);
  const same = vault.filter((s) => !s.hold && !s.pageHold && s.date?.day === day && s.date.month === month && year - s.date.year >= 2 && s.interest >= BAR);
  return oncePerEvent(same).flatMap((story) => {
    const script = scriptFor(story);
    if (!script) return [];
    const score = story.interest + ((year - story.date.year) % 5 === 0 ? 15 : 0);
    return { kind: KIND, key: `${KIND}-${story.slug}`, timing: 'dated', date, stories: [story], script, score, structures: ['script'], orders: TELLINGS[KIND] };
  });
}

/** Every date opens on a photo of its own. */
export const openingFor = ({ stories: [{ slug }] }) => `photo-${slug}`;

const yearsAgo = (story, date) => line('years-ago', { years: String(Number(date.slice(0, 4)) - story.date.year) });

export function build({ stories: [story], script, date, key }, { track, order, question = 0 }, looksAt) {
  const look = lookOf(story.eraId);
  const facts = { stories: [story], script, date: { year: Number(date.slice(0, 4)), month: story.date.month, day: story.date.day }, eras: [look.name] };
  const cut = startCut({ id: reelIdOf(`${key}-${date.slice(0, 4)}`), title: story.title, track, look, backdrop: look.bg, facts });
  const view = viewsFor(cut, { look, looksAt, story });
  const beat = tellScript(cut, script, view, { years: yearsAgo(story, date) }, { source: story.id, question, order });
  return { ...cut.done({ beat }), facts };
}

export const beatsNeeded = ({ stories: [story], script, date }, perBeat, _structure, order) => scriptBeats(script, perBeat, { years: yearsAgo(story, date) }, order);
