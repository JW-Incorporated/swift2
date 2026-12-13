// N4–N6: checks over the news worker's rolling cycle-stats file (news-digest branch,
// docs/content-ops/news-cycle-stats.json). Same contract as assertions.mjs: pure,
// (input, now) => { id, stage, level, line }; `input` is null when the collector failed.
// Lines carry counts and sanitised reason codes only (the repo is public).
import * as T from './thresholds.mjs';

const HOUR = 3_600_000;
const res = (id, stage, level, line) => ({ id, stage, level, line });
const unknown = (id, what) => res(id, 'News', 'unknown', `News: ${what} could not be read this run`);
const ageText = (h) => (h >= 48 ? `${(h / 24).toFixed(1)}d` : `${h.toFixed(h < 10 ? 1 : 0)}h`);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const plural = (n, one, many) => (n === 1 ? one : many);

/** Readable cycles, oldest first; a cycle with an unparsable `at` is dropped. Null when the input is missing. */
export function readCycles(input) {
  if (!input || !Array.isArray(input.cycles)) return null;
  return input.cycles
    .filter((c) => c && typeof c === 'object' && Number.isFinite(Date.parse(c.at)))
    .map((c) => ({ t: Date.parse(c.at), ok: c.ok, stats: c.stats && typeof c.stats === 'object' ? c.stats : {} }))
    .sort((a, b) => a.t - b.t);
}

const JUDGED_KEYS = ['skipped', 'v2Held', 'dedupeMerged', 'dedupeDiscarded'];

/**
 * Stories the worker reached a decision on in the last `hours` without publishing them as new: not relevant,
 * held, or already covered. Deferred and errored stories are in none of these counts, and `newStories` would
 * count stories nobody judged. Null when the numbers cannot be read.
 */
export function judgedStories(input, now, hours) {
  const cycles = readCycles(input);
  if (!cycles?.some((c) => JUDGED_KEYS.every((k) => Number.isFinite(c.stats[k])))) return null;
  const recent = cycles.filter((c) => c.t >= now - hours * HOUR && c.t <= now);
  return JUDGED_KEYS.reduce((sum, key) => sum + sumOf(recent, key), 0);
}

/**
 * Stories found after `sinceMs` that passed the importance check, plus the ones it could not rate (`unrated`).
 * A published story moves the newest item past itself, so what is left did not reach the site. A story the
 * judge or writer deferred counts again on each retry.
 */
export function blockedStories(input, now, sinceMs) {
  const since = (readCycles(input) ?? []).filter((c) => c.t >= sinceMs && c.t <= now);
  const unrated = sumOf(since, 'significanceDeferred');
  const passed = since.reduce((sum, c) => sum + num(c.stats.tierCounts?.[1]) + num(c.stats.tierCounts?.[2]), 0);
  return { total: passed + unrated, unrated };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function n4(input, now) {
  const cycles = readCycles(input);
  if (!cycles?.length) return unknown('N4', 'Worker cycles');
  const recent = cycles.slice(-T.N4_RECENT);
  const hours = (now - recent[recent.length - 1].t) / HOUR;
  const failed = recent.filter((c) => c.ok === false).length;
  const errored = recent.filter((c) => num(c.stats.realErrors) > 0).length;
  const level = hours > T.N4_STALE_RED_H || failed >= T.N4_FAILED_RED ? 'red'
    : hours > T.N4_STALE_YELLOW_H || failed > 0 || errored >= T.N4_REAL_ERRORS_YELLOW ? 'yellow' : 'green';
  const errs = errored >= T.N4_REAL_ERRORS_YELLOW ? `; ${errored} had real errors` : '';
  const late = hours > T.N4_STALE_RED_H ? ' (not even the 4-hourly cron backup is running)'
    : hours > T.N4_STALE_YELLOW_H ? ' (hourly dispatch is late)' : '';
  return res('N4', 'News', level, `News worker: newest cycle is ${ageText(hours)} old${late}; ${recent.length - failed} of the last ${recent.length} ${plural(recent.length, 'cycle', 'cycles')} ran ok${errs}`);
}

const isMap = (map) => Boolean(map) && typeof map === 'object' && !Array.isArray(map);
const cleanKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 60);

/** The cycles that carry map `field`, oldest first; none when the newest cycle does not. */
function tracked(cycles, field) {
  const having = cycles.filter((c) => isMap(c.stats[field]));
  return having[having.length - 1] === cycles[cycles.length - 1] ? having : [];
}

/** Feeds silent in all of the newest cycles, split into new (colours the light) and standing (only named). */
function silentFeeds(cycles) {
  const all = tracked(cycles, 'silentSources');
  const recent = all.slice(-T.N5_SILENT_CYCLES);
  const fresh = [];
  const standing = [];
  if (recent.length < T.N5_SILENT_CYCLES) return { fresh, standing };
  const newest = recent[recent.length - 1];
  for (const [key, days] of Object.entries(newest.stats.silentSources)) {
    const name = cleanKey(key);
    if (!name || !recent.every((c) => key in c.stats.silentSources)) continue;
    const silent = all.filter((c) => key in c.stats.silentSources);
    // Long out of season when first measured: nothing just broke, so it is named and never colours the light.
    const old = num(days) >= T.N5_SILENT_LONG_DAYS || newest.t - silent[0].t >= T.N5_SILENT_NEW_DAYS * 24 * HOUR && silent.length >= T.N5_SILENT_OLD_SHARE * all.length;
    (old ? standing : fresh).push(num(days) > 0 ? `${name} ${num(days)}d` : `${name} (lists no items)`);
  }
  return { fresh: fresh.sort(), standing: standing.sort() };
}

/** Groups with no working source for a day, in each of the newest cycles: "youtube 30h". */
function downGroups(cycles) {
  const recent = tracked(cycles, 'sourceGroupHours').slice(-T.N5_GROUP_RED_CYCLES);
  if (recent.length < T.N5_GROUP_RED_CYCLES) return [];
  const down = (c, k) => num(c.stats.sourceGroupHours[k]) < 0 || num(c.stats.sourceGroupHours[k]) >= T.N5_GROUP_RED_H;
  return Object.entries(recent[recent.length - 1].stats.sourceGroupHours)
    .filter(([k]) => cleanKey(k) && recent.every((c) => down(c, k)))
    .map(([k, h]) => (num(h) < 0 ? `${cleanKey(k)} (no success on record)` : `${cleanKey(k)} ${num(h)}h`))
    .sort();
}

/**
 * Groups that delivered nothing in each of the newest cycles, with a source that answered silently at
 * some point in that unbroken run. A failed fetch inside the run does not end it; news from any source does.
 */
function quietGroups(cycles) {
  const all = tracked(cycles, 'groupsWithoutNews');
  if (!all.length) return [];
  return Object.keys(all[all.length - 1].stats.groupsWithoutNews).filter((key) => {
    let start = all.length;
    while (start > 0 && key in all[start - 1].stats.groupsWithoutNews) start -= 1;
    const run = all.slice(start);
    return cleanKey(key) && run.length >= T.N5_SILENT_CYCLES && run.some((c) => num(c.stats.groupsWithoutNews[key]) > 0);
  }).map(cleanKey).sort();
}

/** "name 5d, other 12d": the sources the newest cycle reported as down over 48h (-1 = never seen working). */
function deadSourceText(map) {
  if (!map || typeof map !== 'object') return '';
  return Object.entries(map)
    .map(([k, v]) => [k.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 60), num(v)])
    .filter(([k]) => k)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, d]) => (d < 0 ? `${k} (no success on record)` : `${k} ${d}d`))
    .join(', ');
}

export function n5(input) {
  const cycles = readCycles(input);
  if (!cycles?.length) return unknown('N5', 'Sources');
  const newest = cycles[cycles.length - 1].stats.sourcesPolled;
  if (typeof newest !== 'number' || !Number.isFinite(newest)) return unknown('N5', 'Sources');
  const dead = deadSourceText(cycles[cycles.length - 1].stats.deadSources);
  const { fresh, standing } = silentFeeds(cycles);
  const groups = downGroups(cycles);
  const quiet = quietGroups(cycles);
  const down = (dead ? `; no success in over 48h: ${dead}` : '')
    + (quiet.length ? `; no source in a whole group has anything new: ${quiet.join(', ')}` : '')
    + (fresh.length ? `; answers but publishes nothing new: ${fresh.join(', ')}` : '')
    + (standing.length ? `; long silent: ${standing.join(', ')}` : '');
  const lastTwo = cycles.slice(-T.N5_ZERO_RED_CYCLES);
  if (lastTwo.length === T.N5_ZERO_RED_CYCLES && lastTwo.every((c) => c.stats.sourcesPolled === 0)) {
    return res('N5', 'News', 'red', `News sources: 0 polled in each of the newest ${T.N5_ZERO_RED_CYCLES} cycles`);
  }
  if (groups.length) {
    return res('N5', 'News', 'red', `News sources: every source in a group has failed for over ${T.N5_GROUP_RED_H}h: ${groups.join(', ')}; ${newest} polled in the newest cycle${down}`);
  }
  if (cycles.length < T.N5_MIN_CYCLES) {
    return res('N5', 'News', dead || quiet.length || fresh.length ? 'yellow' : 'green', `News sources: ${newest} polled in the newest cycle; baseline still filling (${cycles.length} of ${T.N5_MIN_CYCLES} cycles)${down}`);
  }
  const earlier = cycles.slice(0, -1).map((c) => c.stats.sourcesPolled).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const base = earlier.length ? median(earlier) : newest;
  const warned = cycles.slice(-T.N5_RECENT).filter((c) => num(c.stats.sourceWarnings) > 0).length;
  const drop = base >= T.N5_MIN_MEDIAN && newest < T.N5_DROP_SHARE * base;
  const level = dead || quiet.length || fresh.length || drop || warned >= T.N5_WARNINGS_YELLOW ? 'yellow' : 'green';
  const warns = warned >= T.N5_WARNINGS_YELLOW ? `; ${warned} of the last ${T.N5_RECENT} cycles had source warnings` : '';
  return res('N5', 'News', level, `News sources: ${newest} polled in the newest cycle (median ${base} over ${earlier.length} earlier cycles)${warns}${down}`);
}

const sumOf = (cycles, key) => cycles.reduce((s, c) => s + num(c.stats[key]), 0);
/** News items published. `extracted` also counts fan-signal records; it is the fallback for cycles from before `itemsPublished`. */
const publishedIn = (cycles) => cycles.reduce((s, c) => s + num(c.stats.itemsPublished ?? c.stats.extracted), 0);

/** Merges the per-cycle hold-reason maps; keys are cut to [a-z0-9_:] and the top N kept. */
export function topReasons(cycles, cap = T.N6_TOP_REASONS) {
  const merged = new Map();
  for (const c of cycles) {
    const map = c.stats.heldPassReasons;
    if (!map || typeof map !== 'object') continue;
    for (const [k, v] of Object.entries(map)) {
      const key = String(k).toLowerCase().replace(/[^a-z0-9_:]/g, '').slice(0, 60);
      if (key && num(v) > 0) merged.set(key, (merged.get(key) ?? 0) + num(v));
    }
  }
  return [...merged].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, cap);
}

export function n6(input, now) {
  const cycles = readCycles(input);
  if (!cycles?.length) return unknown('N6', 'News flow');
  const day = cycles.filter((c) => c.t >= now - T.N6_WINDOW_H * HOUR);
  const reasons = topReasons(day);
  const top = reasons.length ? ` (top reasons: ${reasons.map(([k, n]) => `${k} ×${n}`).join(', ')})` : '';
  const flow = `News flow: ${T.N6_WINDOW_H}h: ${sumOf(day, 'newStories')} new stories, ${publishedIn(day)} published as new items, ${sumOf(day, 'dedupeMerged')} merged (${sumOf(day, 'mergeReleased')} held items released), ${sumOf(day, 'v2Held')} held story-cycles${top}`;
  const warn = [];
  const two = cycles.filter((c) => c.t >= now - T.N6_QUIET_WINDOW_H * HOUR);
  const twoNew = sumOf(two, 'newStories');
  if (twoNew >= T.N6_QUIET_MIN_STORIES && publishedIn(two) + sumOf(two, 'mergeReleased') + sumOf(two, 'dedupeMerged') === 0) {
    warn.push(`${T.N6_QUIET_WINDOW_H}h: ${twoNew} new stories but none published, merged or released`);
  }
  const last = cycles.slice(-T.N6_BUDGET_CYCLES);
  for (const [key, label] of [['writerBudgetExhausted', 'writer'], ['significanceBudgetExhausted', 'significance']]) {
    const hit = last.filter((c) => c.stats[key] === true).length;
    if (hit >= T.N6_BUDGET_YELLOW) warn.push(`${label} budget exhausted in ${hit} of the last ${last.length} cycles`);
  }
  return res('N6', 'News', warn.length ? 'yellow' : 'info', `${flow}${warn.length ? `; ${warn.join('; ')}` : ''}`);
}
