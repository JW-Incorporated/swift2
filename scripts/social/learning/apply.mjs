// `apply` job of routine-fable-thursday-learning.yml. Reads Fable's decisions as
// DATA, checks each against the bounds in ./bounds.mjs, and writes only the
// accepted ones into social/lessons.md, social/strategy-params.json and
// social/learning/**. The workflow then opens one auto-merging PR of exactly
// those paths. Before APPLY_FROM it writes nothing (report-only): it prints what
// it would have done. Every disagreement of the blind re-judge with the Opus judge
// becomes a lesson (when Fable wrote one) and a line of one calibration ticket.
//
//   node scripts/social/learning/apply.mjs --decisions <file> --blind <file> [--run-url <url>] [--now <ISO>]
//   node scripts/social/learning/apply.mjs file-issues --file <issues.json>
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLessons, renderLessons, nextId } from '../lib/lessons.mjs';
import { validateStrategyParams } from '../lib/strategy-params.mjs';
import { readMix } from '../lib/mix-file.mjs';
import { cleanText, compareRejudge, isoWeek, milestoneFor, phaseFor } from './bounds.mjs';
import { checkWithVerdict, verdictOutputs } from './verdict.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const PRIORITIES_FILE = 'social/learning/priorities.json';
const LESSONS_FILE = 'social/lessons.md';
const PARAMS_FILE = 'social/strategy-params.json';
const README = 'Written only by the Thursday learning loop (scripts/social/learning/apply.mjs) inside the bounds in scripts/social/learning/bounds.mjs. Monday Tree treats it as binding. Sunday Marjorie does not edit it.';

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Adds one active rule at the top of the ledger; the comment before the first rule is kept as it is. */
export function addLesson(markdown, { title, soI, youSaid, evidence, date }) {
  const at = markdown.search(/^### L\d+ — /m);
  const head = at === -1 ? `${markdown.trimEnd()}\n\n\n` : markdown.slice(0, at);
  const ledger = parseLessons(at === -1 ? '' : markdown.slice(at));
  const rule = { id: nextId(ledger), title, status: 'active', firstSeen: date, timesFired: 1, lastFired: date, evidence, codify: '—', youSaid, soI };
  const tail = markdown.endsWith('\n') ? '\n' : '';
  return { text: `${head}${renderLessons({ active: [rule, ...ledger.active], retired: ledger.retired })}${tail}`, id: rule.id };
}

/** One strategy-params change, with the week's reason at the front of that section's `why`. Throws if the file would stop validating. */
export function setParam(params, { field, value, why }, { date, week }) {
  const [section, key] = field.split('.');
  const next = JSON.parse(JSON.stringify(params));
  const old = next[section] ?? {};
  const newValue = key === 'bannedOpeners' ? [...(old.bannedOpeners ?? []), ...value] : value;
  next[section] = { ...old, [key]: newValue, why: `${date} (Thursday review ${week}): ${key} ${JSON.stringify(old[key])} → ${JSON.stringify(newValue)}. ${why} ||| ${old.why ?? ''}`.trim() };
  const problems = validateStrategyParams(next);
  if (problems.length) throw new Error(`strategy-params would not validate: ${problems[0]}`);
  return next;
}

/** The Fable-owned file, with the accepted changes folded in. */
export function updatePriorities(current, accepted, { week, date }) {
  const next = { _readme: README, week, updatedAt: date, channelCounts: {}, hooks: [], topics: [], experiment: null, mixNudge: null, checks: [], ...(current ?? {}) };
  next._readme = README;
  next.week = week;
  next.updatedAt = date;
  next.checks = (next.checks ?? []).filter((c) => c.checkOn >= date);
  for (const c of accepted) {
    if (c.kind === 'channel-count') next.channelCounts = { ...next.channelCounts, [c.platform]: { ...(next.channelCounts?.[c.platform] ?? {}), [c.mediaKind]: c.value } };
    if (c.kind === 'priorities') {
      if (c.hooks) next.hooks = c.hooks;
      if (c.topics) next.topics = c.topics;
    }
    if (c.kind === 'experiment') next.experiment = { name: c.name, hypothesis: c.hypothesis, variant: c.variant, until: c.until, week };
    if (c.kind === 'mix-nudge') next.mixNudge = { from: c.from, to: c.to, slots: 1, week };
    next.checks.push({ week, kind: c.kind, moves: c.moves, checkOn: c.checkOn, what: c.field ?? c.title ?? c.name ?? c.platform ?? c.kind });
  }
  return next;
}

const youSaidOf = (c, week) => (c.quote !== undefined ? `"${c.quote}"` : `(Fable, Thursday review ${week}; not the owner) ${cleanText(c.evidence, 300)}`);

/**
 * Everything the run decides, without touching disk: `{ files: {path: text}, issues, log, report }`.
 * `files` is empty when nothing was accepted.
 */
export function plan({ decisions, blind, nowMs, root = ROOT, read = (p) => readFileSync(path.join(root, p), 'utf8'), opusById, vetoReasons, runUrl = '' }) {
  const week = isoWeek(nowMs);
  const date = day(nowMs);
  const params = JSON.parse(read(PARAMS_FILE));
  const checked = checkWithVerdict(decisions, { nowMs, week, params, mix: readMix(root).mix, blindIds: (blind?.pieces ?? []).map((p) => p.id), vetoReasons });
  const rejudge = checked.problems.length ? { compared: 0, agreed: 0, disagreements: [] } : compareRejudge(checked.rejudge, opusById);
  const evidence = runUrl ? `[Thursday ${week}](${runUrl})` : `Thursday ${week}`;
  const files = {};
  let lessons = read(LESSONS_FILE);
  let nextParams = params;
  const accepted = [];
  const refused = [...checked.refused];
  for (const c of checked.accepted) {
    try {
      if (c.kind === 'lesson') lessons = addLesson(lessons, { title: cleanText(c.title, 80), soI: cleanText(c.soI, 600), youSaid: youSaidOf(c, week), evidence, date: `${date} (Thursday ${week})` }).text;
      if (c.kind === 'param') nextParams = setParam(nextParams, c, { date, week });
      accepted.push(c);
    } catch (err) {
      refused.push({ change: c, reason: String(err.message) });
    }
  }
  for (const d of rejudge.disagreements) {
    if (!d.lesson) continue;
    const apart = d.apart.map((a) => `${a.dimension} Fable ${a.fable} / Opus ${a.opus}`).join(', ') || 'the verdict differs';
    lessons = addLesson(lessons, { title: cleanText(d.lesson.title, 80), soI: cleanText(d.lesson.soI, 600), youSaid: `(Fable's blind re-judge, ${week}; not the owner) ${d.id}: ${apart}`, evidence, date: `${date} (Thursday ${week})` }).text;
  }
  const issues = checked.tickets.map((t) => ({ title: `Thursday learning: ${cleanText(t.title, 120)}`, body: `${cleanText(t.body, 2000)}\n\nFiled by the Thursday learning loop (${evidence}).` }));
  if (rejudge.disagreements.length) {
    const lines = rejudge.disagreements.map((d) => `- \`${d.id}\`: ${d.flip ? 'the verdict differs; ' : ''}${d.apart.map((a) => `${a.dimension} Fable ${a.fable} / Opus ${a.opus}`).join(', ')}`);
    issues.push({ title: `Thursday learning: judge calibration ${week} (${rejudge.disagreements.length} of ${rejudge.compared} differ)`, body: `Fable re-judged ${rejudge.compared} posted pieces without seeing the Opus judge's scores. These differ by 2 or more, or pass on one side only:\n\n${lines.join('\n')}\n\nThe rubric is scripts/social/lib/judge-rubric.mjs. ${evidence}.` });
  }
  if (lessons !== read(LESSONS_FILE)) files[LESSONS_FILE] = lessons;
  if (nextParams !== params) files[PARAMS_FILE] = `${JSON.stringify(nextParams, null, 2)}\n`;
  const current = existsSync(path.join(root, PRIORITIES_FILE)) ? JSON.parse(read(PRIORITIES_FILE)) : null;
  if (accepted.length) files[PRIORITIES_FILE] = `${JSON.stringify(updatePriorities(current, accepted, { week, date }), null, 2)}\n`;
  const milestone = milestoneFor(nowMs);
  const fromVerdict = verdictOutputs(checked.verdict, milestone, { week, date, runUrl });
  Object.assign(files, fromVerdict.files);
  issues.push(...fromVerdict.issues);
  const log = {
    week, decidedAt: new Date(nowMs).toISOString(), runUrl: runUrl || null,
    summary: cleanText(decisions?.summary, 600), noSignal: decisions?.noSignal === true,
    problems: checked.problems, accepted, refused: refused.map((r) => ({ kind: r.change?.kind ?? null, reason: r.reason })),
    tickets: issues.map((i) => i.title),
    rejudge: { compared: rejudge.compared, agreed: rejudge.agreed, disagreements: rejudge.disagreements.map(({ id, flip, apart }) => ({ id, flip, apart })) },
    ...(checked.verdict ? { verdict: checked.verdict } : {}),
  };
  if (!checked.problems.length) files[`social/learning/log/${week}.json`] = `${JSON.stringify(log, null, 2)}\n`;
  return { files, issues, log };
}

/** Owner veto reasons of the feedback ledger, word for word: the only quotes a lesson may carry. */
export function vetoReasonsFrom(rows) {
  return rows.filter((r) => r?.action === 'reject' && typeof r.reason === 'string' && r.reason.trim() && r.reason !== 'none given').map((r) => r.reason);
}

/** The Opus judge's scores of each blind piece, read from social/posted on main. */
export function opusScores(root, blind) {
  return Object.fromEntries((blind?.pieces ?? []).flatMap(({ id }) => {
    try {
      const scores = JSON.parse(readFileSync(path.join(root, 'social', 'posted', `${path.basename(id)}.json`), 'utf8'))?.critique?.judge?.scores;
      return scores ? [[id, scores]] : [];
    } catch {
      return [];
    }
  }));
}

function render(phase, result) {
  const { log } = result;
  const lines = [`## Thursday learning ${log.week}: ${phase === 'apply' ? 'applied' : 'report only, nothing written'}`, '', log.summary ?? '(no summary)', ''];
  if (log.problems.length) lines.push(`**Refused as a whole:** ${log.problems.join('; ')}`);
  for (const c of log.accepted) lines.push(`- accepted ${c.kind}: moves ${c.moves}, check on ${c.checkOn}`);
  for (const r of log.refused) lines.push(`- refused ${r.kind}: ${r.reason}`);
  lines.push(`- blind re-judge: ${log.rejudge.agreed} of ${log.rejudge.compared} agree with the Opus judge`);
  if (log.verdict) lines.push(`- verdict (${log.verdict.milestone}): ${log.verdict.channels.map((c) => `${c.channel} ${c.call}`).join(', ') || log.verdict.finding}; ${log.verdict.recommendations.length} recommendation(s), no switch moved`);
  for (const t of log.tickets) lines.push(`- ticket: ${t}`);
  return lines.join('\n');
}

function flag(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function fileIssues(issues, { repo, exec = execFileSync }) {
  for (const issue of issues) {
    const open = JSON.parse(exec('gh', ['issue', 'list', '--repo', repo, '--state', 'open', '--search', `"${issue.title}" in:title`, '--json', 'title'], { encoding: 'utf8' }) || '[]');
    if (open.some((i) => i.title === issue.title)) continue;
    exec('gh', ['issue', 'create', '--repo', repo, '--title', issue.title, '--body', issue.body], { encoding: 'utf8' });
  }
}

async function main(argv = process.argv.slice(2)) {
  const out = (line) => process.env.GITHUB_OUTPUT && writeFileSync(process.env.GITHUB_OUTPUT, `${line}\n`, { flag: 'a' });
  if (argv[0] === 'file-issues') {
    fileIssues(JSON.parse(readFileSync(flag(argv, 'file'), 'utf8')), { repo: process.env.GITHUB_REPOSITORY });
    return 0;
  }
  const nowMs = flag(argv, 'now') ? Date.parse(flag(argv, 'now')) : Date.now();
  const phase = phaseFor(nowMs, process.env.GITHUB_EVENT_NAME);
  let decisions;
  try {
    decisions = JSON.parse(readFileSync(flag(argv, 'decisions'), 'utf8'));
  } catch (err) {
    console.error(`::error::Fable left no readable decisions file (${String(err.message).split('\n')[0]}); nothing applied.`);
    return 1;
  }
  const blind = JSON.parse(readFileSync(flag(argv, 'blind'), 'utf8'));
  const { fetchLedgerRows } = await import('../weekly-scorecard.mjs');
  const result = plan({ decisions, blind, nowMs, opusById: opusScores(ROOT, blind), vetoReasons: vetoReasonsFrom(fetchLedgerRows(path.join(ROOT, 'social', 'feedback'))), runUrl: flag(argv, 'run-url') ?? '' });
  const summary = render(phase, result);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, { flag: 'a' });
  out(`phase=${phase}`);
  out(`week=${result.log.week}`);
  if (result.log.problems.length) {
    console.error('::error::The decisions file broke a bound as a whole; nothing applied.');
    return 1;
  }
  if (phase !== 'apply') return 0;
  for (const [file, text] of Object.entries(result.files)) {
    mkdirSync(path.dirname(path.join(ROOT, file)), { recursive: true });
    writeFileSync(path.join(ROOT, file), text);
  }
  mkdirSync(path.join(ROOT, '.scratch', 'thursday'), { recursive: true });
  writeFileSync(path.join(ROOT, '.scratch', 'thursday', 'issues.json'), JSON.stringify(result.issues));
  out(`issues=${result.issues.length}`);
  return 0;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/social/learning/apply.mjs')) {
  const { runMain } = await import('../../lib/cli.mjs');
  runMain(main, { name: 'thursday-apply' });
}
