// The judge's verdict on every draft of a run, as one machine-readable line in the PR comment it already posts.
//
// WHY. A held draft's PR is closed unmerged, so nothing about it ever reaches main: the only lasting record of what
// the judge decided, and why, is the comment on the PR. That comment was prose. Nothing could count verdicts, so
// "the reviewer is rejecting most drafts" (2026-12-17 to 12-21: one draft cleared in four days) was found by a
// person reading PRs, not by an alarm. `verdictMarker` writes the verdict as data next to the prose;
// scripts/watchdog/check-judge-pass-rate.mjs reads it back and alarms when too few drafts pass.
//
// A hold always carries its reasons, and judge-verdict.test.ts fails when one of the judge's checks stops giving
// them. A hold that no score and no peer check explains is still written, as `unexplained` with what the gate said:
// the judge run must not die on it, and the alarm counts it under its own name. The comment is public, like the prose
// beside it: codes and the judge's own short reasons only.
// Node's own modules and the rubric only, so the judge CLI and the watchdog share it.
import { existsSync, readFileSync } from 'node:fs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, checkJudge } from './judge-rubric.mjs';
import { failedPeerChecks } from './peer-review.mjs';
import { strictReview } from './reel-item.mjs';

export const VERDICT_VERSION = 1;
const MARK = 'social-judge-verdict';
const WHY_MAX = 200;
/** Words a model wrote, made safe to print in the PR comment: one line, no HTML comment, no code span, at most `max` long. */
export const oneLine = (text, max = WHY_MAX) => {
  // "--" would end the HTML comment the marker sits in, and a backtick would break the summary's code spans.
  const s = String(text ?? '').replace(/-{2,}/g, '-').replace(/[`<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/**
 * `{ file, ok, holds, why }` for one draft of a judge run, or null for a draft this pass did not judge again
 * (its earlier verdict stands). `holds` are codes: `<dimension> <score>` for a score under the bar,
 * `peer:<check>` for a failed peer check, `not-judged` when the judge could not score it at all, `unexplained`
 * when the gate refuses the record and none of those says why.
 * `reasons` = the judge's written reason per dimension (never committed, so it has to come from this run).
 */
export function verdictOf(file, outcome, judged, reasons = {}) {
  if (outcome?.status === 'skipped') return null;
  if (outcome?.status !== 'ok') return { file, ok: false, holds: ['not-judged'], why: oneLine(outcome?.reason || 'the judge gave no verdict') };
  const judge = judged?.critique?.judge ?? {};
  const low = JUDGE_DIMENSIONS.filter((d) => !(judge.scores?.[d] >= JUDGE_MIN_SCORE));
  // A peer check that fails only because a judge score is low ("judge onVoice 3/5") is that score again, not a second hold.
  const peer = failedPeerChecks(judge, { strict: strictReview(judged) }).filter((p) => !low.includes(/^judge (\w+) /.exec(p.why)?.[1]));
  const holds = [...low.map((d) => `${d} ${judge.scores?.[d]}`), ...peer.map((p) => `peer:${p.check}`)];
  const gate = checkJudge(judged, { required: true, requireReview: true }); // the same test as the run's all_pass
  const ok = gate.length === 0;
  const why = oneLine([...low.map((d) => `${d}: ${reasons[d] || 'no reason given'}`), ...peer.map((p) => `${p.check}: ${p.why}`)].join(' | '));
  // A hold nobody can explain must not vanish, and must not stop the judge run either: it is written under its own name.
  if (!ok && holds.length === 0) return { file, ok, holds: ['unexplained'], why: oneLine(gate.join(' | ')) || 'held, and no check says why' };
  return { file, ok, holds, why: ok ? '' : why };
}

/**
 * The marker line for one judge pass. It is the last line of the pass's summary and holds every draft of the run:
 * a draft this pass did not judge again comes with its earlier verdict (`carriedVerdicts`), so that a reader needs
 * only the last marker of a comment.
 */
export function verdictMarker(pass, verdicts) {
  const files = Object.fromEntries(verdicts.filter(Boolean).map(({ file, ok, holds, why }) => [file, ok ? { ok } : { ok, holds, why }]));
  return `<!-- ${MARK} v${VERDICT_VERSION}: ${JSON.stringify({ pass: Number(pass) || 1, files })} -->`;
}

/**
 * The verdicts of an earlier pass of the same run, by file, read from the summary that pass wrote (`--carry`).
 * `{}` when there is none.
 */
export function carriedVerdicts(summaryFile) {
  if (!summaryFile || !existsSync(summaryFile)) return {};
  const last = parseVerdictMarkers(readFileSync(summaryFile, 'utf8')).at(-1);
  return Object.fromEntries(Object.entries(last?.files ?? {}).map(([file, v]) => [file, { file, ok: v.ok === true, holds: v.holds ?? [], why: v.why ?? '' }]));
}

/**
 * Every marker in a comment body, in order: `[{ pass, files }]`. A marker is a whole line, so words quoted inside a
 * reason are never taken for one. A marker that cannot be read is skipped.
 */
export function parseVerdictMarkers(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(new RegExp(`^<!-- ${MARK} v${VERDICT_VERSION}: (\\{.*\\}) -->[ \\t]*\\r?$`, 'gm'))) {
    try {
      const data = JSON.parse(m[1]);
      if (data && typeof data.files === 'object' && data.files !== null) out.push({ pass: Number(data.pass) || 1, files: data.files });
    } catch {
      // not ours, or cut off: the prose reader below still has the summary
    }
  }
  return out;
}

/**
 * The same verdicts read from the prose of a judge summary, for comments from before the marker existed:
 * `- \`file\`: onVoice 4, …`, then optional `- below 4 — …` and `- peer review: …` lines. "already judged" is skipped.
 */
export function parseSummaryProse(text) {
  const files = {};
  let file = null;
  for (const line of String(text ?? '').split('\n')) {
    const head = /^- `([^`]+)`: (.*)$/.exec(line);
    if (head) {
      file = null;
      if (/^already judged/.test(head[2])) continue;
      file = head[1];
      const not = /^NOT judged \((.*)\)$/.exec(head[2]);
      const scores = [...head[2].matchAll(/(\w+) (\d)(?:,|$)/g)].filter(([, d]) => JUDGE_DIMENSIONS.includes(d));
      if (not) files[file] = { ok: false, holds: ['not-judged'], why: oneLine(not[1]) };
      else if (scores.length === JUDGE_DIMENSIONS.length) {
        const low = scores.filter(([, , s]) => Number(s) < JUDGE_MIN_SCORE).map(([, d, s]) => `${d} ${s}`);
        files[file] = low.length ? { ok: false, holds: low, why: '' } : { ok: true };
      } else file = null;
      continue;
    }
    if (!file || !files[file]) continue;
    const below = /^\s+- below 4 — (.*)$/.exec(line);
    const held = /^\s+- peer review: held back: (\w+), (.*)$/.exec(line);
    if (below) files[file].why = oneLine([files[file].why, below[1]].filter(Boolean).join(' | '));
    if (held) files[file] = { ok: false, holds: [...(files[file].holds ?? []), `peer:${held[1]}`], why: oneLine([files[file].why, `${held[1]}: ${held[2]}`].filter(Boolean).join(' | ')) };
  }
  return files;
}

/**
 * The final verdict per file over a PR's judge comments, oldest first: a later run replaces an earlier one. Of a
 * comment only the LAST marker is read: it is the newest pass and holds every draft of the run.
 */
export function finalVerdicts(comments) {
  const files = {};
  for (const body of comments) {
    const last = parseVerdictMarkers(body).at(-1);
    if (last) Object.assign(files, last.files);
    else for (const part of String(body ?? '').split(/^## /m)) if (/^Independent social judge/.test(part)) Object.assign(files, parseSummaryProse(part));
  }
  return files;
}
