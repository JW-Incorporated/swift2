// Test-only: weeks of invented reels, planned from the mix and then judged by it.
import { decideMix } from './reel-mix.mjs';
import { STARTING_SHARES } from './reel-formats.mjs';
import { DAY, HOUR } from './reel-results.test-helper';

const IDS = Object.keys(STARTING_SHARES);
const GROW = ['site-cut', 'on-this-day', 'clue-file'];
const START = Date.UTC(2027, 0, 4); // a Monday

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The pieces of one week: as the planner divides them (at least one per live format), the weekly ones once. */
function plan(shares: Record<string, number>, dropped: string[], total: number) {
  const weekly = IDS.filter((id) => !GROW.includes(id) && !dropped.includes(id));
  const grow = GROW.filter((id) => !dropped.includes(id));
  const sum = grow.reduce((n, id) => n + shares[id], 0) || 1;
  return [...weekly, ...grow.flatMap((id) => Array(Math.max(1, Math.round((shares[id] / sum) * (total - weekly.length)))).fill(id))];
}

/**
 * `spread` = how much the watch time of equal pieces differs (0.4 = 40% of the average, skewed like real ones);
 * half of it is shared by a piece's platforms. `better` = e.g. { 'clue-file': 1.5 }.
 */
export function simulate({ seed, weeks = 26, total = 9, spread = 0.4, better = {} as Record<string, number> }) {
  const rnd = random(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const part = Math.sqrt(Math.log(1 + spread ** 2) / 2);
  const pieces: unknown[] = [];
  const mixes: ReturnType<typeof decideMix>[] = [];
  let n = 0;
  for (let w = 0; w < weeks; w += 1) {
    const last = mixes.at(-1);
    plan((last?.shares ?? STARTING_SHARES) as Record<string, number>, last?.dropped ?? [], total).forEach((format, i) => {
      const quality = 0.4 * (better[format] ?? 1) * Math.exp(part * normal());
      const numbers = () => {
        const views = 80 + Math.floor(rnd() * 400);
        const hold = quality * Math.exp(part * normal());
        return { views, avg_watch_sec: hold * 15, follows: Array(views).fill(0).filter(() => rnd() < 0.004).length };
      };
      const at = new Date(START + (w * 7 + (i % 7)) * DAY + 17 * HOUR).toISOString();
      pieces.push({ reelId: `r${(n += 1)}`, format, durationSec: 15, postedAt: at, on: { instagram: { numbers: numbers() }, tiktok: { numbers: numbers() } } });
    });
    mixes.push(decideMix({ pieces, previous: last ?? null, now: new Date(START + (w * 7 + 6) * DAY + 11 * HOUR) } as never));
  }
  return mixes;
}
export const distance = (shares: Record<string, number>) => IDS.reduce((d, id) => d + Math.abs(shares[id] - STARTING_SHARES[id]), 0) / 2;
