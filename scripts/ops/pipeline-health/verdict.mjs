// Roll-up, cache marker and page lines for the pipeline-health verdict. Pure.
// The cache lives in the status issue body as a hidden `<!-- status-health {...} -->`
// marker, escaped the same way as status-traffic's, so hourly renders re-read it
// and never recompute anything.
import { h1 } from './assertions.mjs';
import { YELLOW_TO_RED_DAYS } from './thresholds.mjs';

const MARKER = /<!-- status-health (\{[^\n]*?\}) --!?>/;
const LEVELS = ['green', 'yellow', 'red', 'unknown', 'info'];
const ICON = { green: '🟢', yellow: '🟡', red: '🔴', unknown: '⚪', info: 'ℹ️' };
const DAY = 86_400_000;
const esc = (s) => String(s).replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Folds raw check results and the previous cache into the cache to store. */
export function rollup(results, prevCache, now) {
  const prev = new Map((prevCache?.results ?? []).map((r) => [r.id, r]));
  const rows = results.map((r) => {
    const before = prev.get(r.id);
    const since = before?.raw === r.level && before.since ? before.since : new Date(now).toISOString();
    let { level, line } = r;
    if (r.level === 'unknown' && before?.raw === 'unknown') {
      level = 'red';
      line = `${line} (unreadable two runs in a row)`;
    } else if (r.level === 'yellow' && now - Date.parse(since) >= YELLOW_TO_RED_DAYS * DAY) {
      level = 'red';
      line = `${line} (yellow for ${YELLOW_TO_RED_DAYS}+ days)`;
    }
    return { id: r.id, stage: r.stage, level, raw: r.level, line, since };
  });
  const counted = rows.filter((r) => r.level !== 'info');
  const level = counted.some((r) => r.level === 'red') ? 'red' : counted.some((r) => r.level !== 'green') ? 'yellow' : 'green';
  const overallRedStreak = level === 'red' ? (Number.isInteger(prevCache?.overallRedStreak) ? prevCache.overallRedStreak : 0) + 1 : 0;
  return { v: 1, asOf: new Date(now).toISOString(), level, overallRedStreak, results: rows };
}

const streakOf = (c) => (Number.isInteger(c?.overallRedStreak) && c.overallRedStreak > 0 ? c.overallRedStreak : 0);

export function readHealth(body) {
  const m = MARKER.exec(String(body || ''));
  if (!m) return null;
  try {
    const c = JSON.parse(m[1]);
    if (!c || !Number.isFinite(Date.parse(c.asOf)) || !Array.isArray(c.results)) return null;
    const ok = (l) => (LEVELS.includes(l) ? l : 'unknown');
    return {
      v: 1, asOf: c.asOf, level: ['green', 'yellow', 'red'].includes(c.level) ? c.level : 'red', overallRedStreak: streakOf(c),
      results: c.results.filter((r) => r && typeof r.id === 'string').map((r) => ({
        id: r.id, stage: String(r.stage ?? ''), level: ok(r.level), raw: ok(r.raw ?? r.level), line: String(r.line ?? ''), since: String(r.since ?? ''),
      })),
    };
  } catch {
    return null;
  }
}

export const healthMarker = (c) => `<!-- status-health ${JSON.stringify(c).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')} -->`;

/** Replaces the cached marker, or inserts it under the page's first line. Pure. */
export function replaceHealth(body, cache) {
  const src = String(body || '').replace(/\r\n/g, '\n');
  const marker = healthMarker(cache);
  if (MARKER.test(src)) return src.replace(MARKER, () => marker);
  const [first, ...rest] = src.split('\n');
  return [first, marker, ...rest].join('\n');
}

/** The red rows exactly as the page lists them: the stale-verdict row first when the cache is over 26h old, then every counted red check. */
export function redRows(cache, now) {
  const stale = h1(cache, now);
  return [...(stale.level === 'red' ? [stale] : []), ...(cache?.results ?? []).filter((r) => r.level === 'red')];
}

export const redLine = (r) => `- ${ICON.red} ${esc(r.line)}`;

/** The page section as an array of lines. The stale check (H1) runs here, so a dead compute step still shows red. */
export function renderHealthLines(cache, now) {
  const stale = h1(cache, now);
  const rows = cache?.results ?? [];
  const counted = rows.filter((r) => r.level !== 'info');
  const bad = [...(stale.level === 'red' ? [{ ...stale, level: 'red' }] : []), ...counted.filter((r) => r.level !== 'green')]
    .sort((a, b) => (a.level === 'red' ? 0 : 1) - (b.level === 'red' ? 0 : 1));
  const total = counted.length + 1;
  const overall = bad.some((r) => r.level === 'red') ? 'red' : bad.length ? 'yellow' : 'green';
  const asOf = Number.isFinite(Date.parse(cache?.asOf)) ? ` (as of ${cache.asOf.slice(0, 16).replace('T', ' ')} UTC)` : '';
  const headline = {
    green: `🟢 **All clear** — all ${total} pipeline checks are green${asOf}`,
    yellow: `🟡 **Worth a look** — ${bad.length} of ${total} pipeline checks are not green${asOf}`,
    red: `🔴 **Needs attention** — ${bad.length} of ${total} pipeline checks are not green${asOf}`,
  }[overall];
  return [
    '## 🚦 Pipeline health', '', headline, '',
    ...bad.map((r) => `- ${ICON[r.level]} ${esc(r.line)}`),
    ...(bad.length ? [''] : []),
    '<details>', '<summary>All checks</summary>', '',
    ...[...rows, stale].map((r) => `- ${ICON[r.level]} **${r.id}** ${esc(r.line)}`),
    '', '</details>',
  ];
}
