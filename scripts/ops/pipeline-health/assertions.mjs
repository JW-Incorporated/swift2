// One pure function per check: (input, now) => { id, stage, level, line }.
// level: green | yellow | red | unknown | info. No I/O, no clock; `input` is
// null/undefined when its collector failed, which every check reports as unknown.
// Lines carry counts, ages, ids, PR/issue numbers and platform names only.
import { evaluateVisibleItems } from '../../watchdog/feed-quality-check.mjs';
import { isLiveVideo, mediaMixRow } from '../../lib/media-mix.mjs';
import { countPostedToday } from '../../social/lib/queue.mjs';
import { blockedStories, judgedStories, n4, n5, n6 } from './assertions-news-cycles.mjs';
import * as T from './thresholds.mjs';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const res = (id, stage, level, line) => ({ id, stage, level, line });
const unknown = (id, stage, what) => res(id, stage, 'unknown', `${stage}: ${what} could not be read this run`);
const skippedNote = (n) => (n > 0 ? ` (${n} unreadable record${n === 1 ? '' : 's'} skipped)` : '');
const ms = (v) => (v ? Date.parse(v) : NaN);
const ageText = (h) => (h >= 48 ? `${(h / 24).toFixed(1)}d` : `${h.toFixed(h < 10 ? 1 : 0)}h`);
const byAge = (hours, yellow, red) => (hours > red ? 'red' : hours > yellow ? 'yellow' : 'green');
const nums = (rows, cap = 8) => `${rows.slice(0, cap).map((r) => `#${r.number}`).join(' ')}${rows.length > cap ? ' …' : ''}`;

/** Red means broken, not quiet: an old newest item is fine while the worker keeps checking stories and important ones get through (decision 2026-12-12). */
export function n1(feed, now, newsCycles) {
  const times = (feed?.items ?? []).map((i) => ms(i?.updatedAt)).filter(Number.isFinite);
  if (!feed || !Array.isArray(feed.items)) return unknown('N1', 'News', 'Newest live item');
  if (!times.length) return res('N1', 'News', 'red', 'News: the live feed is serving no items');
  const newest = Math.max(...times);
  const hours = (now - newest) / HOUR;
  const age = `News: newest live item is ${ageText(hours)} old`;
  const judged = judgedStories(newsCycles, now, T.N1_JUDGED_WINDOW_H);
  if (judged === null) return res('N1', 'News', byAge(hours, T.N1_YELLOW_H, T.N1_RED_H), `${age} (worker numbers could not be read, so judged by age alone)`);
  if (hours <= T.N1_RED_H) return res('N1', 'News', 'green', age);
  const checked = judged === 0 ? 'checked no stories' : `checked ${judged} ${plural(judged, 'story', 'stories')}`;
  const worker = `the worker ${checked} in ${T.N1_JUDGED_WINDOW_H}h`;
  const { total, unrated } = blockedStories(newsCycles, now, newest + T.N1_BLOCKED_AFTER_H * HOUR);
  const found = total === 0 ? '' : `important news failed to reach the site ${total === 1 ? 'once' : `${total} times (one story can count up to 3 times)`}`
    + (unrated ? `; ${unrated} of these could not be rated and may not be important` : '');
  if (judged < T.N1_MIN_JUDGED) return res('N1', 'News', 'red', `${age}; ${worker}${found && `; ${found}`}`);
  const level = total >= T.N1_BLOCKED_YELLOW || hours > T.N1_QUIET_YELLOW_D * 24 ? 'yellow' : 'green';
  return res('N1', 'News', level, found ? `${age}; ${found}; ${worker}` : `${age}; quiet: ${worker} and found nothing important enough to publish`);
}

export function n2(feed) {
  if (!feed || !Array.isArray(feed.items)) return unknown('N2', 'News', 'Publish gate on visible items');
  const verdict = evaluateVisibleItems(feed.items);
  if (verdict.status === 'unknown') return unknown('N2', 'News', 'Publish gate on visible items');
  if (verdict.status === 'ok') return res('N2', 'News', 'green', `News: all ${verdict.checked} visible items pass the publish gate`);
  const reasons = {};
  for (const f of verdict.failures) if (/^[a-z0-9_]+$/.test(String(f.reason))) reasons[f.reason] = (reasons[f.reason] ?? 0) + 1;
  const why = Object.entries(reasons).map(([k, n]) => `${k} x${n}`).join(', ');
  return res('N2', 'News', 'red', `News: ${verdict.failures.length} of ${verdict.checked} visible items fail the publish gate${why ? ` (${why})` : ''}`);
}

export function n3(era) {
  if (!era || !Array.isArray(era.moments)) return unknown('N3', 'Content', 'Video share of the current era');
  const row = mediaMixRow(era.moments, era.videoRecords ?? []);
  if (!row.total) return unknown('N3', 'Content', 'Video share of the current era');
  const level = row.videoShare < T.N3_RED_SHARE ? 'red' : row.videoShare < T.N3_YELLOW_SHARE ? 'yellow' : 'green';
  return res('N3', 'Content', level, `Content: ${(row.videoShare * 100).toFixed(1)}% of the current era's cards are video (${row.momentsWithVideo + row.videos} of ${row.total}); target ${T.N3_YELLOW_SHARE * 100}%`);
}

export function n3l(feed, now) {
  if (!feed || !Array.isArray(feed.items)) return unknown('N3L', 'News', 'Live items with video');
  const since = now - T.N3L_WINDOW_DAYS * DAY;
  const recent = feed.items.filter((i) => (ms(i?.observedOn) || ms(i?.updatedAt)) >= since);
  const withVideo = recent.filter(isLiveVideo).length;
  return res('N3L', 'News', 'info', `News: ${withVideo} of ${recent.length} live items from the last ${T.N3L_WINDOW_DAYS} days carry a video`);
}

export function s1(social, now) {
  if (!social || !Array.isArray(social.posted)) return unknown('S1', 'Social', 'Daily posts');
  const posted = social.posted.filter((p) => Number.isFinite(ms(p?.postedAt)));
  const today = Math.floor(now / DAY) * DAY;
  const missing = [];
  for (let k = 1; k <= T.S1_DAYS; k += 1) {
    const day = today - k * DAY;
    const counts = countPostedToday(posted, new Date(day));
    for (const platform of T.S1_PLATFORMS) if (!counts.get(platform)) missing.push({ k, platform, date: new Date(day).toISOString().slice(0, 10) });
  }
  const yesterdayBoth = missing.filter((m) => m.k === 1).length === T.S1_PLATFORMS.length;
  const level = missing.length >= 2 || yesterdayBoth ? 'red' : missing.length === 1 ? 'yellow' : 'green';
  const total = T.S1_DAYS * T.S1_PLATFORMS.length;
  const gaps = missing.map((m) => `${m.platform} ${m.date}`).join(', ');
  return res('S1', 'Social', level, `Social: posted on ${total - missing.length} of ${total} platform-days in the last ${T.S1_DAYS} complete days${gaps ? ` (missing: ${gaps})` : ''}${skippedNote(social.skipped)}`);
}

export function s2(queue, now) {
  if (!Array.isArray(queue?.items)) return unknown('S2', 'Social', 'Queue runway');
  const end = now + T.S2_WINDOW_H * HOUR;
  const counts = Object.fromEntries(T.S1_PLATFORMS.map((p) => [p, 0]));
  for (const q of queue.items) {
    const due = ms(q?.scheduledAt);
    if (q?.approved === true && due >= now && due <= end && q.platform in counts) counts[q.platform] += 1;
  }
  const empty = T.S1_PLATFORMS.filter((p) => counts[p] === 0);
  const text = T.S1_PLATFORMS.map((p) => `${p} ${counts[p]}`).join(', ');
  return res('S2', 'Social', empty.length ? 'yellow' : 'green', `Social: approved posts due in the next ${T.S2_WINDOW_H}h: ${text}${skippedNote(queue.skipped)}`);
}

export function s3(social, now) {
  if (!social || !Array.isArray(social.failed)) return unknown('S3', 'Social', 'Failed posts');
  const since = now - T.S3_WINDOW_H * HOUR;
  const count = social.failed.filter((f) => ms(f?.ts) >= since).length;
  const level = count >= T.S3_RED_COUNT ? 'red' : count >= T.S3_YELLOW_COUNT ? 'yellow' : 'green';
  return res('S3', 'Social', level, `Social: ${count} failed post record${count === 1 ? '' : 's'} in the last ${T.S3_WINDOW_H}h${skippedNote(social.skipped)}`);
}

export function s4(env) {
  if (!env) return unknown('S4', 'Switches', 'Freeze and pause switches');
  const set = T.S4_SWITCHES.filter((k) => !['', 'false', '0', 'off', 'no'].includes(String(env[k] ?? '').trim().toLowerCase()));
  return set.length
    ? res('S4', 'Switches', 'yellow', `Switches: set: ${set.join(', ')}`)
    : res('S4', 'Switches', 'green', 'Switches: no freeze or pause switch is set');
}

export function v1(prs, now) {
  const times = (Array.isArray(prs) ? prs : []).map((p) => ms(p?.mergedAt)).filter(Number.isFinite);
  if (!times.length) return unknown('V1', 'Content', 'Newest merged vault PR');
  const hours = (now - Math.max(...times)) / HOUR;
  return res('V1', 'Content', byAge(hours, T.V1_YELLOW_H, T.V1_RED_H), `Content: newest merged vault PR is ${ageText(hours)} old`);
}

export function p1(prs, now) {
  if (!Array.isArray(prs)) return unknown('P1', 'PRs', 'Armed PRs');
  const armed = prs
    .filter((p) => !p?.isDraft && p?.autoMergeRequest?.enabledAt && !(p.labels ?? []).some((l) => T.P1_SKIP_LABELS.includes(l)))
    .map((p) => ({ number: p.number, hours: (now - ms(p.autoMergeRequest.enabledAt)) / HOUR }))
    .filter((p) => Number.isFinite(p.hours))
    .sort((a, b) => b.hours - a.hours);
  if (!armed.length) return res('P1', 'PRs', 'green', 'PRs: none waiting with auto-merge armed');
  const level = byAge(armed[0].hours, T.P1_YELLOW_H, T.P1_RED_H);
  const stuck = armed.filter((p) => p.hours > T.P1_YELLOW_H);
  const tail = stuck.length ? `: ${nums(stuck)}` : '';
  return res('P1', 'PRs', level, `PRs: ${armed.length} armed for auto-merge, oldest ${ageText(armed[0].hours)}${tail}`);
}

const mentions = (text, n) => Number.isInteger(n) && new RegExp(`(?<![0-9])#${n}(?![0-9])`).test(String(text ?? ''));

/** `entries` = open human actions [{ number, text }], or null/undefined when HUMAN-ACTIONS.md could not be read. */
function splitAlerts(issues, entries) {
  const readable = Array.isArray(entries);
  const waiting = [];
  const counting = [];
  for (const i of issues.filter((x) => x?.title !== T.HEALTH_ALERT_TITLE)) {
    const has = readable ? entries.filter((e) => mentions(e?.text, i.number)).map((e) => e.number) : [];
    if (has.length) waiting.push({ ...i, ha: has });
    else counting.push(i);
  }
  return { readable, waiting, counting };
}

export function a1(issues, now, entries) {
  if (!Array.isArray(issues)) return unknown('A1', 'Alerts', 'Open watchdog alerts');
  const { waiting, counting } = splitAlerts(issues, entries);
  const open = counting
    .map((i) => ({ number: i.number, hours: (now - ms(i?.createdAt)) / HOUR }))
    .filter((i) => Number.isFinite(i.hours))
    .sort((a, b) => b.hours - a.hours);
  if (!open.length) return res('A1', 'Alerts', 'green', waiting.length ? 'Alerts: no open watchdog alerts beyond those waiting on the owner' : 'Alerts: no open watchdog alerts');
  const level = byAge(open[0].hours, T.A1_YELLOW_H, T.A1_RED_H);
  const old = open.filter((i) => i.hours > T.A1_YELLOW_H);
  return res('A1', 'Alerts', level, `Alerts: ${open.length} open watchdog alert${open.length === 1 ? '' : 's'}, oldest ${ageText(open[0].hours)}${old.length ? `: ${nums(old)}` : ''}`);
}

export function a1h(issues, entries) {
  if (!Array.isArray(issues)) return res('A1H', 'Alerts', 'info', 'Alerts: which alerts wait on the owner could not be told this run');
  const { readable, waiting } = splitAlerts(issues, entries);
  if (!readable) return res('A1H', 'Alerts', 'info', 'Alerts: HUMAN-ACTIONS.md could not be read, so every open alert is counted');
  if (!waiting.length) return res('A1H', 'Alerts', 'info', 'Alerts: no open alert waits on the owner');
  const has = [...new Set(waiting.flatMap((w) => w.ha))].sort((a, b) => a - b);
  const n = waiting.length;
  return res('A1H', 'Alerts', 'info', `Alerts: ${n} alert${n === 1 ? ' waits' : 's wait'} on the owner: ${has.map((h) => `HA #${h}`).join(', ')}`);
}

const plural = (n, one, many) => (n === 1 ? one : many);

const W1_WINDOW = T.W1_WINDOW_H % 24 ? `${T.W1_WINDOW_H}h` : `${T.W1_WINDOW_H / 24}d`;

/** A failing event is still broken when nothing on it started after its own latest startup failure. */
const eventBroken = (w, e) => w.startUnknown || !(ms(e?.lastStartedAt) > ms(e?.lastAt));
const brokenEvents = (w) => (Array.isArray(w.events) ? w.events : []).filter((e) => eventBroken(w, e));

function w1Item(w, now) {
  const name = String(w.file ?? '').replace(/[^A-Za-z0-9._-]/g, '') || `workflow ${String(w.id ?? '').replace(/\D/g, '') || '?'}`;
  const still = brokenEvents(w);
  const events = (still.length ? still : w.events ?? []).map((e) => String(e?.event).replace(/[^a-z_]/g, '')).join('/');
  const note = w.startUnknown ? ', start check unavailable' : still.length ? '' : ', ran since';
  return `${name} (${w.failures} startup ${plural(w.failures, 'failure', 'failures')} in ${W1_WINDOW}, ${events}, first ${ageText((now - ms(w.firstAt)) / HOUR)} ago, latest ${ageText((now - ms(w.lastAt)) / HOUR)} ago${note})`;
}

/**
 * `runs` = { capped, lookupsCapped, total, workflows: [{ id, file, failures, firstAt, lastAt, startUnknown,
 *   events: [{ event, failures, firstAt, lastAt, lastStartedAt }] }] }.
 * Each event's `lastStartedAt` is its own newest run that did start; `startUnknown` means the lookup failed.
 */
export function w1(runs, now) {
  if (!runs || !Array.isArray(runs.workflows)) return unknown('W1', 'Workflows', 'Workflow runs');
  const rows = runs.workflows.filter((w) => Number.isFinite(ms(w?.lastAt)) && Number.isFinite(ms(w?.firstAt)));
  const recovered = (w) => Array.isArray(w.events) && w.events.length > 0 && brokenEvents(w).length === 0;
  const isBroken = (w) => w.failures >= T.W1_RED_COUNT && !recovered(w);
  const isYellow = (w) => !isBroken(w) && (!recovered(w) || now - ms(w.lastAt) < T.W1_RECOVERED_H * HOUR);
  const broken = rows.filter(isBroken);
  const warn = rows.filter(isYellow);
  const list = (ws, cap = 8) => `${ws.slice(0, cap).map((w) => w1Item(w, now)).join('; ')}${ws.length > cap ? ' …' : ''}`;
  const notes = `${runs.capped ? ` (${T.W1_MAX_PAGES * T.W1_PAGE_SIZE}+ startup failures in ${W1_WINDOW}; counts are partial)` : ''}${runs.lookupsCapped ? ` (start checked for the ${T.W1_MAX_LOOKUPS} workflows with most failures only)` : ''}`;
  if (!broken.length && !warn.length && notes) {
    return res('W1', 'Workflows', 'yellow', `Workflows: no listed workflow is failing to start, but the startup-failure list was cut at the cap, so this check is partial${notes}`);
  }
  if (!broken.length && !warn.length) return res('W1', 'Workflows', 'green', `Workflows: no workflow is failing to start (startup failures checked over the last ${W1_WINDOW})`);
  if (!broken.length) {
    return res('W1', 'Workflows', 'yellow', `Workflows: ${warn.length} ${plural(warn.length, 'workflow', 'workflows')} failed to start recently: ${list(warn)}${notes}`);
  }
  const rest = warn.length ? `; also failed to start: ${list(warn)}` : '';
  return res('W1', 'Workflows', 'red', `Workflows: ${broken.length} ${plural(broken.length, 'workflow cannot', 'workflows cannot')} start: ${list(broken)}${rest}${notes}`);
}

export function h1(cache, now) {
  const at = ms(cache?.asOf);
  if (!Number.isFinite(at)) return res('H1', 'Self', 'red', 'Verdict: no pipeline verdict has been computed yet');
  const hours = (now - at) / HOUR;
  return hours > T.H1_RED_H
    ? res('H1', 'Self', 'red', `Verdict: the cached verdict is ${ageText(hours)} old, so the checks below are out of date`)
    : res('H1', 'Self', 'green', `Verdict: computed ${ageText(hours)} ago`);
}

export function runAssertions(inputs, now) {
  return [
    n1(inputs.feed, now, inputs.newsCycles), n2(inputs.feed), n3(inputs.era), n3l(inputs.feed, now),
    n4(inputs.newsCycles, now), n5(inputs.newsCycles), n6(inputs.newsCycles, now),
    s1(inputs.social, now), s2(inputs.queue, now), s3(inputs.social, now), s4(inputs.switches),
    v1(inputs.vaultPrs, now), p1(inputs.openPrs, now), w1(inputs.workflowRuns, now),
    a1(inputs.alerts, now, inputs.humanActions), a1h(inputs.alerts, inputs.humanActions),
  ];
}
