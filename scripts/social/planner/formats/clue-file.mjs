// Clue file: one confirmed clue, told in the words someone wrote for it (written/clues.mjs). A clue
// with no script, or one whose source changed since, is not made. 12 to 18 seconds.
import { startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { lookOf } from '../material.mjs';
import { TELLINGS, scriptBeats, tellScript } from '../telling.mjs';
import { viewsFor } from '../views.mjs';
import { daysApart } from '../words-gate.mjs';
import { scriptFor } from '../written.mjs';

export const KIND = 'clue';

export function candidates({ clues, vault }, date) {
  return clues.flatMap((clue) => {
    const script = clue.hold ? null : scriptFor(clue);
    const stories = script?.stories.map((id) => vault.find((s) => s.id === id));
    if (!script || stories.some((story) => !story || story.hold)) return [];
    return { kind: KIND, key: clue.id, timing: 'evergreen', date, clue, script, stories, score: 10, structures: ['script'], orders: TELLINGS.clue };
  });
}

/** Two clues open alike only when they show the same sort of thing. */
export const openingFor = ({ script }) => `clue-${script.thing.kind}`;

const later = ({ plant, payoff }) => {
  const days = daysApart(plant.date, payoff.date);
  return days === 1 ? line('one-day-later') : line('n-days-later', { days: String(days) });
};

export function build({ clue, script, stories, date, key }, { track, order, question = 0 }, looksAt) {
  const [year, month, day] = date.split('-').map(Number);
  const look = lookOf(clue.payoff.eraId);
  const facts = { stories, clue, script, date: { year, month, day }, eras: [look.name] };
  const cut = startCut({ id: `${key}-${year}`, title: clue.title, track, look, backdrop: look.bg, facts });
  cut.days = daysApart(clue.plant.date, clue.payoff.date);
  const view = viewsFor(cut, { look, looksAt, story: stories[0], clue, thing: script.thing });
  const beat = tellScript(cut, script, view, { gap: later(clue) }, { source: clue.id, question, order });
  return { ...cut.done({ beat }), facts };
}

export const beatsNeeded = ({ clue, script }, perBeat, _structure, order) => scriptBeats(script, perBeat, { gap: later(clue) }, order);
