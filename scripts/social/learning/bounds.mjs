// The bounds of the Thursday learning loop (routine-fable-thursday-learning.yml,
// docs/decisions.md 2026-12-17). Fable decides alone, but only inside these
// limits, and they live HERE, in code, never in the prompt: the plain `apply`
// job checks every decision against them before anything is written, and the
// agent cannot edit this file (it is outside the paths apply may write).
// Every lookup below is an own-key check (`own`), never a bare `table[key]`, so
// a name like "constructor" or "__proto__" is never a bound. Every string Fable
// supplies leaves checkDecisions as one cleaned line (`cleanText`).
// The phases: before FIRST_RUN nothing runs; in the report weeks collect still
// lands its numbers-only PR (intended: the week is measured from the first run),
// and only apply writes nothing; from APPLY_FROM apply writes too.
// Pure, Node's own modules only.
import { validateStrategyParams, mergeParams } from '../lib/strategy-params.mjs';
import { MIX_FORMATS } from '../lib/reel-formats.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE } from '../lib/judge-rubric.mjs';

const DAY_MS = 86_400_000;

/** The first Thursday the loop runs at all (scheduled runs before it do nothing). */
export const FIRST_RUN = '2026-12-31';
/** Before this day every run is report-only: no PR, no issue. */
export const APPLY_FROM = '2027-01-07';
/**
 * The plan's dated questions (docs/decisions.md 2026-12-18). A run in the ISO week of
 * `on` hands Fable the question (collect writes .scratch/milestone.json) and its file
 * must carry a `verdict` (./verdict.mjs). A verdict adds a report, never a switch.
 */
export const MILESTONES = [
  { id: 'reel-verdict', on: '2027-01-21', title: 'Four-week reel verdict', question: 'Four weeks of reels: do they reach almost no one anywhere? If so, the account itself is the problem, and effort moves to search and Facebook.' },
  { id: 'eight-week-review', on: '2027-02-11', title: 'Eight-week review', question: 'Eight weeks in: keep, cut or double each channel. You decide; the owner gets the result as a plain-language page.' },
];

export const MAX_CHANGES = 3;
export const MAX_TICKETS = 3;
export const MAX_REJUDGE = 10;
/** Everything apply may write. Nothing else is ever staged. */
export const WRITABLE_PATHS = ['social/lessons.md', 'social/strategy-params.json', 'social/learning'];

export const CHANGE_KINDS = ['lesson', 'param', 'channel-count', 'priorities', 'experiment', 'mix-nudge'];
/** The numbers a change may say it moves (keys of social/metrics/weekly/<week>.json). */
export const METRICS = [
  'visits.total', 'visits.instagram', 'visits.facebook', 'visits.x', 'visits.tiktok', 'visits.threads', 'visits.youtube', 'visits.reddit',
  'site.visitors', 'site.pageviews', 'site.searchPageviews',
  'pieces.reach', 'pieces.views', 'pieces.avgWatchSec', 'pieces.held3sPct', 'pieces.shares', 'pieces.saves', 'pieces.follows',
  'followers.instagram', 'followers.facebook', 'followers.x', 'followers.tiktok',
  'pipeline.made', 'pipeline.passed', 'pipeline.approved', 'pipeline.posted',
  'judge.agreement',
];

/**
 * strategy-params fields Fable may move, each with a ceiling and a largest step
 * per week. Every other field (media kinds, pairing, site screens, codifying) is
 * a switch or a channel and stays with Tree and the owner.
 */
export const PARAM_BOUNDS = {
  'photoMix.minPhotoShare': { min: 0.3, max: 0.9, step: 0.1 },
  'openers.firstWordMaxRepeats': { min: 1, max: 3, step: 1, integer: true },
  'openers.bannedOpeners': { append: 3, maxLength: 40 },
  'crossPost.similarityThreshold': { min: 0.6, max: 0.9, step: 0.05 },
  'xLength.warnAt': { min: 200, max: 275, step: 20, integer: true },
  'reels.maxPerPlatformPerDay': { min: 1, max: 2, step: 1, integer: true },
  'reels.maxPerPlatformPerWeek': { min: 1, max: 7, step: 1, integer: true },
  'carousels.maxPerPlatformPerWeek': { min: 1, max: 2, step: 1, integer: true },
  'stories.maxPerPlatformPerWeek': { min: 1, max: 7, step: 2, integer: true },
};

/** Per-channel pieces a week. No channel is added or dropped here: a photo count never goes below 1. */
export const CHANNELS = ['instagram', 'facebook', 'x'];
export const CHANNEL_KINDS = {
  photo: { min: 1, max: 7 },
  reel: { min: 0, capFrom: 'reels.maxPerPlatformPerWeek' },
  carousel: { min: 0, capFrom: 'carousels.maxPerPlatformPerWeek' },
  story: { min: 0, capFrom: 'stories.maxPerPlatformPerWeek' },
};

/** True only for a key the table itself holds: never an inherited name such as "constructor", "toString" or "__proto__". */
export const own = (table, key) => typeof key === 'string' && Object.hasOwn(table, key);

const ONE_OF_A_KIND = ['priorities', 'experiment', 'mix-nudge'];
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const dayMs = (v) => Date.parse(`${v}T00:00:00Z`);

/** `'off' | 'report' | 'apply'` for a run at `nowMs`. A manual run before the first Thursday reports. */
export function phaseFor(nowMs, event = 'schedule') {
  if (nowMs >= dayMs(APPLY_FROM)) return 'apply';
  if (nowMs >= dayMs(FIRST_RUN) || event === 'workflow_dispatch') return 'report';
  return 'off';
}

/** The milestone whose ISO week holds `nowMs`, or null. A re-run later that week still answers it. */
export function milestoneFor(nowMs) {
  return MILESTONES.find((m) => isoWeek(dayMs(m.on)) === isoWeek(nowMs)) ?? null;
}

/** ISO week label `YYYY-Www` of the UTC day of `ms`. */
export function isoWeek(ms) {
  const d = new Date(Math.floor(ms / DAY_MS) * DAY_MS);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/**
 * One line of text for a repo file or an issue: every run of whitespace (tabs, \r, \n,
 * U+2028, U+2029 and the rest) becomes one space, control characters go, and `@name`
 * cannot ping. So no Fable text can start a line, a heading or a lesson of its own.
 * `null` when empty or longer than `max`.
 */
export function cleanText(value, max) {
  if (typeof value !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\s\u0085\u2028\u2029]+/gu, ' ').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
  if (!text || text.length > max) return null;
  return text.replace(/@(?=\w)/g, '@\u200b');
}

const getPath = (obj, dotted) => dotted.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
const near = (a, b) => Math.abs(a - b) < 1e-9;

function checkParam(change, params) {
  if (!own(PARAM_BOUNDS, change.field)) return `field ${JSON.stringify(change.field)} is not one Thursday may move`;
  const bound = PARAM_BOUNDS[change.field];
  const current = getPath(mergeParams(params), change.field);
  if (bound.append) {
    const add = change.value;
    if (!Array.isArray(add) || add.length === 0 || add.length > bound.append) return `bannedOpeners takes 1 to ${bound.append} new openers`;
    for (const opener of add) {
      if (typeof opener !== 'string' || opener !== opener.toLowerCase() || cleanText(opener, bound.maxLength) !== opener || opener.length > bound.maxLength) return `opener ${JSON.stringify(opener)} must be lowercase text of at most ${bound.maxLength} characters`;
      if (current.includes(opener)) return `opener ${JSON.stringify(opener)} is already banned`;
    }
    return null;
  }
  const v = change.value;
  if (typeof v !== 'number' || !Number.isFinite(v)) return 'value must be a number';
  if (bound.integer && !Number.isInteger(v)) return 'value must be a whole number';
  if (v < bound.min || v > bound.max) return `value ${v} is outside ${bound.min} to ${bound.max}`;
  if (near(v, current)) return 'value equals the current one';
  if (Math.abs(v - current) > bound.step + 1e-9) return `a week moves ${change.field} by at most ${bound.step} (now ${current})`;
  const next = JSON.parse(JSON.stringify(params));
  const [section, key] = change.field.split('.');
  next[section] = { ...next[section], [key]: v };
  const problems = validateStrategyParams(next);
  return problems.length ? problems[0] : null;
}

function checkChannelCount(change, params) {
  if (!CHANNELS.includes(change.platform)) return `platform ${JSON.stringify(change.platform)} is not a channel Thursday may plan`;
  if (!own(CHANNEL_KINDS, change.mediaKind)) return `mediaKind ${JSON.stringify(change.mediaKind)} has no weekly count`;
  const kind = CHANNEL_KINDS[change.mediaKind];
  const max = kind.capFrom ? getPath(mergeParams(params), kind.capFrom) : kind.max;
  if (!Number.isInteger(change.value) || change.value < kind.min || change.value > max) return `value must be a whole number from ${kind.min} to ${max}`;
  return null;
}

function checkList(list, most, max) {
  return Array.isArray(list) && list.length >= 1 && list.length <= most && list.every((s) => cleanText(s, max) !== null);
}

function checkOne(change, ctx) {
  if (!change || typeof change !== 'object') return 'not an object';
  if (!CHANGE_KINDS.includes(change.kind)) return `kind ${JSON.stringify(change.kind)} is not allowed`;
  if (!METRICS.includes(change.moves)) return `moves must name one of the weekly numbers (${JSON.stringify(change.moves)})`;
  if (!isDay(change.checkOn)) return 'checkOn must be a YYYY-MM-DD date';
  const ahead = (dayMs(change.checkOn) - ctx.nowMs) / DAY_MS;
  if (ahead < 6 || ahead > 43) return 'checkOn must be one to six weeks ahead';
  if (cleanText(change.why, 400) === null) return 'why must be text of at most 400 characters';
  switch (change.kind) {
    case 'lesson':
      if (cleanText(change.title, 80) === null) return 'a lesson needs a title of at most 80 characters';
      if (cleanText(change.soI, 600) === null) return 'a lesson needs `soI` of at most 600 characters';
      if (cleanText(change.evidence, 300) === null) return 'a lesson needs `evidence` of at most 300 characters';
      if (change.quote !== undefined && !(ctx.vetoReasons ?? []).includes(change.quote)) return 'a quote must be an owner veto reason, word for word';
      return null;
    case 'param':
      return checkParam(change, ctx.params);
    case 'channel-count':
      return checkChannelCount(change, ctx.params);
    case 'priorities':
      if (change.hooks === undefined && change.topics === undefined) return 'priorities need hooks or topics';
      if (change.hooks !== undefined && !checkList(change.hooks, 5, 80)) return 'hooks: 1 to 5 lines of at most 80 characters';
      if (change.topics !== undefined && !checkList(change.topics, 5, 80)) return 'topics: 1 to 5 lines of at most 80 characters';
      return null;
    case 'experiment':
      if (cleanText(change.name, 60) === null || cleanText(change.hypothesis, 300) === null || cleanText(change.variant, 200) === null) return 'an experiment needs a name, a hypothesis and a variant';
      if (!isDay(change.until) || (dayMs(change.until) - ctx.nowMs) / DAY_MS > 28 || dayMs(change.until) <= ctx.nowMs) return 'an experiment ends within four weeks (until)';
      return null;
    case 'mix-nudge': {
      const ids = Object.keys(MIX_FORMATS);
      if (!ids.includes(change.from) || !ids.includes(change.to) || change.from === change.to) return 'from and to must be two different reel formats';
      if (ctx.mix && ctx.mix.outcome !== 'not enough data') return "Sunday's mix rule has enough data; the mix is its call";
      return null;
    }
    default:
      return 'unknown kind';
  }
}

/** Text caps per field; everything Fable wrote leaves here as one cleaned line. */
const CAPS = { why: 400, title: 80, soI: 600, evidence: 300, quote: 300, name: 60, hypothesis: 300, variant: 200, body: 2000 };
const LIST_CAPS = { hooks: 80, topics: 80, value: 40 };
/** The only keys that survive: an unknown one (`__proto__` included) is dropped. */
const KNOWN_KEYS = ['kind', 'field', 'value', 'moves', 'checkOn', 'platform', 'mediaKind', 'hooks', 'topics', 'from', 'to', 'until', ...Object.keys(CAPS)];

/** A copy of an accepted change, a ticket or a re-judge lesson with every string cleaned (`cleanText`). */
export function cleaned(obj) {
  const out = {};
  for (const k of KNOWN_KEYS) {
    if (!Object.hasOwn(obj, k)) continue;
    const v = obj[k];
    if (typeof v === 'string') out[k] = cleanText(v, own(CAPS, k) ? CAPS[k] : 120) ?? '';
    else if (Array.isArray(v)) out[k] = v.map((x) => (typeof x === 'string' ? cleanText(x, own(LIST_CAPS, k) ? LIST_CAPS[k] : 80) ?? '' : x));
    else out[k] = v;
  }
  return out;
}

function keyOf(change) {
  if (ONE_OF_A_KIND.includes(change.kind)) return change.kind;
  if (change.kind === 'param') return `param ${change.field}`;
  if (change.kind === 'channel-count') return `count ${change.platform} ${change.mediaKind}`;
  return null;
}

/**
 * Checks Fable's output. `ctx`: `{ nowMs, week, params (raw strategy-params.json), mix (or null),
 * blindIds: string[], vetoReasons: string[] }`. Returns `{ accepted, refused, tickets, rejudge, problems }`;
 * `problems` refuse the whole file. Over a cap, everything is refused: code never picks.
 */
export function checkDecisions(raw, ctx) {
  const out = { accepted: [], refused: [], tickets: [], rejudge: [], problems: [] };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...out, problems: ['the decisions file is not a JSON object'] };
  if (raw.week !== ctx.week) out.problems.push(`week ${JSON.stringify(raw.week)} is not this week (${ctx.week})`);
  if (cleanText(raw.summary, 600) === null) out.problems.push('summary must be text of at most 600 characters');
  const changes = raw.changes ?? [];
  if (!Array.isArray(changes)) out.problems.push('changes must be a list');
  else if (changes.length > MAX_CHANGES) out.problems.push(`${changes.length} changes; at most ${MAX_CHANGES} a week`);
  if (raw.noSignal === true && changes.length) out.problems.push('noSignal with changes');
  const tickets = raw.tickets ?? [];
  if (!Array.isArray(tickets) || tickets.length > MAX_TICKETS) out.problems.push(`at most ${MAX_TICKETS} build tickets`);
  else if (!tickets.every((t) => cleanText(t?.title, 120) !== null && cleanText(t?.body, 2000) !== null)) out.problems.push('a ticket needs a title (120) and a body (2000)');
  const rejudge = raw.rejudge ?? [];
  const blind = new Set(ctx.blindIds ?? []);
  if (!Array.isArray(rejudge) || rejudge.length > MAX_REJUDGE) out.problems.push(`at most ${MAX_REJUDGE} re-judged pieces`);
  else {
    const seen = new Set();
    for (const r of rejudge) {
      const scoresOk = r?.scores && JUDGE_DIMENSIONS.every((d) => Number.isInteger(r.scores[d]) && r.scores[d] >= 1 && r.scores[d] <= 5);
      const lessonOk = r?.lesson === undefined || (cleanText(r.lesson?.title, 80) !== null && cleanText(r.lesson?.soI, 600) !== null);
      if (!blind.has(r?.id) || seen.has(r.id) || !scoresOk || !lessonOk) {
        out.problems.push(`re-judge entry ${JSON.stringify(r?.id)} is not a piece of this week's blind set with four scores of 1 to 5`);
        break;
      }
      seen.add(r.id);
    }
  }
  if (out.problems.length) return out;

  const used = new Set();
  for (const change of changes) {
    const reason = checkOne(change, ctx);
    const key = reason ? null : keyOf(change);
    if (reason) out.refused.push({ change, reason });
    else if (key && used.has(key)) out.refused.push({ change, reason: `a second ${key} change in one week` });
    else {
      if (key) used.add(key);
      out.accepted.push(cleaned(change));
    }
  }
  out.tickets = tickets.map((t) => cleaned({ title: t.title, body: t.body }));
  out.rejudge = rejudge.map((r) => ({ id: r.id, scores: r.scores, ...(r.lesson === undefined ? {} : { lesson: cleaned({ title: r.lesson.title, soI: r.lesson.soI }) }) }));
  return out;
}

const passes = (scores) => JUDGE_DIMENSIONS.every((d) => scores[d] >= JUDGE_MIN_SCORE);

/** Fable's blind scores against the Opus judge's. A disagreement: the verdict flips, or one score is 2 or more apart. */
export function compareRejudge(rejudge, opusById) {
  const compared = [];
  for (const r of rejudge) {
    const opus = own(opusById, r.id) ? opusById[r.id] : null;
    if (!opus) continue;
    const apart = JUDGE_DIMENSIONS.filter((d) => Math.abs(r.scores[d] - opus[d]) >= 2).map((d) => ({ dimension: d, fable: r.scores[d], opus: opus[d] }));
    const flip = passes(r.scores) !== passes(opus);
    compared.push({ id: r.id, fable: r.scores, opus, flip, apart, disagree: flip || apart.length > 0, lesson: r.lesson ?? null });
  }
  return { compared: compared.length, agreed: compared.filter((c) => !c.disagree).length, disagreements: compared.filter((c) => c.disagree) };
}
