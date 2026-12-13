// A hand-written script (written/*.mjs) as a cut: one line, one look, then the next. Every line has its own
// picture, and the piece ends on the site. The same script can be told in three orders:
//   told      the hook, the story, its question, the address
//   asked     the question is the hook, the story answers it, the address
//   callback  a clue: the story, then back to the clue itself for the question
//   dated     a date: "N years ago today" comes at the other end of the story
import { beatsFor, entrance, fillCut } from './cut.mjs';
import { line, wayOf } from './lines.mjs';
import { linesOf } from './written.mjs';

export const TELLINGS = { clue: ['told', 'asked', 'callback'], 'on-this-day': ['told', 'asked', 'dated'] };
/** The question or the last word, then the address. */
const END = 5;
/** A line and its picture stand at least this long, in seconds. */
const LEAST = 1.45;

const beatsOf = (words, perBeat) => Math.max(Math.ceil(LEAST / perBeat), beatsFor([words.replaceAll('*', '')], perBeat, 2, 1));

/** The lines in the order they are told. Where the count of years came last it goes second, else last: a line that only counts is no hook. */
function ordered(script, order) {
  const lines = linesOf(script).map((said, i) => ({ ...said, index: i }));
  if (order !== 'dated') return lines;
  const count = lines.find(({ counted }) => counted === 'years');
  const rest = lines.filter((said) => said !== count);
  return !count ? rest : lines.at(-1) === count ? [rest[0], count, ...rest.slice(1)] : [...rest, count];
}

/** Runs the script on the bench. `counted` gives the words of the lines the code counts: `{ gap, years }`. */
export function tellScript(cut, script, view, counted, { source, question = 0, order = 'told' }) {
  let poster = 1.5;
  const lines = ordered(script, order);
  const asked = order === 'asked';
  const before = asked ? 1 : 0;
  const ask = (style) => cut.say(script.ask, { written: source, line: 'ask' }, style);
  const drawn = Boolean(script.thing);
  fillCut(cut, [
    ...(asked ? [{ least: beatsOf(script.ask, cut.perBeat), go(len) {
      ask({ at: 0, len, most: 180, hard: true });
      if (drawn) view('thing', len, { type: 'cut' });
      else view('close', len, { type: 'cut' }, { from: 1.15, to: 1.7 });
    } }] : []),
    ...lines.map((said, i) => ({
      least: beatsOf(said.say ?? counted[said.counted][0], cut.perBeat),
      grow: true,
      go(len) {
        const first = i + before === 0;
        const style = { at: cut.at, len, most: first ? 200 : 170, ...(first ? { hard: true } : {}), ...(scrimmed(said.view) ? { scrim: 'down' } : {}) };
        if (said.counted) cut.say(...counted[said.counted], style);
        else cut.say(said.say, { written: source, line: said.index }, style);
        if (i === lines.length - 1) poster = cut.at + Math.min(1.6, len - 0.4);
        // After the question the clue is already there and goes on with its move.
        const options = asked && i === 0 && said.view === 'thing' ? { ...said.options, start: cut.seconds(cut.at) } : said.options;
        view(said.view, len, first ? { type: 'cut' } : entrance(i + before + question), options);
      },
    })),
    { least: END, go(len) {
      const turn = lines.length + before + question;
      const until = len - 2;
      if (order === 'callback') {
        ask({ at: cut.at, len: until, most: 170 });
        view('near', until, entrance(turn));
        cut.address({ at: cut.at, len: 2 });
        return void view('held', 2, entrance(turn + 1));
      }
      if (asked) cut.say(...line(wayOf('inside', question)), { at: cut.at, len: until, zone: 'high', most: 150 });
      else ask({ at: cut.at, len: until, zone: 'high', most: 150 });
      cut.address({ at: cut.at + until, len: 2 });
      view('held', len, entrance(turn));
    } },
  ]);
  return poster;
}

/** Views of the site have writing of their own where our line goes. */
const scrimmed = (view) => ['page', 'plant', 'payoff'].includes(view);

export const scriptBeats = (script, perBeat, counted, order = 'told') =>
  END + (order === 'asked' ? beatsOf(script.ask, perBeat) : 0) + linesOf(script).reduce((sum, said) => sum + beatsOf(said.say ?? counted[said.counted][0], perBeat), 0);
