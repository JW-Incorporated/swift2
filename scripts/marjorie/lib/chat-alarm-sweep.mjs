// The chat alarm's deterministic closer (chat-alarm.mjs `sweep`, and after `alert`).
// Closes, through scripts/watchdog/upsert-alert.sh close (exact title + the
// watchdog-alert label), the two kinds of issue chat-alarm.mjs opens:
//   - "Chat reply stuck · <Bot> · <id>": once the message is older than
//     CLAIM_WINDOW_MS, the longest the poll still watches a claimed message.
//   - the standing "Doorbell is not answering" / "Doorbell dispatch is failing":
//     once not raised again for CLAIM_WINDOW_MS. A re-raise is a comment whose
//     first line is the title (upsert-alert.sh open comments on the open issue and
//     never edits it), so the last raise is the newest such comment, else the
//     creation time. updatedAt is not used: Marjorie's ops comments and label
//     edits also move it. The clock-silent alert closes itself and is not touched.
// Never fails the run: a list or close failure warns and the sweep carries on.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BOTS, CLAIM_WINDOW_MS, SNOWFLAKE } from './chat-inbox.mjs';
import { snowflakeMs } from './discord-bot.mjs';

export const AGED_OUT_BODY = "cleared: the message is outside the alarm's window; reopen by hand if it still needs a reply";
export const SWEEP_TIMEOUT_MS = 30_000;
export const SWEEP_MAX_CLOSES = 5;
export const STANDING_TITLES = ['Doorbell is not answering', 'Doorbell dispatch is failing'];
const DAY_MS = 86_400_000;
const STUCK_TITLE = /^Chat reply stuck · (.{1,32}) · (\d{17,20})$/;
const BOT_NAMES = new Set(Object.values(BOTS).map((cfg) => cfg.name));

function listOpenAlerts(execImpl, repo) {
  const out = execImpl('gh', ['issue', 'list', '--repo', repo, '--label', 'watchdog-alert', '--state', 'open', '--limit', '200', '--json', 'title,createdAt,comments'],
    { encoding: 'utf8', timeout: 30_000, maxBuffer: 16 * 1024 * 1024 });
  const issues = JSON.parse(out);
  if (!Array.isArray(issues)) throw new Error('issue list');
  return issues.filter((issue) => issue && typeof issue.title === 'string');
}

function lastRaisedMs(issue) {
  const times = [Date.parse(issue.createdAt)];
  for (const c of Array.isArray(issue.comments) ? issue.comments : []) {
    if (typeof c?.body === 'string' && c.body.startsWith(`${issue.title}\n`)) times.push(Date.parse(c.createdAt));
  }
  return Math.max(...times.filter(Number.isFinite), Number.NEGATIVE_INFINITY);
}

/** @returns {Array<{title: string, body: string, label: string}>} closes due, capped */
export function dueCloses(issues, now) {
  const due = [];
  for (const issue of issues) {
    const m = STUCK_TITLE.exec(issue.title);
    if (m) {
      if (BOT_NAMES.has(m[1]) && SNOWFLAKE.test(m[2]) && now - snowflakeMs(m[2]) > CLAIM_WINDOW_MS) {
        due.push({ title: issue.title, body: AGED_OUT_BODY, label: 'aged-out stuck-reply alert' });
      }
    } else if (STANDING_TITLES.includes(issue.title)) {
      const quiet = now - lastRaisedMs(issue);
      if (quiet > CLAIM_WINDOW_MS) {
        const days = Math.floor(quiet / DAY_MS);
        due.push({ title: issue.title, body: `cleared: not raised again for ${days} days; the alarm reopens it if the doorbell fails again`, label: 'quiet doorbell alert' });
      }
    }
  }
  return due.slice(0, SWEEP_MAX_CLOSES);
}

export function sweepAged({ env = process.env, execImpl = execFileSync, now = Date.now() } = {}) {
  const repo = env.REPO || env.GITHUB_REPOSITORY || '';
  if (!repo) {
    console.log('::warning::chat-alarm sweep: REPO is not set; nothing swept');
    return 0;
  }
  let due;
  try {
    due = dueCloses(listOpenAlerts(execImpl, repo), now);
  } catch (err) {
    console.log(`::warning::chat-alarm sweep: could not list open alerts (${err.message})`);
    return 0;
  }
  if (!due.length) return 0;
  const dir = mkdtempSync(path.join(env.RUNNER_TEMP || tmpdir(), 'chat-alarm-'));
  let closed = 0;
  due.forEach(({ title, body, label }, i) => {
    try {
      const file = path.join(dir, `close-${i}.md`);
      writeFileSync(file, `${body}\n`);
      execImpl('bash', ['scripts/watchdog/upsert-alert.sh', 'close', title, file], { stdio: 'ignore', timeout: SWEEP_TIMEOUT_MS, killSignal: 'SIGKILL' });
      closed += 1;
      console.log(`sweep: closed a ${label}`);
    } catch (err) {
      console.log(`::warning::chat-alarm sweep: could not close a ${label} (${err.message})`);
    }
  });
  return closed;
}
