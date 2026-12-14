// The one question a day to Claude, through the command line tool of this PC and its owner's own
// subscription. It gets the words of posts that passed the code and the local model, and a letter
// for the group: no name of a member, no address, no name of a group. It has no tools, no
// servers, no settings and no memory of this PC, runs in an empty folder, and keeps no session.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { childEnv, resultOf, runCli } from '../../../lib/claude-call-process.mjs';

/** The newest Opus, whatever its number. */
const MODEL = 'opus';
const TIMEOUT_MS = 10 * 60_000;
const TRIES = 2;

export const claudeArgs = (system, schema) => [
  '-p', '--model', MODEL, '--output-format', 'json', '--json-schema', JSON.stringify(schema), '--system-prompt', system,
  '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', '', '--safe-mode',
  '--disable-slash-commands', '--no-chrome', '--no-session-persistence', '--permission-prompts', 'none',
];

/** Why there is no answer, as a code of ours: the tool's own words could quote a post. */
function failureOf(run, result) {
  if (!run) return 'it could not be started';
  if (run.timedOut) return 'it took too long';
  const said = `${result?.result ?? ''} ${result?.subtype ?? ''} ${run.stderr ?? ''}`;
  if (/log ?in|logged out|authenticat|oauth|credential|401/i.test(said)) return 'it is not signed in on this PC';
  if (/limit|429/i.test(said)) return 'the limit of the subscription is reached';
  return 'it gave no usable answer';
}

/** The answer in the shape of `schema`. One more try, then it throws, and the local model takes over. */
export async function askClaude({ system, schema, data }, { run = (args, options, input) => runCli(spawn, args, options, input, TIMEOUT_MS) } = {}) {
  let failure = null;
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const dir = mkdtempSync(path.join(tmpdir(), 'group-comments-'));
    try {
      // Of this PC's settings only the paths go along, so also no API key: that would be billed.
      const done = await run(claudeArgs(system, schema), { cwd: dir, env: childEnv(undefined), windowsHide: true }, JSON.stringify(data));
      const result = resultOf(done?.stdout);
      if (done?.code === 0 && !done.timedOut && !result?.is_error && result?.structured_output) return result.structured_output;
      failure = failureOf(done, result);
    } finally {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* A child that was just stopped may still hold it. It is empty. */ }
    }
  }
  throw new Error(failure);
}
