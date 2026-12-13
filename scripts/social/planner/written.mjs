// Lines written by hand (written/*.mjs), held to their sources. Every line stands on a quote from the
// record; a figure or a name in it must be in the record too; and a seal over what was read puts a
// script out of use when its source changes. This prints the scripts that are out of use, each with the
// seal to set once someone has read it against its source again:
//   node scripts/social/planner/written.mjs
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { counts, tokens } from '../studio/claims.mjs';
import { clean, curly } from './words.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';
import { DAY_SCRIPTS } from './written/on-this-day.mjs';

const MOST_LINES = 5;
/** Lines the code counts itself. */
const COUNTED = ['gap', 'years'];
const bare = (text) => curly(text).toLowerCase().replace(/[*“”‘’"',.;:!?()—–-]+/g, ' ').replace(/\s+/g, ' ').trim();
const within = (part, whole) => bare(part) !== '' && ` ${bare(whole)} `.includes(` ${bare(part)} `);
const plain = (text) => text.replaceAll('’', "'");
const named = (word) => /^\p{Lu}/u.test(word.replace(/^[“"]/, ''));

/** The fields a script may stand on, from a clue or a story. */
export const recordOf = (source) =>
  source.plant
    ? { title: source.title, plant: source.plant.what, payoff: source.payoff.what, dates: [source.plant.date, source.payoff.date] }
    : { title: source.title, lead: source.lead, body: source.body, dates: [source.date] };

/** Plain objects for the lines: `{ say, field, quote, view, options }`, or `{ counted, view, options }`. */
export const linesOf = (script) =>
  script.lines.map((line) => {
    const [view, options = {}] = [line.at(-1)].flat();
    return COUNTED.includes(line[0]) ? { counted: line[0], view, options } : { say: line[0], field: line[1], quote: line[2], view, options };
  });

/** A hash of the title, the dates and the fields the script's lines were written from. */
export function sealOf(script, source) {
  const record = recordOf(source);
  const read = [...new Set(linesOf(script).flatMap(({ field }) => field ?? []))].sort();
  const seen = [clean(record.title), record.dates, ...read.map((field) => [field, clean(record[field])])];
  return createHash('sha256').update(JSON.stringify(seen)).digest('hex').slice(0, 12);
}

/** The first name or figure that is nowhere in the record. */
function strangerIn(words, record) {
  const known = tokens(plain([record.title, record.plant, record.payoff, record.lead, record.body].filter(Boolean).join(' ')));
  return words.find((word) => (named(word) || tokens(word).some(counts)) && !tokens(plain(word)).every((t) => known.includes(t)));
}

/** Why the words of one line may not be said, or null. */
export function writtenFault({ say, field, quote }, record) {
  if (field === 'dates' || !Object.hasOwn(record, field ?? '')) return `"${say}" names no field`;
  if (!within(quote, record[field])) return `"${say}" stands on "${quote}", which the ${field} does not say`;
  const words = clean(say).replaceAll('*', '').split(' ');
  if (words.length < 2 || words.length > 6) return `"${say}" is ${words.length} words long`;
  const stranger = strangerIn(words, record);
  return stranger ? `"${say}" says "${stranger}", which the record does not` : null;
}

/** The closing question may hold no fact: no figure, and no name the headline does not have. */
function askFault(ask, { title }) {
  const words = clean(ask).split(' ');
  if (!ask?.endsWith('?') || words.length > 8) return `"${ask}" is no short question`;
  const odd = words.find((word) => tokens(word).some(counts) || (named(word) && !within(word, title)));
  return odd ? `the question says "${odd}"` : null;
}

/** The caption's sentence goes by the record too: no name and no figure it does not have. */
function toldFault(told, record) {
  const words = clean(told ?? '').split(' ');
  if (words.length < 5 || words.length > 22) return `the caption line is ${words.length} words long`;
  const odd = strangerIn(words, record);
  return odd ? `the caption says "${odd}", which the record does not` : null;
}

/** Findings for a whole script against its source as it is now. `[]` when it may be used. */
export function scriptFindings(script, source) {
  const record = recordOf(source);
  const lines = linesOf(script);
  return [
    ...lines.filter(({ counted }) => !counted).map((line) => writtenFault(line, record)),
    lines.length < 3 || lines.length > MOST_LINES ? `it has ${lines.length} lines` : null,
    lines[0].counted ? 'it opens on a count and not on a hook' : null,
    script.day && script.day !== [source.date.month, source.date.day].map((n) => String(n).padStart(2, '0')).join('-') ? `its day is ${script.day} and the record's is not` : null,
    askFault(script.ask, record),
    toldFault(script.told, record),
    script.seal === sealOf(script, source) ? null : 'the source is not what it was when this was written',
  ].filter(Boolean);
}

/** The script for a clue or a story; null when there is none, or it is out of use. */
export function scriptFor(source) {
  const book = source.plant ? CLUE_SCRIPTS : DAY_SCRIPTS;
  const script = Object.hasOwn(book, source.id) ? book[source.id] : null;
  return script && scriptFindings(script, source).length === 0 ? script : null;
}

/** Every script with its findings: `{ id, findings, seal }`. */
export const reviewScripts = ({ clues, vault }) =>
  [[CLUE_SCRIPTS, clues], [DAY_SCRIPTS, vault]].flatMap(([book, sources]) =>
    Object.entries(book).map(([id, script]) => {
      const source = sources.find((s) => s.id === id);
      return source ? { id, findings: scriptFindings(script, source), seal: sealOf(script, source) } : { id, findings: ['its source is gone'], seal: null };
    }),
  );

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { loadMaterial } = await import('./material.mjs');
  const out = reviewScripts(await loadMaterial()).filter(({ findings }) => findings.length);
  for (const { id, findings, seal } of out) console.log(`${id}\n  ${findings.join('\n  ')}\n  seal now: ${seal}`);
  console.log(`${out.length} scripts are out of use`);
}
