// How sure are we that one reel format does better or worse than the others?
// Used once a week by lib/reel-mix.mjs. Pure, and the same answer for the same input.
import { MIX_FORMATS } from './reel-formats.mjs';
import { holdScores, median } from './reel-results.mjs';

/** Pieces with enough viewers before a format is judged at all. */
export const MIN_PIECES = 5;
/** The rest, taken together, needs twice that. */
const MIN_REST = 2 * MIN_PIECES;
/**
 * How far a format must stand apart from all the others. Chosen by simulation
 * (reel-mix-simulation.test.ts), not from a table: every week asks ten questions
 * (five formats, better or worse), and the same pieces are looked at for several weeks.
 */
export const PROOF = 2.8;
/** Follows count for 30% of a piece's score, but only once there are this many in all. */
const MIN_FOLLOWS = 30;
const FOLLOW_WEIGHT = 0.3;

/** `{ got, views }` over the platforms that report follows. */
function followsOf(piece) {
  let got = 0;
  let views = 0;
  for (const { numbers: n } of Object.values(piece.on)) {
    if (typeof n?.follows !== 'number' || !(n.views > 0)) continue;
    got += n.follows;
    views += n.views;
  }
  return { got, views };
}

/** `Map(reelId -> score)`, 1 = our usual piece. A piece that too few people saw is not in it. */
export function pieceScores(pieces) {
  const holds = holdScores(pieces);
  const won = new Map(pieces.filter((p) => holds.has(p.reelId)).map((p) => [p.reelId, followsOf(p)]));
  const got = [...won.values()].reduce((n, f) => n + f.got, 0);
  const views = [...won.values()].reduce((n, f) => n + f.views, 0);
  if (got < MIN_FOLLOWS) return holds;
  return new Map([...holds].map(([id, hold]) => {
    const f = won.get(id);
    return [id, f.views ? hold * (1 - FOLLOW_WEIGHT) + (f.got / f.views / (got / views)) * FOLLOW_WEIGHT : hold];
  }));
}

/**
 * Rank test (Mann-Whitney) of one group against another, as a z value: above 0 = `mine`
 * ranks higher. It looks at the order only, so one viral piece weighs no more than any good piece.
 */
export function rankTest(mine, rest) {
  const all = [...mine.map((v) => ({ v, mine: true })), ...rest.map((v) => ({ v, mine: false }))].sort((a, b) => a.v - b.v);
  const n = all.length;
  let rankSum = 0;
  let ties = 0;
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && all[j].v === all[i].v) j += 1;
    const size = j - i;
    ties += size ** 3 - size;
    for (let k = i; k < j; k += 1) if (all[k].mine) rankSum += (i + 1 + j) / 2;
    i = j;
  }
  const [a, b] = [mine.length, rest.length];
  const off = rankSum - (a * (a + 1)) / 2 - (a * b) / 2;
  const spread = Math.sqrt(((a * b) / 12) * (n + 1 - ties / (n * (n - 1))));
  return spread > 0 ? (Math.sign(off) * Math.max(0, Math.abs(off) - 0.5)) / spread : 0;
}

/** `{ [format]: { pieces, score, z } }`. `score` (the median) and `z` are null while there is too little to judge. */
export function judgeFormats(pieces) {
  const scores = pieceScores(pieces);
  const known = pieces.filter((p) => Object.hasOwn(MIX_FORMATS, p.format ?? '') && scores.has(p.reelId));
  return Object.fromEntries(Object.keys(MIX_FORMATS).map((id) => {
    const mine = known.filter((p) => p.format === id).map((p) => scores.get(p.reelId));
    const rest = known.filter((p) => p.format !== id).map((p) => scores.get(p.reelId));
    const enough = mine.length >= MIN_PIECES && rest.length >= MIN_REST;
    return [id, { pieces: mine.length, score: enough ? median(mine) : null, z: enough ? rankTest(mine, rest) : null }];
  }));
}
