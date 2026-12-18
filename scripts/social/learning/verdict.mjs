// The verdict of a dated Thursday question (MILESTONES in ./bounds.mjs; docs/decisions.md
// 2026-12-18). On a milestone week Fable's file must carry a `verdict`; on any other
// week it must not. A verdict writes a report under social/learning/verdicts/ and, when
// it recommends moving effort, one issue of HUMAN-ACTIONS-ready recommendations. It
// never writes strategy-params, a switch, a channel or spend: a channel call is words
// on a page until the owner acts on it. Every line of the page starts with text written
// here, and every Fable string is one cleaned line (`cleanText`).
import { checkDecisions, cleanText, milestoneFor } from './bounds.mjs';

/** The channels a verdict speaks to. A call on one is advice, never a switch. */
export const VERDICT_CHANNELS = ['instagram', 'facebook', 'facebook-groups', 'x', 'tiktok', 'search'];
export const CALLS = ['keep', 'cut', 'double'];
/** The reel verdict's finding. `reach-almost-no-one` is the plan's trigger: effort moves to search and Facebook, by recommendation. */
export const FINDINGS = {
  'reach-almost-no-one': 'Reels reach almost no one anywhere: the account itself is the problem.',
  'reach-some': 'Reels reach some people: the account is not the whole problem.',
  'not-measured': 'Not measured well enough to say yet.',
};
export const MAX_RECOMMENDATIONS = 3;
export const VERDICTS_DIR = 'social/learning/verdicts';

const fail = (msg) => ({ verdict: null, problems: [msg] });

function checkRecommendation(r) {
  if (!r || typeof r !== 'object') return null;
  const title = cleanText(r.title, 120);
  const why = cleanText(r.why, 600);
  const workedIf = cleanText(r.workedIf, 300);
  const steps = Array.isArray(r.steps) && r.steps.length >= 1 && r.steps.length <= 5 ? r.steps.map((s) => cleanText(s, 200)) : null;
  if (!title || !why || !workedIf || !steps || steps.includes(null)) return null;
  return { title, why, steps, workedIf };
}

/** `{ verdict (cleaned) | null, problems }` for Fable's `verdict` on the week of `milestone` (null = no question this week). */
export function checkVerdict(raw, milestone) {
  if (!milestone) return raw === undefined ? { verdict: null, problems: [] } : fail('a verdict only on a milestone week (MILESTONES in bounds.mjs)');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail(`this week asks the ${milestone.id} question; the file needs a verdict`);
  if (raw.milestone !== milestone.id) return fail(`verdict.milestone must be ${JSON.stringify(milestone.id)}`);
  const answer = cleanText(raw.answer, 1200);
  if (!answer) return fail('verdict.answer must be text of at most 1200 characters');
  const out = { milestone: milestone.id, on: milestone.on, answer, channels: [], recommendations: [] };
  if (milestone.id === 'reel-verdict') {
    if (typeof raw.finding !== 'string' || !Object.hasOwn(FINDINGS, raw.finding)) return fail(`verdict.finding must be one of ${Object.keys(FINDINGS).join(', ')}`);
    out.finding = raw.finding;
  }
  const channels = raw.channels ?? [];
  if (!Array.isArray(channels)) return fail('verdict.channels must be a list');
  const seen = new Set();
  for (const c of channels) {
    if (!VERDICT_CHANNELS.includes(c?.channel) || seen.has(c.channel)) return fail(`verdict channel ${JSON.stringify(c?.channel)} is not one of ${VERDICT_CHANNELS.join(', ')}, once each`);
    if (!CALLS.includes(c.call)) return fail(`the call on ${c.channel} must be keep, cut or double`);
    const why = cleanText(c.why, 300);
    if (!why) return fail(`the call on ${c.channel} needs a why of at most 300 characters`);
    seen.add(c.channel);
    out.channels.push({ channel: c.channel, call: c.call, why });
  }
  if (milestone.id === 'eight-week-review' && seen.size !== VERDICT_CHANNELS.length) return fail(`the eight-week review calls every channel: ${VERDICT_CHANNELS.join(', ')}`);
  const recs = raw.recommendations ?? [];
  if (!Array.isArray(recs) || recs.length > MAX_RECOMMENDATIONS) return fail(`at most ${MAX_RECOMMENDATIONS} recommendations`);
  for (const r of recs) {
    const rec = checkRecommendation(r);
    if (!rec) return fail('a recommendation needs a title (120), why (600), 1 to 5 steps (200 each) and workedIf (300)');
    out.recommendations.push(rec);
  }
  return { verdict: out, problems: [] };
}

/** checkDecisions plus the dated question: a verdict that breaks its bounds refuses the whole file, like any other whole-file problem. */
export function checkWithVerdict(raw, ctx) {
  const checked = checkDecisions(raw, ctx);
  const milestone = milestoneFor(ctx.nowMs);
  const v = raw && typeof raw === 'object' && !Array.isArray(raw) ? checkVerdict(raw.verdict, milestone) : { verdict: null, problems: [] };
  if (!v.problems.length) return { ...checked, verdict: checked.problems.length ? null : v.verdict };
  return { accepted: [], refused: [], tickets: [], rejudge: [], problems: [...checked.problems, ...v.problems], verdict: null };
}

const cell = (s) => s.replace(/\|/g, '\\|');

function recommendationBlock(r, i) {
  return [`### ${i + 1}. ${r.title}`, '', `**Why:** ${r.why}`, '', '**Steps:**', '', ...r.steps.map((s, n) => `${n + 1}. ${s}`), '', `**Worked if:** ${r.workedIf}`, ''];
}

/** The plain-language page of a verdict, for the owner. */
export function renderVerdictPage(verdict, milestone, { week, date, runUrl = '' }) {
  const lines = [
    `# ${milestone.title} (${milestone.on})`, '',
    `Fable's Thursday review answered this on ${date} (week ${week})${runUrl ? `, [run](${runUrl})` : ''}. The code checked it against scripts/social/learning/verdict.mjs before it was written. This page changes nothing on its own: no switch, channel, account or spend moves until the owner acts on a recommendation.`, '',
    '## The question', '', `**Asked:** ${milestone.question}`, '',
    '## The answer', '', `**Fable:** ${verdict.answer}`, '',
  ];
  if (verdict.finding) lines.push(`**Finding:** ${FINDINGS[verdict.finding]}`, '');
  if (verdict.channels.length) {
    lines.push('## Each channel', '', '| Channel | Call | Why |', '|---|---|---|');
    for (const c of verdict.channels) lines.push(`| ${c.channel} | ${c.call} | ${cell(c.why)} |`);
    lines.push('');
  }
  lines.push('## What the owner would do', '');
  if (!verdict.recommendations.length) lines.push('Nothing: Fable recommends no change beyond its own weekly bounds.', '');
  verdict.recommendations.forEach((r, i) => lines.push(...recommendationBlock(r, i)));
  return `${lines.join('\n').trimEnd()}\n`;
}

/** `{ files, issues }` a checked verdict adds. One issue only when it recommends something. */
export function verdictOutputs(verdict, milestone, { week, date, runUrl = '' }) {
  if (!verdict) return { files: {}, issues: [] };
  const page = `${VERDICTS_DIR}/${milestone.on}-${milestone.id}.md`;
  const files = { [page]: renderVerdictPage(verdict, milestone, { week, date, runUrl }) };
  const issues = verdict.recommendations.length
    ? [{ title: `Thursday verdict: ${milestone.title} (${milestone.on})`, body: [`Fable's ${milestone.title.toLowerCase()} recommends moving effort beyond its weekly bounds. Nothing was switched. Each block is ready to copy into HUMAN-ACTIONS.md if it needs the owner's hands; otherwise the fleet can build it.`, '', 'Any link in this issue comes from Fable: check it before opening it.', '', `Page: ${page}`, '', ...verdict.recommendations.flatMap(recommendationBlock), runUrl ? `Run: ${runUrl}` : ''].join('\n').trimEnd() }]
    : [];
  return { files, issues };
}
