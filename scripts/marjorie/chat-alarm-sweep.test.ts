import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { main } from './chat-alarm.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { AGED_OUT_BODY, SWEEP_MAX_CLOSES, sweepAged } from './lib/chat-alarm-sweep.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { CLAIM_WINDOW_MS } from './lib/chat-inbox.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { snowflakeMs } from './lib/discord-bot.mjs';

const DAY = 86_400_000;
const OLD_ID = '1548716528432713729';
const NOW = snowflakeMs(OLD_ID) + 8 * DAY;
const freshId = String((BigInt(NOW - 3_600_000) - 1420070400000n) << 22n);
const AGED = `Chat reply stuck · Marjorie · ${OLD_ID}`;
const MISSED = 'Doorbell is not answering';
const DISPATCH = 'Doorbell dispatch is failing';
const CLOCK = 'Clock is not firing';
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const raise = (title: string, ms: number) => ({ body: `${title}\n\nlead`, createdAt: ago(ms) });
type Issue = { title: string; createdAt: string; comments?: unknown[] };
const issue = (title: string, createdMsAgo: number, comments: unknown[] = []): Issue => ({ title, createdAt: ago(createdMsAgo), comments });
const env = { REPO: 'JW-Incorporated/swift2', RUNNER_TEMP: mkdtempSync(join(tmpdir(), 'chat-alarm-')) };

function exec(issues: Issue[], failClose = false) {
  const calls: string[][] = [];
  const execImpl = vi.fn((cmd: string, args: string[]) => {
    calls.push([cmd, ...args]);
    if (cmd === 'bash' && failClose) throw new Error('boom');
    return JSON.stringify(issues);
  });
  return { calls, execImpl };
}
const closes = (calls: string[][]) => calls.filter(([cmd]) => cmd === 'bash');
const closedTitles = (calls: string[][]) => closes(calls).map((c) => c[3]);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sweepAged', () => {
  const quiet = () => vi.spyOn(console, 'log').mockImplementation(() => {});

  it('closes an aged stuck-reply alert with the window comment, listing only the watchdog-alert label', () => {
    quiet();
    const { calls, execImpl } = exec([issue(AGED, 8 * DAY)]);
    expect(sweepAged({ env, execImpl, now: NOW })).toBe(1);
    expect(calls[0]).toEqual(expect.arrayContaining(['--label', 'watchdog-alert', '--state', 'open']));
    expect(closes(calls)[0].slice(1, 4)).toEqual(['scripts/watchdog/upsert-alert.sh', 'close', AGED]);
    expect(readFileSync(closes(calls)[0][4], 'utf8')).toBe(`${AGED_OUT_BODY}\n`);
    expect(AGED_OUT_BODY).toBe("cleared: the message is outside the alarm's window; reopen by hand if it still needs a reply");
  });

  it('closes a quiet standing doorbell alert, reading the newest re-raise comment, not other comments', () => {
    quiet();
    const issues = [
      issue(MISSED, 30 * DAY, [raise(MISSED, 10 * DAY), { body: 'handled marker by ops', createdAt: ago(60_000) }]),
      issue(DISPATCH, 20 * DAY),
    ];
    const { calls, execImpl } = exec(issues);
    expect(sweepAged({ env, execImpl, now: NOW })).toBe(2);
    expect(closedTitles(calls)).toEqual([MISSED, DISPATCH]);
    expect(readFileSync(closes(calls)[0][4], 'utf8')).toBe('cleared: not raised again for 10 days; the alarm reopens it if the doorbell fails again\n');
    expect(readFileSync(closes(calls)[1][4], 'utf8')).toBe('cleared: not raised again for 20 days; the alarm reopens it if the doorbell fails again\n');
  });

  it('leaves alone a recently re-raised standing alert, a young stuck alert, the clock alert, other titles', () => {
    quiet();
    const issues = [
      issue(MISSED, 30 * DAY, [raise(MISSED, 2 * DAY)]),
      issue(DISPATCH, 1 * DAY),
      issue(`Chat reply stuck · Marjorie · ${freshId}`, 3_600_000),
      issue(`Chat reply stuck · Nobody · ${OLD_ID}`, 8 * DAY),
      issue(CLOCK, 30 * DAY),
      issue('Watchdog: routine-vault-run scheduled cadence', 50 * DAY),
    ];
    const { calls, execImpl } = exec(issues);
    expect(sweepAged({ env, execImpl, now: NOW })).toBe(0);
    expect(closes(calls)).toHaveLength(0);
    expect(CLAIM_WINDOW_MS).toBe(7 * DAY);
  });

  it('caps the closes per run', () => {
    quiet();
    const many = Array.from({ length: SWEEP_MAX_CLOSES + 3 }, (_, i) => issue(`Chat reply stuck · Tree · ${OLD_ID.slice(0, -1)}${i}`, 8 * DAY));
    const { calls, execImpl } = exec(many);
    sweepAged({ env, execImpl, now: NOW });
    expect(closes(calls)).toHaveLength(SWEEP_MAX_CLOSES);
  });

  it('a failed close warns and the sweep goes on to the next', () => {
    quiet();
    const { calls, execImpl } = exec([issue(AGED, 8 * DAY), issue(DISPATCH, 20 * DAY)], true);
    expect(sweepAged({ env, execImpl, now: NOW })).toBe(0);
    expect(closes(calls)).toHaveLength(2);
  });

  it('an unreadable list or a missing REPO warns and returns', () => {
    quiet();
    expect(sweepAged({ env, execImpl: vi.fn(() => { throw new Error('gh down'); }), now: NOW })).toBe(0);
    expect(sweepAged({ env: {}, execImpl: vi.fn(), now: NOW })).toBe(0);
  });
});

describe('main sweep / alert', () => {
  it('sweep exits 0 even when listing fails', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await main(['sweep'], { env, execImpl: vi.fn(() => { throw new Error('gh down'); }) })).toBe(0);
  });

  it('alert still sweeps, and a failed sweep close never fails the run', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const { execImpl } = exec([issue(AGED, 8 * DAY)], true);
    let first = true;
    const wrapped = vi.fn((cmd: string, args: string[], ...rest: unknown[]) => {
      if (cmd === 'bash' && first) { first = false; return ''; }
      return (execImpl as (...a: unknown[]) => unknown)(cmd, args, ...rest);
    });
    const alertEnv = { ...env, TITLE: MISSED, BODY: 'x', ACTION: 'close' };
    expect(await main(['alert'], { env: alertEnv, execImpl: wrapped })).toBe(0);
  });
});
