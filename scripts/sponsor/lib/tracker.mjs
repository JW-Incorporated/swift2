// How far we are from each creator program and sponsor tier (scripts/sponsor/programs.json), and
// when today's growth would get us there. Pure: metrics in, an object and its page out.
// Spec: docs/specs/2026-12-24-sponsor.md.
import { addDays } from './metrics.mjs';

/** A requirement this close to its target counts as "approaching" and fires a trigger. */
export const APPROACH_SHARE = 0.5;
/** Past this many days an arrival date says nothing; the page gives years instead. */
const DATE_HORIZON_DAYS = 3650;
const round = (n, places = 3) => Number(n.toFixed(places));

/**
 * When a count growing `perDay` covers `gap`. `never` when it is not growing, since a date would be
 * a lie. `date` only inside ten years; beyond that `years` carries the answer.
 */
export function arrival(gap, rate, asOf) {
  if (!rate) return null;
  const base = { perDay: round(rate.perDay, 4), measuredOverDays: rate.days };
  if (rate.perDay <= 0) return { ...base, never: true };
  const days = Math.ceil(gap / rate.perDay);
  return { ...base, never: false, days, years: round(days / 365.25, 1), date: days <= DATE_HORIZON_DAYS ? addDays(asOf, days) : null };
}

/** One requirement against the metrics: where we are, how far, and at what pace we would arrive. */
export function evaluateRequirement(req, metrics) {
  const current = metrics.values[req.metric] ?? null;
  const out = { metric: req.metric, label: req.label, target: req.target, current, ...(req.ceilingOnly ? { ceilingOnly: true } : {}) };
  // A ceiling stands in for a number we do not hold (all followers, for verified followers). Under the
  // target it proves the bar is not met. At or over it, it proves nothing: the real number is not collected.
  if (current === null || (req.ceilingOnly && current >= req.target)) return { ...out, status: 'not-collected', gap: null, share: null, multiple: null, eta: null, perDayForOneYear: null };
  const gap = Math.max(0, req.target - current);
  const share = round(Math.min(1, current / req.target), 4);
  // A ceiling is never 'approaching': half of all followers says nothing about half of the verified ones.
  const status = gap === 0 ? 'met' : share >= APPROACH_SHARE && !req.ceilingOnly ? 'approaching' : 'far';
  const rate = metrics.rates[req.metric];
  return {
    ...out,
    status,
    gap,
    share,
    // How many times today's level the target is; null from zero, where no multiple exists.
    multiple: gap === 0 || current === 0 ? null : round(req.target / current, 1),
    // Follower counts only. A views total is a level held inside a window, so it has no arrival date.
    eta: gap === 0 || !rate ? null : { recent: arrival(gap, rate.recent, metrics.asOf), whole: arrival(gap, rate.whole, metrics.asOf) },
    perDayForOneYear: gap === 0 || !rate ? null : round(gap / 365, 2),
  };
}

export function evaluateProgram(program, metrics) {
  const requirements = (program.requirements ?? []).map((r) => evaluateRequirement(r, metrics));
  const status = program.inviteOnly
    ? 'invite-only'
    : requirements.length && requirements.every((r) => r.status === 'met')
      ? 'eligible'
      : 'not-yet';
  return {
    id: program.id, platform: program.platform, name: program.name, pays: program.pays,
    source: program.source, sourceKind: program.sourceKind, status, requirements, blockers: program.blockers ?? [],
  };
}

/** The unmet requirement we are nearest to, by share of the target, then by the smaller gap. A ceiling overstates its share, so it is never the nearest. */
export function nearest(programs) {
  const open = programs.flatMap((p) => p.requirements.filter((r) => (r.status === 'far' || r.status === 'approaching') && !r.ceilingOnly).map((r) => ({ program: p.id, name: p.name, ...r })));
  open.sort((a, b) => b.share - a.share || a.gap - b.gap || a.program.localeCompare(b.program));
  return open[0] ?? null;
}

/** The three things that wake this lane up. `fired` is what the weekly review reads. */
export function triggers(programs, metrics, kitFloor) {
  const largest = metrics.values[kitFloor.metric] ?? null;
  const eligible = programs.filter((p) => p.status === 'eligible').map((p) => p.id);
  const approaching = programs.flatMap((p) => p.requirements.filter((r) => r.status === 'approaching').map((r) => `${p.id}: ${r.label}`));
  return [
    { id: 'kit-floor', fired: largest !== null && largest >= kitFloor.target, what: `Our largest account has ${kitFloor.target.toLocaleString('en-US')} followers: the media kit can be sent.`, detail: largest === null ? [] : [`${largest.toLocaleString('en-US')} now`] },
    { id: 'program-eligible', fired: eligible.length > 0, what: 'Every number a program asks for is met: the owner can apply.', detail: eligible },
    { id: 'approaching', fired: approaching.length > 0, what: 'A requirement is at least halfway there: re-check that program\'s rules now.', detail: approaching },
  ];
}

export function buildTracker({ metrics, programs }) {
  const evaluated = programs.programs.map((p) => evaluateProgram(p, metrics));
  const all = triggers(evaluated, metrics, programs.kitFloor);
  return {
    asOf: metrics.asOf,
    thresholdsCheckedOn: programs.checkedOn,
    followers: Object.fromEntries(Object.entries(metrics.values).filter(([k]) => k.startsWith('followers.'))),
    largestAccount: metrics.largest,
    programs: evaluated,
    nearest: nearest(evaluated),
    triggers: all,
    fired: all.filter((t) => t.fired).map((t) => t.id),
  };
}

const n = (v) => (v === null || v === undefined ? 'not collected' : v.toLocaleString('en-US'));

/** One arrival, in words. */
export function arrivalText(a) {
  if (!a) return 'no rate yet';
  if (a.never) return `never (${a.perDay} a day over ${a.measuredOverDays} days)`;
  const when = a.date ?? `about ${Math.round(a.years).toLocaleString('en-US')} years`;
  return `${when} (${a.perDay} a day over ${a.measuredOverDays} days)`;
}

function requirementLine(r) {
  if (r.status === 'not-collected') return `- ${r.label}: needs ${n(r.target)}; **not collected** in the committed data.`;
  if (r.status === 'met') return `- ${r.label}: ${n(r.current)} of ${n(r.target)}, **met**.`;
  const head = `- ${r.label}: ${n(r.current)} of ${n(r.target)} (${(r.share * 100).toFixed(2)}%), ${n(r.gap)} short`;
  if (!r.eta) return `${head}${r.multiple ? `, ${n(r.multiple)} times today's level` : ''}. A total inside a window, so there is no arrival date.`;
  return `${head}. At the last 90 days' pace: ${arrivalText(r.eta.recent)}. At the pace since the first snapshot: ${arrivalText(r.eta.whole)}. To get there in a year: ${n(r.perDayForOneYear)} a day.`;
}

/** The tracker as a page a person reads. Same input, same bytes. */
export function renderTrackerMarkdown(tracker) {
  const lines = [
    '# Sponsor and creator-program thresholds',
    '',
    `Follower numbers as of ${tracker.asOf ?? 'no snapshot'}. Thresholds checked ${tracker.thresholdsCheckedOn}; re-check a program's source before applying.`,
    '',
    `Followers: ${Object.entries(tracker.followers).filter(([k]) => k !== 'followers.largest').map(([k, v]) => `${k.slice('followers.'.length)} ${n(v)}`).join(', ')}.`,
    '',
    '## What has fired',
    '',
    ...tracker.triggers.map((t) => `- ${t.fired ? '**FIRED**' : 'not yet'}: ${t.what}${t.detail.length ? ` (${t.detail.join('; ')})` : ''}`),
    '',
    tracker.nearest
      ? `Nearest open requirement: ${tracker.nearest.name}, ${tracker.nearest.label}, at ${(tracker.nearest.share * 100).toFixed(2)}%.`
      : 'No open requirement has a number we collect.',
    '',
  ];
  for (const p of tracker.programs) {
    lines.push(`## ${p.name}`, '', `Status: **${p.status}**. ${p.pays} Source (${p.sourceKind}): ${p.source}`, '');
    lines.push(...p.requirements.map(requirementLine));
    if (p.requirements.length) lines.push('');
    lines.push(...p.blockers.map((b) => `- Also: ${b}`), '');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
