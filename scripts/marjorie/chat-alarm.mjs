// The no-reply alarm's deciding half (Marjorie Overhaul M7,
// docs/specs/marjorie-overhaul/m7-doorbell.md Mechanics 7). `check` is
// bot-chat-alarm.yml's first job, a `run:` step under `environment: social`:
// it re-reads Discord with the bot token, lists the chat runs, and decides
// whether an alert is due. The `alert` job (`ops`) opens it through
// scripts/watchdog/upsert-alert.sh. Stages:
//
//   stuck                     the doorbell's timer: no ✅ or ❌ 6 minutes after
//                             a founder message. A reply, ✅, ❌ or `[chat
//                             failed]` notice present now ends it, no alert.
//   doorbell-missed           the poll found a founder message 60 s or older
//                             that the doorbell never put 👀 on
//   doorbell-dispatch-failed  the doorbell's 👀, but no chat run after 60 s
//
// Outputs `alert`, `title`, `body` and `dispatch_poll` (a stuck message with
// no run at all). The body carries ids, links, run state and age, never
// message text: this repo is public.
//
// `alert` is the `alert` job's one step (`ops`): apply the open/close transition
// through upsert-alert.sh. Opens also start Marjorie's ops routine and start the
// poll when asked. Each open action is attempted whatever happened to the others;
// any failure fails the step. It then runs `sweepAged`, which closes a stuck-reply
// alert once its message is older than CLAIM_WINDOW_MS (warn and continue on failure).
//
// Closers, through upsert-alert.sh close (exact title + watchdog-alert label):
// `check` emits action=close when a stuck message is answered now, or when a
// doorbell-dispatch-failed message has a chat run now, and that issue is open.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { listRuns } from './chat-poll.mjs';
import { readDeliveryState } from './lib/chat-delivery.mjs';
import { BOTS, CLAIM_WINDOW_MS, CLOCK_LIVE, CLOCK_LIVE_SINCE, SNOWFLAKE, findRuns, runTitle } from './lib/chat-inbox.mjs';
import { DISCORD_API, defaultSleep, discordRequest, snowflakeMs } from './lib/discord-bot.mjs';

import { CLOCK_TITLE, clockBody, clockRecoveryBody, readOpenClockAlert, readVerdict } from './lib/clock-watch.mjs';

export const STAGES = ['stuck', 'doorbell-missed', 'doorbell-dispatch-failed', 'clock-silent'];
// Each `alert` action is bounded inside the job's 8 minutes, so a stalled
// Discord post or mail fallback cannot use up the dispatches' time (Codex R2).
export const NOTICE_TIMEOUT_MS = 4 * 60_000;
export const DISPATCH_TIMEOUT_MS = 60_000;
const STANDING = {
  'clock-silent': CLOCK_TITLE,
  'doorbell-missed': 'Doorbell is not answering',
  'doorbell-dispatch-failed': 'Doorbell dispatch is failing',
};

/** A stuck reply gets its own issue (it notifies); a doorbell fault is one standing issue while it lasts. */
export function alarmTitle(stage, bot, messageId) {
  return stage === 'stuck' ? `Chat reply stuck · ${BOTS[bot].name} · ${messageId}` : STANDING[stage];
}

// Only shapes this alarm expects reach the issue body and GITHUB_OUTPUT.
const RUN_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/\d+(?:\/[\w/-]*)?$/;
const RUN_STATE = /^[a-z_]{1,32}$/;

function runLine(runs, bot, messageId) {
  if (runs === null) return 'could not be listed';
  if (!runs.length) return `none named \`${runTitle(bot, messageId)}\``;
  const shown = (r) => `${RUN_URL.test(String(r.url)) ? r.url : '(no url)'} (${[r.status, r.conclusion].filter((s) => typeof s === 'string' && RUN_STATE.test(s)).join(', ')})`;
  return runs.map(shown).join('; ');
}

export function alarmBody({ stage, bot, messageId, channelId, threadId = '', messageUrl = '', runs, delivery = null, posted, now, runUrl = '' }) {
  const cfg = BOTS[bot];
  const age = Math.max(0, Math.round((now - posted) / 60_000));
  const lead = {
    stuck: `A founder message in #${cfg.channelName} has had no reply, ✅ or ❌ for ${age} min.`,
    'doorbell-missed': `The poll found a founder message in #${cfg.channelName}, ${age} min old, that the doorbell never put 👀 on. The poll claimed and dispatched it itself.`,
    'doorbell-dispatch-failed': `The doorbell put 👀 on a founder message in #${cfg.channelName}, but no ${cfg.name} chat run existed a minute later. The poll claimed and dispatched it itself.`,
  }[stage];
  const lines = [
    alarmTitle(stage, bot, messageId),
    '',
    lead,
    '',
    `- stage: \`${stage}\``,
    `- message: ${messageUrl || '(no link: the channel read failed)'}`,
    `- ids: message \`${messageId}\` · channel \`${channelId}\` · ${threadId ? `thread \`${threadId}\`` : 'top level'}`,
    `- posted: ${new Date(posted).toISOString()} (${age} min before this check)`,
    `- chat run: ${runLine(runs, bot, messageId)}`,
  ];
  if (delivery) lines.push(`- Discord now: ${delivery.ok ? delivery.state : `unreadable (${delivery.detail})`}`);
  if (runUrl) lines.push(`- raised by: ${runUrl}`);
  lines.push('', stage === 'stuck'
    ? `Marjorie's ops routine was started to look${runs && !runs.length ? ', and bot-chat-poll was started to pick the message up' : ''}. This closes itself when a later alarm run finds the message answered, or once the message is older than the alarm's window (${Math.round(CLAIM_WINDOW_MS / 86_400_000)} days).`
    : "Marjorie's ops routine was started to look at the doorbell (docs/ops/doorbell.md). This alert stays open while the fault lasts; her sweep closes it once the doorbell rings again, and a dispatch-failed alarm closes its own issue once a chat run exists.");
  return lines.join('\n');
}

function output(env, key, value) {
  if (!env.GITHUB_OUTPUT) return;
  const text = String(value);
  if (!text.includes('\n')) {
    appendFileSync(env.GITHUB_OUTPUT, `${key}=${text}\n`);
    return;
  }
  const delimiter = `CHAT_ALARM_${randomUUID()}`;
  appendFileSync(env.GITHUB_OUTPUT, `${key}<<${delimiter}\n${text}\n${delimiter}\n`);
}

function openAlertTitles(execImpl, repo) {
  const out = execImpl('gh', ['issue', 'list', '--repo', repo, '--label', 'watchdog-alert', '--state', 'open', '--limit', '200', '--json', 'title'],
    { encoding: 'utf8', timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
  const issues = JSON.parse(out);
  if (!Array.isArray(issues)) throw new Error('issue list');
  return issues.map((issue) => issue?.title).filter((t) => typeof t === 'string');
}

// The closer's half of the check: a `close` transition only when this alarm's own
// watchdog-alert issue (exact title) is open; an unreadable list assumes open, and
// upsert-alert.sh close is a no-op when nothing matches.
function offerClose({ env, execImpl, repo, title, body }) {
  try {
    if (!openAlertTitles(execImpl, repo).includes(title)) return;
  } catch { /* assume open */ }
  output(env, 'action', 'close');
  output(env, 'title', title);
  output(env, 'body', body);
  output(env, 'dispatch_poll', 'false');
}

const STUCK_TITLE = /^Chat reply stuck · (.{1,32}) · (\d{17,20})$/;
const STUCK_BOT_NAMES = new Set(Object.values(BOTS).map((cfg) => cfg.name));
export const AGED_OUT_BODY = "cleared: the message is outside the alarm's window; reopen by hand if it still needs a reply";
export const SWEEP_TIMEOUT_MS = 30_000;
export const SWEEP_MAX_CLOSES = 3;

/** Closes open "Chat reply stuck" alerts whose message is older than the 👀 claim window the poll watches (CLAIM_WINDOW_MS). Never fails the run. */
export function sweepAged({ env = process.env, execImpl = execFileSync, now = Date.now() } = {}) {
  const repo = env.REPO || '';
  if (!repo) return 0;
  let titles;
  try {
    titles = openAlertTitles(execImpl, repo);
  } catch (err) {
    console.log(`::warning::chat-alarm sweep: could not list open alerts (${err.message})`);
    return 0;
  }
  const aged = titles.filter((title) => {
    const m = STUCK_TITLE.exec(title);
    return m && STUCK_BOT_NAMES.has(m[1]) && SNOWFLAKE.test(m[2]) && now - snowflakeMs(m[2]) > CLAIM_WINDOW_MS;
  }).slice(0, SWEEP_MAX_CLOSES);
  if (!aged.length) return 0;
  const file = path.join(mkdtempSync(path.join(env.RUNNER_TEMP || tmpdir(), 'chat-alarm-')), 'aged.md');
  writeFileSync(file, `${AGED_OUT_BODY}\n`);
  let closed = 0;
  for (const title of aged) {
    try {
      execImpl('bash', ['scripts/watchdog/upsert-alert.sh', 'close', title, file], { stdio: 'ignore', timeout: SWEEP_TIMEOUT_MS, killSignal: 'SIGKILL' });
      closed += 1;
      console.log('sweep: closed an aged-out stuck-reply alert');
    } catch (err) {
      console.log(`::warning::chat-alarm sweep: could not close an aged-out alert (${err.message})`);
    }
  }
  return closed;
}

export function checkClock({ env = process.env, execImpl = execFileSync, now = Date.now(), since = CLOCK_LIVE_SINCE, live = CLOCK_LIVE } = {}) {
  const dryRun = env.DRY_RUN === 'true';
  if (!live && !dryRun) { output(env, 'alert', 'false'); output(env, 'action', ''); return 0; }
  const verdict = readVerdict({ execImpl, repo: env.REPO || env.GITHUB_REPOSITORY || '', now, since });
  if (!verdict.ok) { output(env, 'alert', 'false'); output(env, 'action', ''); console.log('::error::clock check: run history unreadable'); return 1; }
  let action = live ? (verdict.alert ? 'open' : 'close') : '';
  if (live && !dryRun) {
    const issue = readOpenClockAlert({ execImpl, repo: env.REPO || env.GITHUB_REPOSITORY || '' });
    if (!issue.ok) { output(env, 'alert', 'false'); output(env, 'action', ''); console.log('::error::clock check: alert state unreadable'); return 1; }
    if (issue.open === verdict.alert) action = '';
  }
  output(env, 'alert', String(live && verdict.alert));
  output(env, 'action', action);
  output(env, 'dispatch_poll', 'false');
  if (live || dryRun) {
    const body = verdict.alert ? clockBody(verdict, now) : clockRecoveryBody(verdict, now);
    output(env, 'title', CLOCK_TITLE);
    output(env, 'body', body);
    console.log(body);
  }
  return 0;
}

export async function check({ env = process.env, fetchImpl = fetch, sleepImpl = defaultSleep, execImpl = execFileSync, now = Date.now() } = {}) {
  const { STAGE: stage = '', BOT: bot = '', MESSAGE_ID: messageId = '', CHANNEL_ID: channelId = '', THREAD_ID: threadId = '' } = env;
  if (stage === 'clock-silent') return checkClock({ env, execImpl, now });
  if (!STAGES.includes(stage) || !BOTS[bot] || !SNOWFLAKE.test(messageId) || !SNOWFLAKE.test(channelId) || (threadId && !SNOWFLAKE.test(threadId))) {
    console.log(`::error::chat-alarm check: needs STAGE (${STAGES.join(' | ')}), BOT marjorie|tree, numeric MESSAGE_ID and CHANNEL_ID, optional numeric THREAD_ID`);
    return 2;
  }
  const token = env.DISCORD_BOT_TOKEN || '';
  const opts = { fetchImpl, sleepImpl };
  const repo = env.REPO || env.GITHUB_REPOSITORY || '';
  const posted = snowflakeMs(messageId);
  const where = threadId || channelId;
  const channel = await discordRequest('GET', `${DISCORD_API}/channels/${channelId}`, token, opts).catch(() => ({ ok: false }));
  const guildId = channel.ok && SNOWFLAKE.test(String(channel.data?.guild_id ?? '')) ? String(channel.data.guild_id) : '';
  const messageUrl = guildId ? `https://discord.com/channels/${guildId}/${where}/${messageId}` : '';
  const listed = listRuns(execImpl, repo, BOTS[bot].workflow, new Date(posted).toISOString());
  const runs = listed ? findRuns(listed.runs, bot, messageId) : null;
  let delivery = null;
  if (stage === 'stuck') {
    delivery = await readDeliveryState({ bot, messageId, channelId, sourceThreadId: threadId, messageUrl, token, ...opts });
    if (delivery.ok && delivery.state !== 'open') {
      console.log(`${bot} message ${messageId} is ${delivery.state} now — no alert`);
      output(env, 'alert', 'false');
      const state = RUN_STATE.test(String(delivery.state)) ? delivery.state : 'settled';
      offerClose({ env, execImpl, repo, title: alarmTitle(stage, bot, messageId), body: `cleared: the message is ${state} as of ${new Date(now).toISOString()}` });
      return 0;
    }
  }
  if (stage === 'doorbell-dispatch-failed' && Array.isArray(runs) && runs.length > 0) {
    console.log(`${bot} message ${messageId} has a chat run now — dispatch is healthy, no alert`);
    output(env, 'alert', 'false');
    offerClose({ env, execImpl, repo, title: STANDING[stage], body: `cleared: dispatch succeeded at ${new Date(now).toISOString()}` });
    return 0;
  }
  const title = alarmTitle(stage, bot, messageId);
  const body = alarmBody({ stage, bot, messageId, channelId, threadId, messageUrl, runs, delivery, posted, now, runUrl: env.RUN_URL || '' });
  output(env, 'alert', 'true');
  output(env, 'action', 'open');
  output(env, 'title', title);
  output(env, 'body', body);
  output(env, 'dispatch_poll', stage === 'stuck' && Array.isArray(runs) && runs.length === 0 ? 'true' : 'false');
  console.log(`alert due: ${title}\n\n${body}`);
  return 0;
}

export function alert({ env = process.env, execImpl = execFileSync } = {}) {
  const { ACTION: action = 'open', TITLE: title = '', BODY: body = '', DISPATCH_POLL: dispatchPoll = '', REPO: repo = '' } = env;
  if (!['open', 'close'].includes(action) || !title || !body || !repo) {
    console.log('::error::chat-alarm alert: needs ACTION open|close, TITLE, BODY and REPO');
    return 2;
  }
  const file = path.join(mkdtempSync(path.join(env.RUNNER_TEMP || tmpdir(), 'chat-alarm-')), 'alert.md');
  writeFileSync(file, `${body}\n`);
  const run = (workflow) => ['gh', ['workflow', 'run', workflow, '--repo', repo, '--ref', 'main'], DISPATCH_TIMEOUT_MS];
  const actions = [
    [`${action} the alert`, ['bash', ['scripts/watchdog/upsert-alert.sh', action, title, file], NOTICE_TIMEOUT_MS]],
    ...(action === 'open' ? [
      ['start routine-marjorie-ops.yml', run('routine-marjorie-ops.yml')],
      ...(dispatchPoll === 'true' ? [['start bot-chat-poll.yml', run('bot-chat-poll.yml')]] : []),
    ] : []),
  ];
  let failed = 0;
  for (const [label, [cmd, args, timeout]] of actions) {
    try {
      // The notice's output is discarded: a mail fallback orphaned by the kill
      // would otherwise hold the step's log pipe open until the job times out.
      execImpl(cmd, args, { stdio: cmd === 'bash' ? 'ignore' : 'inherit', timeout, killSignal: 'SIGKILL' });
      console.log(`${label}: done`);
    } catch (err) {
      failed += 1;
      console.log(`::error::chat-alarm alert: could not ${label} (${err.message})`);
    }
  }
  return failed ? 1 : 0;
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  if (argv[0] === 'check') return check(deps);
  if (argv[0] === 'alert') {
    const code = alert(deps);
    sweepAged(deps);
    return code;
  }
  console.log('usage: chat-alarm.mjs check | alert (inputs from the environment; see the header)');
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'chat-alarm' });
}
