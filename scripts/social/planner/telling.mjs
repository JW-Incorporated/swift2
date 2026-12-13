// A hand-written script (written/*.mjs) as a cut: one line, one look, then the next. The hook is there
// from the first frame, every line has its own picture, and the piece ends on a question and the site.
import { beatsFor, entrance, fillCut } from './cut.mjs';
import { line } from './lines.mjs';
import { linesOf } from './written.mjs';

const beatsOf = (said, counted, perBeat) => Math.max(Math.ceil(LEAST / perBeat), beatsFor([(said.say ?? counted[said.counted][0]).replaceAll('*', '')], perBeat, 2, 1));
/** The question, then the address. */
const END = 5;
/** A line and its picture stand at least this long, in seconds. */
const LEAST = 1.45;

/** Runs the script on the bench. `counted` gives the words of the lines the code counts: `{ gap, years }`. */
export function tellScript(cut, script, view, counted, { source, turn = 0 }) {
  let poster = 1.5;
  const lines = linesOf(script);
  fillCut(cut, [
    ...lines.map((said, i) => ({
      least: beatsOf(said, counted, cut.perBeat),
      grow: true,
      go(len) {
        const style = { at: cut.at, len, most: i === 0 ? 200 : 170, ...(i === 0 ? { hard: true } : {}), ...(scrimmed(said.view) ? { scrim: 'down' } : {}) };
        if (said.counted) cut.say(...counted[said.counted], style);
        else cut.say(said.say, { written: source, line: i }, style);
        if (i === lines.length - 1) poster = cut.at + Math.min(1.6, len - 0.4);
        view(said.view, len, i === 0 ? { type: 'cut' } : entrance(i + turn), said.options);
      },
    })),
    { least: END, go(len) {
      cut.say(script.ask, { written: source, line: 'ask' }, { at: cut.at, len: len - 2, zone: 'high', most: 150 });
      cut.say(...line('site'), { at: cut.at + len - 2, len: 2, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
      view('held', len, entrance(lines.length + turn));
    } },
  ]);
  return poster;
}

/** Views of the site have writing of their own where our line goes. */
const scrimmed = (view) => ['page', 'plant', 'payoff'].includes(view);

export const scriptBeats = (script, perBeat, counted) =>
  END + linesOf(script).reduce((sum, said) => sum + beatsOf(said, counted, perBeat), 0);
