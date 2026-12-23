// Judge pass-rate watchdog. Deterministic, zero-AI, read-only.
//
// From 2026-12-17 to 12-21 the independent judge and its peer review held back most of what was drafted and
// one draft cleared; a person found that by reading PRs four days later. A held draft's PR is closed unmerged,
// so main never shows it, and every single hold looks reasonable on its own. This counts them: the judge's
// final verdict on each of the newest SAMPLE drafts (one queue file = one draft), read from the comments the
// judge leaves on tree/draft PRs (scripts/social/lib/judge-verdict.mjs: the marker, or the prose of older
// comments). It alarms when fewer than PASS_MIN of them passed, and says which checks held the rest, so the
// reader sees at once whether the drafts got worse or the judge did.
//
// PASS_MIN is 60% of SAMPLE = 12, set from the record (every judge comment from 2026-11-25 to 12-22, 108 drafts).
// Per week the judge passed 72%, 87%, 71% and then 61% of drafts. Over the newest 12 drafts the rate was under 60%
// on 12-02 and 12-03 (the two refused dailies the same-day rescue was built for) and from 12-15 to 12-17 and on
// 12-19 (low: 33% on 12-16), and between 67% and 100% on every other day. So this would have alarmed on both
// incidents, days before the second was noticed, and stayed quiet in between.
// A draft the judge could not score at all counts as not passed: a judge that errors holds just as surely.
// Under MIN_SAMPLE judged drafts in WINDOW_DAYS it says nothing: a quiet week is the silence alarm's business
// (check-social-silence.mjs), not this one's.
//
// Usage: node scripts/watchdog/check-judge-pass-rate.mjs [--alert-body <file>]
// Exit: 0 = healthy or too few drafts to say (caller closes the alert), 1 = too few pass (caller opens it),
//       2 = the check itself broke (caller changes nothing).
// Env: GH_TOKEN, REPO or GITHUB_REPOSITORY.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { finalVerdicts } from '../social/lib/judge-verdict.mjs';

export const SAMPLE = 12;
export const MIN_SAMPLE = 6;
export const PASS_MIN = 0.6;
export const WINDOW_DAYS = 14;
/** Alert titles; each needs a row in scripts/marjorie/lib/alert-router.mjs (the test fails without one). */
export const TITLES = {
  low: 'Watchdog: the social judge passes fewer than 60% of drafts',
  self: 'Watchdog: the judge pass-rate check itself fails',
};
const JUDGE_AUTHOR = 'github-actions[bot]';
const DRAFT_REF = /^tree\/draft\//;
const DAY_MS = 86_400_000;

const ghApi = (path) => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024 }));

/**
 * The judge's final verdict on every draft of one PR, `[{ pr, file, ok, holds, why }]`. Only the judge's own comments
 * count: the repo is public. Shared with check-format-output.mjs, which asks for the PRs it has listed already.
 */
export function verdictsOfPr({ repo, number, api = ghApi }) {
  const comments = api(`repos/${repo}/issues/${number}/comments?per_page=100`);
  if (!Array.isArray(comments)) throw new Error(`the comments of PR #${number} gave no list`);
  const judged = comments.filter((c) => c?.user?.login === JUDGE_AUTHOR).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map((c) => c.body);
  return Object.entries(finalVerdicts(judged)).map(([file, v]) => ({ pr: number, file, ok: v.ok === true, holds: v.holds ?? [], why: v.why ?? '' }));
}

/**
 * `[{ pr, file, at, ok, holds, why }]`, newest PR first: the judge's final verdict on every draft of every tree/draft
 * PR opened in the window, open or closed. Only the judge's own comments count: the repo is public.
 */
export function readVerdicts({ repo, now = Date.now(), api = ghApi }) {
  const since = new Date(now - WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10);
  const found = api(`search/issues?q=${encodeURIComponent(`repo:${repo} is:pr head:tree/draft created:>=${since}`)}&sort=created&order=desc&per_page=100`);
  if (!Array.isArray(found?.items)) throw new Error('the search for draft PRs gave no list');
  const out = [];
  for (const issue of found.items) {
    const pull = api(`repos/${repo}/pulls/${issue.number}`);
    if (!DRAFT_REF.test(pull?.head?.ref ?? '')) continue;
    for (const { pr, file, ...verdict } of verdictsOfPr({ repo, number: issue.number, api })) out.push({ pr, file, at: issue.created_at, ...verdict });
  }
  return out;
}

/** The check a hold code belongs to: `onVoice 3` -> `onVoice`, `peer:engaging` -> `peer review: engaging`. */
export const checkOf = (hold) => (hold.startsWith('peer:') ? `peer review: ${hold.slice(5)}` : hold === 'not-judged' ? 'the judge could not score it' : hold === 'unexplained' ? 'held with no recorded reason (a fault in the judge: fix it first)' : hold.split(' ')[0]);

/** `{ exitCode, line, body, rate, sample }` over the newest SAMPLE verdicts. */
export function evaluate(verdicts, { repo = '' } = {}) {
  const sample = verdicts.slice(0, SAMPLE);
  const passed = sample.filter((v) => v.ok).length;
  if (sample.length < MIN_SAMPLE) {
    const line = `judge-pass-rate: only ${sample.length} judged draft(s) in ${WINDOW_DAYS} days, under ${MIN_SAMPLE}: too few to say.`;
    return { exitCode: 0, line, body: `${line}\n`, rate: null, sample: sample.length };
  }
  const rate = passed / sample.length;
  const pct = Math.round(rate * 100);
  if (rate >= PASS_MIN) {
    const line = `judge-pass-rate: OK, ${passed} of the last ${sample.length} judged drafts passed (${pct}%, alarm under ${PASS_MIN * 100}%).`;
    return { exitCode: 0, line, body: `${line}\n`, rate, sample: sample.length };
  }
  const held = sample.filter((v) => !v.ok);
  const counts = new Map();
  for (const v of held) for (const check of new Set(v.holds.map(checkOf))) counts.set(check, (counts.get(check) ?? 0) + 1);
  const line = `judge-pass-rate: ALARM, ${passed} of the last ${sample.length} judged drafts passed (${pct}%, alarm under ${PASS_MIN * 100}%).`;
  const body = [
    `The independent social judge passed ${passed} of the last ${sample.length} drafts it judged (${pct}%). Under ${PASS_MIN * 100}% the account goes quiet within days.`,
    '',
    'What held the others back (a draft can fail more than one check):',
    ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([check, n]) => `- ${check}: ${n}`),
    '',
    'The held drafts, newest first:',
    ...held.map((v) => `- \`${v.file}\` in ${repo ? `https://github.com/${repo}/pull/${v.pr}` : `PR #${v.pr}`}: ${v.holds.join(', ')}${v.why ? `. ${v.why}` : ''}`),
    '',
    'Read the reasons before changing anything. Many drafts failing the same check for the same reason is a drafting fault: fix the prompt, the lessons file (`social/lessons.md`) or what the writer is given. Holds that contradict the format itself, a duplicate of something that never posted, or "could not score it" are judge faults: fix the judge, and re-run its calibration (`social-draft-judge.yml` with `calibrate_models`). Never lower the bar to clear this alarm.',
    '',
  ].join('\n');
  return { exitCode: 1, line, body, rate, sample: sample.length };
}

function main() {
  const index = process.argv.indexOf('--alert-body');
  const repo = process.env.REPO || process.env.GITHUB_REPOSITORY || '';
  try {
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('REPO is not set');
    const result = evaluate(readVerdicts({ repo }), { repo });
    console.log(result.line);
    if (index !== -1) writeFileSync(process.argv[index + 1], result.body);
    return result.exitCode;
  } catch (error) {
    console.error(`✗ judge-pass-rate check could not run: ${String(error?.message ?? error).split('\n')[0]}`);
    return 2;
  }
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'check-judge-pass-rate.mjs') runMain(main, { name: 'check-judge-pass-rate' });
