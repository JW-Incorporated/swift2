// Guards `.github/workflows/routine-*.yml` — the scheduled-Action fleet that
// replaced the claude.ai Routines product (2026-09-05 migration, kanban
// t_876f9697 / t_123b1628; docs/audits/2026-09-05-claude-routines-relocation-assessment.md).
//
// WHY THIS EXISTS. The claude.ai fleet was policed by a weekly "Routine
// Auditor" session (docs/agents/routine-invariants.md) that crawled a live,
// paginated, account-bound API to check a handful of invariants — because
// nothing in this repo could see that class of drift. Once every routine is
// a file in `.github/workflows/`, the same invariants are checkable
// statically, deterministically, for free, on every PR, with zero LLM calls
// and zero account dependency. This script is that replacement: it retires
// the weekly Haiku crawl (docs/audits/2026-09-05-claude-routines-relocation-assessment.md
// § "Second question... Retire it and replace with a ~50-line test over the
// workflow files in CI") in favor of a CI gate.
//
// What it checks, mirroring routine-invariants.md's invariant #4 (`Task` in
// `allowed_tools` needs the charter to say why) plus the two new checks this
// migration's card asked for:
//
//   1. No `routine-*.yml` file has `Task` in its `allowed_tools` input
//      without a comment in the file justifying it. A routine's charter is
//      the prompt file it points at, but a Task grant is workflow-level
//      config, so the justification has to live in the workflow file
//      itself — otherwise a copy-pasted template silently inherits an
//      unjustified subagent-fan-out grant with nothing to catch it.
//   2. Every `routine-*.yml`'s cron cadence — reported as runs/week, so a
//      human or a future audit can eyeball the fleet's total scheduled
//      volume without hand-counting cron strings (the exact thing the old
//      Auditor's arithmetic did, T-17).
//   3. The file's `on.schedule.cron` value matches any cron-shaped pattern
//      quoted in its own header comment block. This is the same drift class
//      `docs/agents/runners.md` documents repeatedly for the claude.ai
//      fleet (a registered cadence silently diverging from what actually
//      runs) — catching it here means a workflow's own header can never
//      lie about its own schedule without failing CI.
//
//   4. No `allowed_tools` entry contains a space. `routine-template.yml`
//      interpolates the list UNQUOTED into `claude_args`, and claude-code-action
//      splits `claude_args` with shell-quote, so `Bash(gh issue comment:*)` arrives
//      as `Bash(gh`, `issue`, `comment:*)` and the scoped rule is silently never
//      enforced (Tree/Marjorie ask-response, runs 36828261914 / 36831500246). Use
//      the space-free scoped form, e.g. `Bash(gh:*)`.
//
//   5. A routine whose PROMPT file prescribes starting another workflow must
//      hand the agent a dispatch-capable token: `expose_dispatch_token: true`
//      paired with `checkout_token_secret: SOCIAL_POSTER_PAT`. claude-code-action
//      mints its own claude[bot] installation token, which carries no
//      `actions: write`, so a dispatch from the agent 403s no matter what the
//      caller's own `permissions:` block grants, and the default GITHUB_TOKEN
//      path exposes a nonempty but equally under-permissioned token (#4223).
//      The weekly review and the daily brief both told their agent to start the
//      build desk while silently lacking the pair, so BOTS-LOOP re-dispatches
//      403'd for weeks with nothing red (#7226).
//
// Deliberately NOT covered: `routine-template.yml` itself (the reusable
// callee, not a routine) and anything that isn't `routine-*.yml` — this is
// a workflow-file check, not a general CI auditor.
//
// Exports the pure pieces for scripts/check-routine-workflows.test.ts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readdirSync } from 'node:fs';
import { runMain } from './lib/cli.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const WORKFLOWS_DIR = '.github/workflows';
export const ROUTINE_GLOB_PREFIX = 'routine-';
export const TEMPLATE_FILE = 'routine-template.yml';
export const REQUIRED_CALLER_PERMISSIONS = { issues: 'write' };
export const DISPATCH_TOKEN_SECRET = 'SOCIAL_POSTER_PAT';
/** Prompt text that means "this agent starts another workflow". */
export const PROMPT_DISPATCH_RE = /dispatch-workflow\.mjs|gh workflow run/;

/** Repo-relative paths of every `routine-*.yml` file, excluding the template. */
export function listRoutineWorkflowFiles(dirents) {
  return dirents
    .filter(
      (f) =>
        f.startsWith(ROUTINE_GLOB_PREFIX) && f.endsWith('.yml') && f !== TEMPLATE_FILE,
    )
    .sort();
}

/** Extracts the `name:` value at the top level of the workflow. */
export function extractName(text) {
  const m = /^name:\s*(.+)\s*$/m.exec(text);
  return m ? m[1].trim() : null;
}

/** Extracts the first `cron: "..."` value (the `on.schedule.cron` entry). */
export function extractCron(text) {
  const m = /cron:\s*"([^"]+)"/.exec(text);
  return m ? m[1].trim() : null;
}

/** Extracts the `allowed_tools: "..."` input value as a comma-split list. */
export function extractAllowedTools(text) {
  const m = /allowed_tools:\s*"([^"]+)"/.exec(text);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Extracts the `prompt_file:` input value, or null. */
export function extractPromptFile(text) {
  const m = /^\s*prompt_file:\s*(\S+)\s*$/m.exec(text);
  return m ? m[1].trim() : null;
}

/**
 * Invariant 5: the `expose_dispatch_token: true` + `checkout_token_secret:
 * SOCIAL_POSTER_PAT` pair, as the caller actually passes it. Both are needed:
 * the flag alone on the default GITHUB_TOKEN path exposes a token with no
 * `actions: write`, which 403s exactly like the installation token it replaced.
 */
export function dispatchTokenInputs(text) {
  return {
    exposed: /^\s*expose_dispatch_token:\s*true\b/m.test(text),
    pat: new RegExp(`^\\s*checkout_token_secret:\\s*${DISPATCH_TOKEN_SECRET}\\b`, 'm').test(text),
  };
}

/** Extracts a top-level workflow permission, or `none` when it is absent. */
export function extractPermission(text, permission) {
  const permissions = /^permissions:\s*\n((?: {2}[^\n]*\n?)*)/m.exec(text)?.[1] ?? '';
  return new RegExp(`^ {2}${permission}:\\s*(\\w+)\\b`, 'm').exec(permissions)?.[1] ?? 'none';
}

/**
 * The file's header comment block: every leading line starting with `#`,
 * up to (not including) the first non-comment, non-blank line (normally
 * `name: ...`).
 */
export function extractHeaderComment(text) {
  const lines = text.split(/\r?\n/);
  const header = [];
  for (const line of lines) {
    if (line.startsWith('#')) {
      header.push(line);
      continue;
    }
    if (line.trim() === '') continue; // blank lines inside the header are fine
    break;
  }
  return header.join('\n');
}

/**
 * A routine with no schedule at all is legitimate only when it is fired per
 * event by another workflow (M5's chat routines, one run per founder
 * message) — and it must say "dispatch-only" in its header, so an
 * accidentally deleted `schedule:` still fails CI.
 */
export function isDispatchOnly(text) {
  return /^\s*workflow_dispatch:/m.test(text) && !/^\s*schedule:/m.test(text) && /dispatch-only/i.test(extractHeaderComment(text));
}

/**
 * Invariant 1: a `Task` grant must be justified by a comment somewhere in
 * the file that mentions `Task` alongside an explanatory word. This is
 * deliberately a loose text match (not tied to header position) because the
 * justification may reasonably sit next to the `allowed_tools:` line itself
 * rather than only in the header.
 */
export function taskJustification(text) {
  const re = /Task[^\n]*\b(deliberat\w*|invariant|charter|justif\w*)\b/i;
  const m = re.exec(text);
  return m ? m[0] : null;
}

/** Cron field helper: expands a comma-separated field into distinct values. */
function fieldValues(field) {
  if (field === '*') return null; // caller decides how to interpret "every"
  return field.split(',').map((v) => v.trim()).filter(Boolean);
}

/**
 * Approximate runs/week for a 5-field cron string (minute hour dom month
 * dow). Handles the shapes actually used in this fleet: a single or
 * comma-separated minute/hour (multiple fires per day) and a single,
 * comma-separated, or `*` day-of-week (which days it fires on). Does not
 * attempt full cron semantics (step values, ranges, dom+dow AND-vs-OR) —
 * those don't appear in this fleet's cadences today; a file that needs them
 * will fail loudly via `runsPerWeek` returning `null` rather than silently
 * misreporting a number.
 *
 * @param {string} cron
 * @returns {number | null}
 */
export function runsPerWeek(cron) {
  if (!cron) return null;
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minute, hour, dom, month, dow] = parts;
  if (
    /[/-]/.test(minute) ||
    /[/-]/.test(hour) ||
    /[/-]/.test(dow) ||
    /[/-]/.test(dom) ||
    /[/-]/.test(month)
  ) {
    return null; // step/range syntax — not attempting full cron semantics
  }
  if (dom !== '*') return null; // day-of-month cadences not modeled here
  if (month !== '*') return null; // month-restricted cadences not modeled here
  const minuteVals = fieldValues(minute) || ['*'];
  const hourVals = fieldValues(hour) || ['*'];
  const runsPerDay = (minuteVals.length || 1) * (hourVals.length || 1);
  const dowVals = fieldValues(dow);
  const daysPerWeek = dowVals === null ? 7 : dowVals.length;
  return runsPerDay * daysPerWeek;
}

/** Every cron-shaped substring (`m h * * d`) quoted anywhere in a header comment. */
export function cronsInHeader(header) {
  const re = /(\d{1,2}(?:,\d{1,2})*)\s+(\d{1,2}(?:,\d{1,2})*)\s+(\*|\d{1,2})\s+(\*|\d{1,2})\s+(\*|\d(?:,\d)*)/g;
  return [...header.matchAll(re)].map((m) => m[0]);
}

/**
 * The whole check, as a pure function over injected file contents so tests
 * can drive it without touching the repo. Returns `{ problems, report }` —
 * `problems` empty means pass; `report` is the per-file cadence-sum lines
 * this always prints (even on failure), per T-17's "state the number, not
 * just pass/fail" precedent.
 *
 * @param {Record<string, string>} files  repo-relative path -> file contents,
 *   for every `routine-*.yml` file (excluding the template)
 * @param {Record<string, string>} prompts  repo-relative path -> file contents,
 *   for every prompt file a routine's `prompt_file:` input points at. Empty
 *   (the default) skips invariant 5 for callers that cannot read prompts.
 */
export function checkRoutineWorkflows(files, prompts = {}) {
  const problems = [];
  const report = [];
  let totalRunsPerWeek = 0;
  let unmodeled = 0;

  for (const path of Object.keys(files).sort()) {
    const text = files[path];
    const name = extractName(text);
    const cron = extractCron(text);
    const tools = extractAllowedTools(text);
    const header = extractHeaderComment(text);

    if (!name) problems.push(`${path}: no top-level \`name:\` found.`);
    if (text.includes(`uses: ./.github/workflows/${TEMPLATE_FILE}`)) {
      for (const [permission, required] of Object.entries(REQUIRED_CALLER_PERMISSIONS)) {
        const actual = extractPermission(text, permission);
        if (actual !== required) {
          problems.push(
            `${path}: caller grants \`${permission}: ${actual}\`, but ${TEMPLATE_FILE} requires \`${permission}: ${required}\`.`,
          );
        }
      }
    }
    const dispatchOnly = !cron && isDispatchOnly(text);
    if (!cron && !dispatchOnly) {
      problems.push(
        `${path}: no \`on.schedule.cron\` value found — every routine must be scheduled ` +
          '(or be `workflow_dispatch`-only and say "dispatch-only" in its header comment).',
      );
    }

    // ── 1. Task justification ─────────────────────────────────────────────
    if (tools.includes('Task') && !taskJustification(text)) {
      problems.push(
        `${path}: \`allowed_tools\` includes \`Task\` with no justifying comment in the file. ` +
          'routine-invariants.md invariant #4: `Task` is subagent fan-out — one scheduled run ' +
          'silently becomes several. Add a comment explaining why (e.g. "Task is in ' +
          'allowed_tools deliberately... invariant #4 allows Task when the charter says why").',
      );
    }

    // ── 5. A prompt that dispatches needs a dispatch-capable token ────
    const promptFile = extractPromptFile(text);
    const prompt = promptFile ? prompts[promptFile] : undefined;
    if (prompt !== undefined && PROMPT_DISPATCH_RE.test(prompt)) {
      const { exposed, pat } = dispatchTokenInputs(text);
      if (!exposed || !pat) {
        const missing = [
          !exposed ? '`expose_dispatch_token: true`' : null,
          !pat ? `\`checkout_token_secret: ${DISPATCH_TOKEN_SECRET}\`` : null,
        ].filter(Boolean);
        problems.push(
          `${path}: its prompt (${promptFile}) tells the agent to start another workflow, but the ` +
            `caller is missing ${missing.join(' and ')}. claude-code-action's claude[bot] token has ` +
            'no `actions: write`, so the dispatch 403s silently and the prescribed step never runs ' +
            '(#4223, #7226). Dispatch with `node scripts/ops/dispatch-workflow.mjs <wf>.yml`.',
        );
      }
    }

    // ── 4. No allowed_tools entry containing a space ──────────────────────
    for (const tool of tools.filter((t) => /\s/.test(t))) {
      problems.push(
        `${path}: \`allowed_tools\` entry \`${tool}\` contains a space. The template passes the list ` +
          'unquoted into claude_args, so the entry is split into separate tokens and the scoped ' +
          'rule is silently not enforced. Use a space-free form such as `Bash(gh:*)`.',
      );
    }

    // ── 2. Cadence sum (always reported, never itself a failure) ──────────
    const perWeek = cron ? runsPerWeek(cron) : null;
    if (dispatchOnly) {
      report.push(`${path}: dispatch-only → 0 scheduled run(s)/week${name ? ` (${name})` : ''}.`);
    } else if (perWeek === null) {
      unmodeled += 1;
      report.push(`${path}: cron \`${cron ?? '(missing)'}\` — cadence not modeled by this checker.`);
    } else {
      totalRunsPerWeek += perWeek;
      report.push(`${path}: cron \`${cron}\` → ${perWeek} run(s)/week${name ? ` (${name})` : ''}.`);
    }

    // ── 3. Header comment cron must match the real cron ───────────────────
    if (cron) {
      for (const quoted of cronsInHeader(header)) {
        if (quoted !== cron) {
          problems.push(
            `${path}: header comment quotes cron \`${quoted}\`, but \`on.schedule.cron\` is ` +
              `\`${cron}\` — the file's own header disagrees with what it actually runs.`,
          );
        }
      }
    }
  }

  report.push(
    `Fleet total: ${totalRunsPerWeek} modeled run(s)/week across ${Object.keys(files).length} routine file(s)` +
      (unmodeled ? ` (${unmodeled} file(s) not modeled — see above)` : '') +
      '.',
  );

  return { problems, report };
}

function main() {
  const dir = join(ROOT, WORKFLOWS_DIR);
  const dirents = readdirSync(dir);
  const routineFiles = listRoutineWorkflowFiles(dirents);

  const files = {};
  for (const f of routineFiles) {
    files[`${WORKFLOWS_DIR}/${f}`] = readFileSync(join(dir, f), 'utf8');
  }

  // Invariant 5 needs each routine's prompt text. A prompt_file that does not
  // exist is already a hard error in routine-template.yml's own load step, so it
  // is skipped here rather than double-reported.
  const prompts = {};
  for (const text of Object.values(files)) {
    const promptFile = extractPromptFile(text);
    if (!promptFile || prompts[promptFile] !== undefined) continue;
    try {
      prompts[promptFile] = readFileSync(join(ROOT, promptFile), 'utf8');
    } catch {
      /* missing prompt_file: routine-template.yml fails the run on it */
    }
  }

  const { problems, report } = checkRoutineWorkflows(files, prompts);

  for (const line of report) console.log(line);

  if (problems.length) {
    console.error(`\n✗ ${problems.length} routine-workflow problem(s):\n`);
    for (const p of problems) console.error(`  • ${p}`);
    console.error(
      '\nThis check replaces the retired claude.ai Routine Auditor (weekly Haiku\n' +
        'session over a live API) with a deterministic, zero-LLM test over the\n' +
        'workflow files themselves — see docs/audits/2026-09-05-claude-routines-\n' +
        'relocation-assessment.md.\n',
    );
    return 1;
  }
  console.log(`\n✓ all ${routineFiles.length} routine workflow file(s) satisfy the invariants.`);
}

if (
  process.argv[1] &&
  process.argv[1].split('\\').join('/').endsWith('scripts/check-routine-workflows.mjs')
) {
  runMain(main, { name: 'check-routine-workflows' });
}
