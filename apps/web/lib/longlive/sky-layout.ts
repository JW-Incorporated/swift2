// The Sky's geometry (docs/specs/2026-12-23-the-sky.md): one spiral arm that is time, from the
// centre (2006) outward (today). Pure and dependency-free: no clock, no `Math.random`. Where a
// star sits is a function of the vault alone, so it stays put between builds.

/** The model space is a square from -SKY_EXTENT to +SKY_EXTENT on both axes, centre (0, 0). */
export const SKY_EXTENT = 1000;

const TURNS = 2.5;
const INNER_RADIUS = 90;
const OUTER_RADIUS = 915;
const SWEEP = TURNS * 2 * Math.PI;
/** Screen angle (y grows downward) of the arm's outer end: up and to the right. */
const END_ANGLE = -Math.PI / 5;
const SAMPLES = 2000;
/** The gap between two turns of the arm. */
const TURN_GAP = (OUTER_RADIUS - INNER_RADIUS) / TURNS;
/** How far either side of the arm's centre line a star may fall, where the arm has room. */
const HALF_WIDTH = TURN_GAP * 0.37;

/** Cumulative length of the arm at each of SAMPLES + 1 evenly spaced angles. */
const LENGTHS = (() => {
  const out = new Float64Array(SAMPLES + 1);
  const step = SWEEP / SAMPLES;
  const slope = (OUTER_RADIUS - INNER_RADIUS) / SWEEP;
  for (let i = 1; i <= SAMPLES; i++) {
    const r = INNER_RADIUS + slope * (i - 0.5) * step;
    out[i] = out[i - 1]! + Math.hypot(r, slope) * step;
  }
  return out;
})();

/** The sweep angle (0 at the centre end) at fraction `s` of the arm's length, so equal steps in `s` are equal lengths. */
function sweepAt(s: number): number {
  const target = Math.min(1, Math.max(0, s)) * LENGTHS[SAMPLES]!;
  let lo = 0;
  let hi = SAMPLES;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (LENGTHS[mid]! <= target) lo = mid;
    else hi = mid;
  }
  const span = LENGTHS[hi]! - LENGTHS[lo]!;
  return ((lo + (span > 0 ? (target - LENGTHS[lo]!) / span : 0)) / SAMPLES) * SWEEP;
}

export interface ArmPoint {
  x: number;
  y: number;
  /** Half the arm's width here: narrower near the centre, where the turns are tight. */
  halfWidth: number;
}

/**
 * The point at fraction `s` (0 = the centre end, 1 = today) of the arm, pushed `across` of the
 * way from the centre line to the arm's edge (-1 = the inner edge, 1 = the outer edge).
 */
export function armPoint(s: number, across = 0): ArmPoint {
  const sweep = sweepAt(s);
  const r = INNER_RADIUS + ((OUTER_RADIUS - INNER_RADIUS) * sweep) / SWEEP;
  const halfWidth = Math.min(HALF_WIDTH, r * 0.6);
  const angle = END_ANGLE - SWEEP + sweep;
  const reach = r + across * halfWidth;
  return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach, halfWidth };
}

/** A fixed number in [0, 1) for a name: FNV-1a, so the same story lands in the same place every build. */
export function seeded(name: string, salt = ''): number {
  let h = 0x811c9dc5;
  const text = `${salt}|${name}`;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // The low bits of FNV are weak for short strings; one more mix spreads them.
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 0x1_0000_0000;
}

/** Where across the arm a name falls, -1 to 1, bunched toward the centre line like a real arm. */
export function seededAcross(name: string): number {
  return (seeded(name, 'a') + seeded(name, 'b') + seeded(name, 'c')) * (2 / 3) - 1;
}

/** Days since 1970 for a `YYYY-MM-DD` date. */
export function dayNumber(iso: string): number {
  return Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

export interface EraExtent {
  /** How many stories the era has. */
  count: number;
  /** How long it ran, in days. */
  days: number;
}

/** How much of the arm goes to story count; the rest goes to length in time. */
const COUNT_WEIGHT = 0.7;
/** No era gets less of the arm than this, however short or thin. */
const MIN_SHARE = 0.035;

/**
 * The share of the arm each era gets, in order, summing to 1. Mostly by how many stories it
 * holds (so stars are spread evenly), partly by how long it ran (so a long quiet era still reads
 * as long).
 */
export function eraShares(eras: EraExtent[]): number[] {
  const counts = eras.reduce((n, e) => n + e.count, 0) || 1;
  const days = eras.reduce((n, e) => n + e.days, 0) || 1;
  const raw = eras.map((e) =>
    Math.max(MIN_SHARE, (COUNT_WEIGHT * e.count) / counts + ((1 - COUNT_WEIGHT) * e.days) / days),
  );
  const total = raw.reduce((n, share) => n + share, 0);
  return raw.map((share) => share / total);
}

/** How much of a star's place in its era is its date; the rest is its order among the era's stories. */
const TIME_WEIGHT = 0.45;

/** A date and how far along its era's stretch of the arm it sits (0 to 1). */
export type Anchor = readonly [day: number, along: number];

/**
 * How far along the era each of its stories sits, for `days` sorted oldest first. Part date and
 * part order: by date alone a week with twenty stories is one clump and a quiet year is empty.
 * Never decreasing, so the arm still reads as time. Returns the anchors `alongEra` reads, with
 * the era's two ends added.
 */
export function eraAnchors(days: number[], start: number, end: number): Anchor[] {
  const lo = Math.min(start, days[0] ?? start);
  const hi = Math.max(end, days[days.length - 1] ?? end, lo + 1);
  const placed = days.map((day, i): Anchor => {
    const time = (day - lo) / (hi - lo);
    const order = (i + 0.5) / days.length;
    return [day, TIME_WEIGHT * time + (1 - TIME_WEIGHT) * order];
  });
  return [[lo, 0], ...placed, [hi, 1]];
}

/** Where any date falls along an era, read off that era's own stories; clamped to the era's ends. */
export function alongEra(anchors: Anchor[], day: number): number {
  const first = anchors[0]!;
  const last = anchors[anchors.length - 1]!;
  if (day <= first[0]) return first[1];
  if (day >= last[0]) return last[1];
  let lo = 0;
  let hi = anchors.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (anchors[mid]![0] <= day) lo = mid;
    else hi = mid;
  }
  const [d0, u0] = anchors[lo]!;
  const [d1, u1] = anchors[hi]!;
  return d1 === d0 ? u1 : u0 + ((u1 - u0) * (day - d0)) / (d1 - d0);
}
