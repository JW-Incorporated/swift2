// Every workflow file must parse as strict YAML and have a workflow's shape.
// 2026-12-22: #7981 and #7982 each added `allowed_bots:` to the same `with:` map of
// routine-tree-weekly-plan.yml. Each was green alone; merged together the key was there twice.
// GitHub refuses such a file (the workflow cannot start at all) and main went red. This sweep
// names the file and the line, for every workflow and every local action.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseDocument } from 'yaml';

const root = path.join(__dirname, '../..');
const workflowsDir = path.join(root, '.github/workflows');
const actionsDir = path.join(root, '.github/actions');

/** Parse errors and warnings of one YAML text, as `line N: message` strings. Duplicate map keys are errors. */
export function yamlFaults(text: string): string[] {
  const doc = parseDocument(text, { uniqueKeys: true, strict: true, prettyErrors: true });
  return [...doc.errors, ...doc.warnings].map((e) => `line ${e.linePos?.[0]?.line ?? '?'}: ${e.message.split('\n')[0]}`);
}

type Step = { uses?: unknown; run?: unknown };
type Job = { 'runs-on'?: unknown; uses?: unknown; steps?: Step[]; needs?: string | string[] };

/** What GitHub needs before it will start a workflow at all. Not a full schema: the faults that stop every run. */
export function workflowFaults(text: string): string[] {
  const faults = yamlFaults(text);
  if (faults.length) return faults;
  const wf = parseDocument(text).toJS() as { on?: unknown; jobs?: Record<string, Job> } | null;
  if (!wf || typeof wf !== 'object') return ['not a YAML map'];
  if (wf.on === undefined || wf.on === null) faults.push('no `on:` trigger');
  const jobs = wf.jobs && typeof wf.jobs === 'object' ? wf.jobs : {};
  if (Object.keys(jobs).length === 0) faults.push('no jobs');
  for (const [name, job] of Object.entries(jobs)) {
    if (!job || typeof job !== 'object') {
      faults.push(`job ${name}: not a map`);
      continue;
    }
    const reusable = typeof job.uses === 'string';
    if (!reusable && job['runs-on'] === undefined) faults.push(`job ${name}: neither runs-on nor uses`);
    if (reusable && job.steps !== undefined) faults.push(`job ${name}: a job that calls a workflow cannot have steps`);
    if (!reusable && !(Array.isArray(job.steps) && job.steps.length > 0)) faults.push(`job ${name}: no steps`);
    for (const [i, step] of (Array.isArray(job.steps) ? job.steps : []).entries()) {
      const kinds = [step?.uses, step?.run].filter((v) => v !== undefined).length;
      if (kinds !== 1) faults.push(`job ${name} step ${i + 1}: needs exactly one of uses or run`);
    }
    for (const need of [job.needs ?? []].flat()) {
      if (!(need in jobs)) faults.push(`job ${name}: needs unknown job ${need}`);
    }
  }
  return faults;
}

const yamlFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return yamlFiles(full);
    return /\.ya?ml$/.test(name) ? [full] : [];
  });

describe('the check itself', () => {
  const good = 'on: push\njobs:\n  a:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo hi\n';
  it('passes a minimal workflow', () => {
    expect(workflowFaults(good)).toEqual([]);
  });
  it('catches the 2026-12-22 fault: one key twice in a `with:` map', () => {
    const twice = 'on: push\njobs:\n  a:\n    uses: ./.github/workflows/t.yml\n    with:\n      allowed_bots: github-actions\n      model: x\n      allowed_bots: github-actions\n';
    expect(workflowFaults(twice)).toEqual([expect.stringMatching(/^line 8: Map keys must be unique/)]);
  });
  it('catches a job that cannot run, and a needs that points nowhere', () => {
    expect(workflowFaults('on: push\njobs:\n  a:\n    steps:\n      - run: echo hi\n')).toEqual(['job a: neither runs-on nor uses']);
    expect(workflowFaults(good.replace('    runs-on', '    needs: b\n    runs-on'))).toEqual(['job a: needs unknown job b']);
    expect(workflowFaults('on: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - name: nothing\n')).toEqual(['job a step 1: needs exactly one of uses or run']);
  });
});

describe('every workflow file loads', () => {
  const files = yamlFiles(workflowsDir);
  it('finds the workflows', () => {
    expect(files.length).toBeGreaterThan(100);
  });
  it('has no YAML fault and no missing part in any of them', () => {
    const faults = files.flatMap((f) => workflowFaults(readFileSync(f, 'utf8')).map((m) => `${path.basename(f)}: ${m}`));
    expect(faults).toEqual([]);
  });
});

describe('every local action file is strict YAML', () => {
  it('has no duplicate key or parse fault', () => {
    const faults = yamlFiles(actionsDir).flatMap((f) => yamlFaults(readFileSync(f, 'utf8')).map((m) => `${path.relative(root, f)}: ${m}`));
    expect(faults).toEqual([]);
  });
});

// A job with a job-level `always()` cannot be cancelled. In a group that cancels superseded runs
// that is a trap: the old run keeps going, and the new one waits behind it. ci.yml's 10-minute
// build did so until 2026-12-22, which starved the `build` check on draft branches (PR #7964).
describe('a job that a newer run should cancel can be cancelled', () => {
  type Group = { 'cancel-in-progress'?: unknown } | string | undefined;
  type CJob = { if?: unknown; steps?: unknown[]; uses?: unknown; concurrency?: Group };
  const cancels = (group: Group) => typeof group === 'object' && group !== null && group['cancel-in-progress'] !== undefined && group['cancel-in-progress'] !== false;
  /** Jobs with `always()` in a cancelling group, except a short final gate (it must still report after a cancel). */
  const uncancellable = (text: string) => {
    const wf = parseDocument(text).toJS() as { concurrency?: Group; jobs?: Record<string, CJob> };
    return Object.entries(wf.jobs ?? {})
      .filter(([, job]) => /\balways\(\)/.test(String(job.if ?? '')) && cancels(job.concurrency ?? wf.concurrency))
      .filter(([, job]) => typeof job.uses === 'string' || (job.steps ?? []).length > 2)
      .map(([name]) => name);
  };

  it('catches the old ci.yml shape, and lets a one-step gate through', () => {
    const steps = (n: number) => Array.from({ length: n }, () => '      - run: echo').join('\n');
    const wf = (jobIf: string, n: number, cancel: string) => `on: pull_request\nconcurrency:\n  group: g\n  cancel-in-progress: ${cancel}\njobs:\n  work:\n    if: ${jobIf}\n    runs-on: ubuntu-latest\n    steps:\n${steps(n)}\n`;
    expect(uncancellable(wf('always() && true', 5, "${{ github.event_name == 'pull_request' }}"))).toEqual(['work']);
    expect(uncancellable(wf('always()', 5, 'true'))).toEqual(['work']);
    expect(uncancellable(wf('"!cancelled() && true"', 5, 'true'))).toEqual([]);
    expect(uncancellable(wf('always()', 1, 'true'))).toEqual([]);
    expect(uncancellable(wf('always()', 5, 'false'))).toEqual([]);
  });

  it('holds for every workflow', () => {
    const bad = readdirSync(workflowsDir)
      .filter((f) => /\.ya?ml$/.test(f))
      .flatMap((file) => uncancellable(readFileSync(path.join(workflowsDir, file), 'utf8')).map((job) => `${file} job ${job}: use !cancelled() in place of always()`));
    expect(bad).toEqual([]);
  });
});
