// Test-only: runs the WHOLE `post` job of social-poster.yml on the throwaway repos
// of rolling-sandbox.ts. Every `run:` body, `if:` and `env:` is read from the
// workflow file. Checkout is a shallow clone, as on the runner. The scripts that
// post, look at pictures, hold a token or send mail are stubs, and so is `gh`.
import { spawnSync } from 'node:child_process';
import { appendFileSync, chmodSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';
import { ROOT } from '../../lib/generated-content.mjs';
import { GH_STUB, git, sandbox, wf } from './rolling-sandbox';
import { REEL_BYTES } from './reel-test-item.ts';

type Step = { name?: string; id?: string; if?: string; uses?: string; run?: string; env?: Record<string, string>; 'continue-on-error'?: boolean };
type Job = { env: Record<string, string>; jobs: { post: { steps: Step[] } } };
/** What the stub poster does: files written (text) or removed (null), then the real reel lane with a scripted platform. */
export type Plan = {
  files?: Record<string, string | null>;
  reel?: { publish: 'ok' | 'refused' | 'unclear' | 'killed'; settle?: 'live' | 'absent' };
  exit?: number;
  cancelled?: boolean;
  alertsBreak?: boolean;
};

const REAL = ['scripts/social/rolling-view.mjs', 'scripts/social/lib/rolling-view.mjs', 'scripts/lib/cli.mjs'];
const at = (file: string) => JSON.stringify(pathToFileURL(path.join(ROOT, file)).href);
const STUBS: Record<string, string> = {
  'scripts/social/guard-image-reuse.mjs': '',
  'scripts/social/freeze-reader.mjs': '',
  // Only an older workflow calls this one directly (POSTER_BASE_WORKFLOW).
  'scripts/watchdog/upsert-alert.sh': '#!/usr/bin/env bash\necho "alert $2" >> "$GH_STUB_LOG"\n',
  'scripts/watchdog/freeze-read-alert.mjs': `
import fs from 'node:fs';
if (JSON.parse(fs.readFileSync(process.env.STUB_PLAN, 'utf8')).alertsBreak) process.exit(1);
`,
  'scripts/watchdog/post-failure-alert.mjs': `
import fs from 'node:fs';
if (JSON.parse(fs.readFileSync(process.env.STUB_PLAN, 'utf8')).alertsBreak) throw new Error('broken');
if (process.env.POST_OUTCOME === 'failure') fs.appendFileSync(process.env.GH_STUB_LOG, 'alert Watchdog: a social post permanently failed\\n');
`,
  'scripts/social/post-queue.mjs': `
import fs from 'node:fs';
const plan = JSON.parse(fs.readFileSync(process.env.STUB_PLAN, 'utf8'));
for (const [file, text] of Object.entries(plan.files ?? {})) text === null ? fs.rmSync(file) : fs.writeFileSync(file, text);
fs.writeFileSync(process.env.SOCIAL_POSTER_REPORT, 'report of this run');
let failed = false;
if (plan.reel) {
  const { runReelLane } = await import(${at('scripts/social/lib/reel-lane.mjs')});
  const { mergeParams } = await import(${at('scripts/social/lib/strategy-params.mjs')});
  globalThis.fetch = async () => new Response(Buffer.from('${REEL_BYTES.toString('base64')}', 'base64'));
  const live = { state: 'live', id: 'ig-1', url: 'https://ig/1' };
  const instagram = {
    missing: () => [], find: async () => ({ state: 'absent' }), prepare: async () => ({ containerId: 'c1' }),
    settle: async () => (plan.reel.settle === 'live' ? live : { state: plan.reel.settle ?? 'unknown', reason: 'no answer' }),
    publish: async () => {
      fs.appendFileSync(process.env.GH_STUB_LOG, 'PUBLISH reel\\n');
      if (plan.reel.publish === 'killed') process.exit(137);
      if (plan.reel.publish !== 'ok') throw Object.assign(new Error('no'), { ambiguous: plan.reel.publish === 'unclear' });
      return live;
    },
  };
  const queued = fs.readdirSync('social/queue').filter((f) => f.startsWith('twelve')).map((f) => ({ full: 'social/queue/' + f, data: JSON.parse(fs.readFileSync('social/queue/' + f, 'utf8')) }));
  const outcomes = [];
  const now = new Date(plan.now);
  await runReelLane({ root: '.', queued, now, env: { SOCIAL_VIDEO_ENABLED: 'true' }, params: mergeParams({ media: { allowedKinds: ['photo', 'reel'] } }), outcomes, adapters: { instagram }, isFrozen: async () => false, clock: () => now.getTime(), log: () => {} });
  failed = outcomes.some((o) => o.kind === 'failed');
}
process.exit(plan.exit ?? (failed ? 1 : 0));
`,
};

export function posterJob(workflow = wf) {
  const { env: jobEnv, jobs } = yaml.load(workflow) as Job;
  const s = sandbox();
  const temp = path.join(s.dir, 'runner-temp');
  const log = path.join(s.dir, 'gh.log');
  let minutes = 0;
  s.advanceMain((repo) => {
    for (const file of REAL) cpSync(path.join(ROOT, file), path.join(repo, file));
    for (const [file, text] of Object.entries(STUBS)) {
      mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
      writeFileSync(path.join(repo, file), text);
      chmodSync(path.join(repo, file), 0o755);
    }
  });
  // social-ledger as it is today: a full tree, a record main does not have yet, no reel-state.
  const seed = s.checkout();
  writeFileSync(path.join(seed, 'social/posted/old.json'), '{"platform":"x","body":"old"}\n');
  git(seed, ['add', 'social']);
  git(seed, ['-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'ledger so far']);
  git(seed, ['push', '-q', 'origin', 'HEAD:social-ledger']);

  /** One run of the job. Throws on a \`uses:\` this runner does not know, so nothing is skipped silently. */
  function run(plan: Plan = {}) {
    const work = s.checkout();
    const planFile = path.join(s.dir, 'plan.json');
    const started = new Date(Date.now() + minutes * 60_000);
    minutes += 30;
    writeFileSync(planFile, JSON.stringify({ ...plan, now: started.toISOString() }));
    mkdirSync(temp, { recursive: true });
    const steps: Record<string, { outputs: Record<string, string>; outcome: string; conclusion: string }> = {};
    const context = (expr: string): string => {
      const [scope, ...rest] = expr.split('.');
      if (scope === 'secrets') return `secret-${rest[0]}`;
      if (scope === 'vars') return '';
      if (scope === 'env') return fileEnv[rest[0]] ?? jobEnv[rest[0]] ?? '';
      if (scope === 'runner') return temp.replace(/\\/g, '/');
      if (scope === 'github') return `github-${rest.join('-')}`;
      const step = steps[rest[0]];
      return (rest[1] === 'outputs' ? step?.outputs[rest[2]] : step?.[rest[1] as 'outcome']) ?? '';
    };
    const fileEnv: Record<string, string> = {};
    const fill = (text: unknown) => String(text).replace(/\$\{\{\s*([\w.]+)\s*\}\}/g, (_m, e: string) => context(e));
    let status = 'success';
    const wanted = (condition = 'success()') => {
      const always = /\b(always|failure|cancelled)\(\)/.test(condition);
      const js = condition.replace(/'[^']*'|\b(?:steps|vars|env|secrets|github)\.[\w.]+|always\(\)|success\(\)|[=!]=/g, (t) =>
        t[0] === "'" ? t : t === 'always()' ? 'true' : t === 'success()' ? String(status === 'success') : /^[=!]=$/.test(t) ? `${t}=` : JSON.stringify(context(t)));
      if (/[a-z_]+\(/i.test(js)) throw new Error(`this runner cannot read the condition: ${condition}`);
      return (always || status === 'success') && Boolean(new Function(`return (${js});`)());
    };
    const ran: { name: string; env: Record<string, string>; code: number; out: string }[] = [];

    for (const [i, step] of jobs.post.steps.entries()) {
      const name = step.name ?? step.uses ?? `step ${i}`;
      if (!wanted(step.if)) continue;
      if (step.uses) {
        if (!/^actions\/checkout@|setup-repo$/.test(step.uses)) throw new Error(`the job reached "${name}", which is not run here`);
        continue; // the clone above
      }
      const files = { GITHUB_OUTPUT: path.join(temp, `out-${i}`), GITHUB_ENV: path.join(temp, `env-${i}`) };
      for (const f of Object.values(files)) writeFileSync(f, '');
      const script = path.join(temp, `step-${i}.sh`);
      writeFileSync(script, `${GH_STUB}\n${fill(step.run)}`);
      const env = Object.fromEntries(Object.entries(step.env ?? {}).map(([k, v]) => [k, fill(v)]));
      const r = spawnSync('bash', ['-e', script.replace(/\\/g, '/')], {
        cwd: work, encoding: 'utf8', timeout: 60_000,
        env: { ...process.env, ...jobEnv, ...fileEnv, ...env, ...files, RUNNER_TEMP: temp.replace(/\\/g, '/'), GH_STUB_LOG: log, GH_STUB_PR: path.join(s.dir, 'gh-pr'), STUB_PLAN: planFile },
      });
      const pairs = (file: string) => Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
      Object.assign(fileEnv, pairs(files.GITHUB_ENV));
      const result = step.id === 'post' && plan.cancelled ? 'cancelled' : r.status === 0 ? 'success' : 'failure';
      if (step.id) steps[step.id] = { outputs: pairs(files.GITHUB_OUTPUT), outcome: result, conclusion: result };
      if (result !== 'success' && !step['continue-on-error']) status = result;
      ran.push({ name, env, code: r.status ?? -1, out: `${r.stdout}${r.stderr}` });
    }
    return { status, ran, work, names: ran.map((r) => r.name), out: ran.map((r) => r.out).join('\n') };
  }

  const refs = () => git(s.origin, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n');
  return {
    ...s,
    run,
    refs,
    note: (line: string) => appendFileSync(log, `${line}\n`),
    /** Every commit of a branch, newest first: its message without the time, and the files it changed. */
    history: (ref: string) =>
      git(s.origin, ['log', '--first-parent', '--diff-merges=first-parent', '--no-renames', '--name-status', '--format=%x00%s', ref]).split('\0').slice(1)
        .map((c) => c.replace(/\d{4}-\d\d-\d\dT[\d:]+Z/g, '<time>').split('\n').filter(Boolean).map((l) => l.replaceAll('\t', ' '))),
    /** The content of every commit of every branch (sorted: two commits of one second have no fixed order), for comparing two versions of the workflow. */
    fingerprint: () => Object.fromEntries(refs().map((ref) => [ref, git(s.origin, ['log', '--format=%T %s', ref]).replace(/\d{4}-\d\d-\d\dT[\d:]+Z/g, '<time>').split('\n').sort()])),
  };
}
