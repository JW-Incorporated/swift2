#!/usr/bin/env node
// Paused lanes (docs/AUTOMATION.md "Paused lanes"). A lane is paused by ONE repo
// variable: the workflow's root jobs carry `if: vars.X_ENABLED == 'true'`, so an
// unset or `false` switch skips the run however it was started (cron, home clock,
// workflow_run, push, manual). Resume = set the switch to `true`.
// The workflow file is the only place that says which switch a lane obeys; this
// module reads it back so the clock and the watchdog agree with it.
//
// Switch VALUES arrive in LANE_SWITCHES ("NAME=value" pairs split by commas or
// whitespace), an explicit list because `toJSON(vars)` would print every repo
// variable into public logs. A switch missing from that list is UNKNOWN, and an
// unknown lane is treated as running: it keeps its alerts.
//
//   LANE_SWITCHES=... node scripts/ops/lane-pause.mjs list     "<file> <switch>" per paused lane
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const WORKFLOWS_DIR = fileURLToPath(new URL('../../.github/workflows', import.meta.url));

/** The switch a workflow's jobs obey, or null when the whole lane is not gated by one. */
export function laneSwitch(yamlText) {
  const m = yamlText.match(/^ {4}if: (?:\$\{\{ )?vars\.([A-Z][A-Z0-9_]*_ENABLED) == 'true'/m);
  return m ? m[1] : null;
}

export function parseSwitches(text = '') {
  return new Map(
    String(text).split(/[\s,]+/).filter((p) => /^[A-Z][A-Z0-9_]*=/.test(p)).map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i), p.slice(i + 1)];
    }),
  );
}

/** The switch pausing this workflow file, or null when it is running or unknown. */
export function pausedBy(file, { switches = parseSwitches(process.env.LANE_SWITCHES), dir = WORKFLOWS_DIR } = {}) {
  let text;
  try {
    text = readFileSync(join(dir, file), 'utf8');
  } catch {
    return null;
  }
  const name = laneSwitch(text);
  return name && switches.has(name) && switches.get(name) !== 'true' ? name : null;
}

export function listPaused(options = {}) {
  return readdirSync(options.dir ?? WORKFLOWS_DIR)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort()
    .map((file) => ({ file, switch: pausedBy(file, options) }))
    .filter((lane) => lane.switch);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (process.argv[2] !== 'list') {
    console.error('Usage: LANE_SWITCHES="X_ENABLED=true,..." lane-pause.mjs list');
    process.exit(2);
  }
  for (const lane of listPaused()) console.log(`${lane.file} ${lane.switch}`);
}
