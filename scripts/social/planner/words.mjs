// Putting a story's own words on screen: where a headline may be cut, how big each piece can be,
// and which word carries the colour. Nothing here writes; it only divides and measures.
import { readFileSync } from 'node:fs';
import { SAFE } from '../studio/camera.mjs';
import { MONTHS } from '../links/text.mjs';

const WIDTHS = JSON.parse(readFileSync(new URL('./type-widths.json', import.meta.url), 'utf8'));
const NBSP = '\u00a0';
/** "No. 1" and "13 years" are read as one word. */
const tied = (text) => text.replace(/\b(No\.|Dr\.|Mr\.|St\.) (?=\S)/g, `$1${NBSP}`);
/** For lines that are drawn: no line starts with a lone dash, and "No. *1*" holds together where a word is marked. */
const held = (text) => tied(text).replace(/ (?=[—–-] )/g, NBSP).replace(/\b(No\*?\.\*?) (?=\*?\d)/g, `$1${NBSP}`);
const TRACKING = { serif: -0.025, italic: -0.025, plain: -0.045 };
/** Text swells a little while it stands (timeline.mjs `drift`), so a line is never set to the very edge. */
const LINE = (SAFE.right - SAFE.left) * 0.93;
export const MAX_WORDS = 7;

export const clean = (text) => String(text ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
/** Straight quotes become the curly ones a viewer expects. */
export const curly = (text) => clean(text).replace(/(^|[\s([—–-])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([—–“-])'(?=\S)/g, '$1‘').replace(/'/g, '’');

export const widthOf = (line, face, size) =>
  [...line.replaceAll('*', '')].reduce((sum, c) => sum + (WIDTHS[face][c === NBSP ? ' ' : c] ?? 700) / 1000 + TRACKING[face], 0) * size;

/** Words a line may not end on: they belong to what follows. */
const LEANS = new Set('a an the of to in on at for from with by as and or but nor her his their its your our my is are was were be been being has have had that which who whose than into onto over under after before about between no not vs. first second third next last'.split(' '));
/** Words that open a thought well. */
const OPENS = new Set('and but with for from after before at in on to as while when where who which by into through over during since until'.split(' '));

/** Splits text into pieces of at most `most` words where a speaker would breathe. Every word is kept, in order. */
export function phrases(text, most = MAX_WORDS) {
  const words = tied(curly(text)).split(' ');
  let depth = 0;
  const inside = words.map((word) => { depth += (word.match(/“/g) ?? []).length; depth -= (word.match(/”/g) ?? []).length; return depth > 0; });
  const cost = (from, to) => {
    if (to - from > most) return Infinity;
    const [end, next] = [words[to - 1], words[to]];
    let sum = 4 + (to - from - 4.2) ** 2 * 0.8;
    if (next === undefined) return sum + (to - from < 2 && from > 0 ? 14 : 0);
    if (/[,:;.!?—–]”?$/.test(end) || /^[—–]/.test(next)) sum -= 7;
    else if (LEANS.has(end.toLowerCase())) sum += 16;
    else if (OPENS.has(next.toLowerCase())) sum -= 3;
    if (inside[to - 1]) sum += 14;
    if (/^\p{Lu}/u.test(end) && /^\p{Lu}/u.test(next) && !/[,:;.!?]$/.test(end)) sum += 12;
    if (/\d$/.test(end) && !/[,:;]$/.test(end)) sum += 6;
    return sum;
  };
  const best = [{ sum: 0, from: 0 }];
  for (let to = 1; to <= words.length; to++) {
    best[to] = { sum: Infinity, from: 0 };
    for (let from = Math.max(0, to - most); from < to; from++) {
      const sum = best[from].sum + cost(from, to);
      if (sum < best[to].sum) best[to] = { sum, from };
    }
  }
  const pieces = [];
  for (let to = words.length; to > 0; to = best[to].from) pieces.unshift(words.slice(best[to].from, to).join(' ').replaceAll(NBSP, ' '));
  return pieces;
}

/** A standing dash or a comma at the end of a piece is a pause the cut already makes. */
export const shown = (piece) => piece.replace(/^[—–]\s*/, '').replace(/\s*[,;:—–]$/, '').replace(/(?<!\b[A-Z]|St|No|Mr|Dr|vs)\.$/, '');

/** "*two words*" as "*two* *words*", so a line may break between them. */
const markEach = (piece) => piece.replace(/\*([^*]+)\*/g, (_all, run) => run.split(' ').map((w) => `*${w.replace(/[,]$/, '')}*${/,$/.test(w) ? ',' : ''}`).join(' '));

const PLAIN = /^(?:taylor(?:[’']s)?|swift|with|from|their|about|through|that|this|into)\W*$/i;
/** Marks the telling words: a quoted name, else a figure, else the longest word. At most half the piece. */
export function loud(piece) {
  // Someone already marked the word.
  if (piece.includes('*')) return markEach(piece);
  const words = piece.split(' ');
  const pick = (test) => words.map(test);
  let open = false;
  const quoted = pick((w) => { if (/[“]/.test(w)) open = true; const on = open; if (/”/.test(w)) open = false; return on; });
  const figures = pick((w) => /\d/.test(w) || /^(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|only|never|record|ever)\W*$/i.test(w));
  // In a line of ours the name is what matters: "step into *Lover*".
  const names = pick((w, i) => i > 0 && /^\p{Lu}/u.test(w) && !PLAIN.test(w));
  if (/^\p{Ll}/u.test(piece) && names.filter(Boolean).length === 1) return words.map((w, i) => (names[i] ? `*${w.replace(/[.,!?]$/, '')}*${/[.,!?]$/.exec(w)?.[0] ?? ''}` : w)).join(' ');
  // Her name is in every other line, so it is never the word that stands out.
  const weight = words.map((w) => (PLAIN.test(w) ? 0 : w.length));
  const longest = pick((_w, i) => weight.indexOf(Math.max(...weight)) === i);
  if (/^“[^”]+”$/.test(piece)) return words.map((w) => `*${w}*`).join(' ');
  const marks = [quoted, figures, longest].find((m) => m.some(Boolean) && m.filter(Boolean).length <= Math.ceil(words.length / 2)) ?? longest;
  return words.map((w, i) => (marks[i] ? `*${w.replace(/[.,!?]$/, '')}*${/[.,!?]$/.exec(w)?.[0] ?? ''}` : w)).join(' ');
}

/** The largest setting of a piece inside `width` and `height`: `{ lines, size }`, at most three lines, or with `stacked` one word on each. */
export function setType(piece, { face = 'serif', height = 420, most = 190, least = 84, stacked = false } = {}) {
  const words = held(piece).split(' ');
  let best = null;
  const consider = (lines) => {
    const widest = Math.max(...lines.map((line) => widthOf(line, face, 1)));
    const size = Math.floor(Math.min(most, LINE / widest, height / lines.length));
    const ragged = Math.min(...lines.map((line) => widthOf(line, face, 1))) / widest;
    const leaning = lines.slice(0, -1).filter((line) => LEANS.has(line.split(' ').at(-1).toLowerCase().replaceAll('*', ''))).length;
    const score = size * (0.88 + 0.12 * ragged) * (1 - 0.07 * leaning);
    if (!best || score > best.score) best = { lines, size, score };
  };
  const join = (a, b) => words.slice(a, b).join(' ');
  consider(stacked ? words : [join(0)]);
  for (let i = 1; i < words.length && !stacked; i++) {
    consider([join(0, i), join(i)]);
    for (let j = i + 1; j < words.length; j++) consider([join(0, i), join(i, j), join(j)]);
  }
  if (best.size < least) throw new Error(`"${piece}" does not fit: ${best.size}px, ${least}px at least`);
  return { lines: best.lines.map((line) => line.replaceAll(NBSP, ' ')), size: best.size };
}

/** A whole headline as the lines of a card, as large as the card's `width` and `height` let it be: `{ lines, size }`. */
export function wrap(text, { width, height, most }) {
  for (let size = most; ; size -= 1) {
    const lines = [];
    for (const word of held(curly(text)).split(' ')) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && widthOf(longer, 'serif', size) <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    if (lines.length * size * 1.14 <= height && lines.every((one) => widthOf(one, 'serif', size) <= width)) return { lines: lines.map((line) => line.replaceAll(NBSP, ' ')), size };
  }
}

/** Seconds a viewer needs for a piece, with a little air. */
export const readingTime = (piece) => 0.35 + piece.split(' ').length * 0.21;

export const dayLabel = ({ month, day }) => `${MONTHS[month - 1]} ${day}`;
