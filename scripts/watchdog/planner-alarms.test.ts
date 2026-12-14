// A check of a planner that cannot run says so: it opens an alert of its own and leaves the planner's alert alone.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';

const yml = readFileSync(path.resolve(__dirname, '../../.github/workflows/watchdog.yml'), 'utf8').replace(/\r\n/g, '\n');

describe.each([['reel', 'Reel planner alarm'], ['format', 'Format planner alarm']])('the alarm of the %s planner', (kind, name) => {
  const step = yml.slice(yml.indexOf(`- name: ${name}`)).split('\n\n')[0];
  let root = '';
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const runStep = (check: string) => {
    root = mkdtempSync(path.join(tmpdir(), 'planner-step-'));
    mkdirSync(path.join(root, 'scripts/watchdog'), { recursive: true });
    writeFileSync(path.join(root, `scripts/watchdog/check-${kind}-planner.mjs`), check);
    writeFileSync(path.join(root, 'scripts/watchdog/upsert-alert.sh'), '#!/usr/bin/env bash\necho "ALERT $1 $2"\ngrep -q . "$3"\n', { mode: 0o755 });
    // The body files go into the folder of this test, not into the machine's /tmp.
    const script = step.slice(step.indexOf('run: |') + 6).split('\n').map((l) => l.slice(10)).join('\n').replaceAll('/tmp/', '');
    const r = spawnSync('bash', ['-e', '-c', script], { cwd: root, encoding: 'utf8', env: { ...process.env, REPO: 'o/r', GITHUB_SERVER_URL: 'https://github.com', GITHUB_RUN_ID: '1' } });
    return { status: r.status, alerts: r.stdout.split('\n').filter((l) => l.startsWith('ALERT')) };
  };
  const look = `Watchdog: the ${kind} planner needs a look`;
  const self = `Watchdog: the ${kind} planner check itself fails`;
  const says = (code: number) => `import { writeFileSync } from 'node:fs'; writeFileSync(process.argv[3], 'text'); process.exitCode = ${code};`;

  it.each([['it could not check', 'process.exitCode = 2'], ['it throws', 'throw new Error("x")'], ['it does not even load', 'import "./gone.mjs"']])('tells somebody when %s', (_, check) => {
    expect(runStep(check)).toEqual({ status: 1, alerts: [`ALERT open ${self}`] });
  });
  it('closes that alert when the check runs again, whatever it found', () => {
    expect(runStep(says(1))).toEqual({ status: 0, alerts: [`ALERT open ${look}`, `ALERT close ${self}`] });
    expect(runStep(says(0))).toEqual({ status: 0, alerts: [`ALERT close ${look}`, `ALERT close ${self}`] });
  });
  it('has a handler for both titles', () => {
    for (const title of [look, self]) expect(matchAlertTitle(title)).toBe(`${kind}-planner`);
  });
});

it('the reel planner alarm is told about the switches of whoever takes the reels', () => {
  const step = yml.slice(yml.indexOf('- name: Reel planner alarm')).split('\n\n')[0];
  for (const name of ['SOCIAL_REEL_PLANNER_ENABLED', 'SOCIAL_FORMAT_PLANNER_ENABLED', 'SOCIAL_VIDEO_ENABLED']) expect(step).toContain(`${name}: \${{ vars.${name} }}`);
});
