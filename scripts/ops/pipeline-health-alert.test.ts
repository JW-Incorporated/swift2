import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { announcedIds, decideAlert, main, redIds } from './pipeline-health-alert.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { makeCollectors } from './pipeline-health/collect.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { replaceHealth, rollup } from './pipeline-health/verdict.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const r = (id: string, level: string, line = `${id} line`) => ({ id, stage: 'S', level, line });
const fresh = (rows: ReturnType<typeof r>[], prev: unknown = null, at = NOW) => rollup(rows, prev, at);
const RED_AB = [r('A1', 'red', 'Alerts: 2 open watchdog alerts, oldest 8.1d: #6341 #6297'), r('S1', 'red', 'Social: posted on 4 of 6 platform-days'), r('N1', 'green')];
const red1 = fresh(RED_AB);
const red2 = fresh(RED_AB, red1, NOW + H);
const decide = (cache: unknown, existing: unknown = null, now = NOW + H) => decideAlert({ cache, now, existing, statusNumber: 8 });
const announced = (ids: string[]) => ({ number: 5, texts: ['body', `Red check ids: ${ids.join(', ')}`] });

describe('decideAlert', () => {
  it('red once: nothing', () => {
    expect(decide(red1, null, NOW).action).toBe('none');
  });
  it('red twice: open, listing the red ids', () => {
    const d = decide(red2);
    expect(d.action).toBe('open');
    expect(d.ids).toEqual(['A1', 'S1']);
  });
  it('still red with the same ids: nothing', () => {
    expect(decide(red2, announced(['A1', 'S1'])).action).toBe('none');
  });
  it('the red set changes: re-raise on the open issue, comparing the latest announced line', () => {
    const grown = fresh([...RED_AB, r('P1', 'red', 'PRs: 1 armed')], red2, NOW + 2 * H);
    expect(decide(grown, announced(['A1', 'S1'])).action).toBe('reraise');
    expect(decide(grown, { number: 5, texts: ['Red check ids: A1', 'Red check ids: A1, P1, S1'] }, NOW + 2 * H).action).toBe('none');
  });
  it('not red: close with the cleared body; nothing when no alert is open', () => {
    const yellow = fresh([r('A1', 'yellow'), r('S1', 'green')], red2, NOW + 2 * H);
    const d = decide(yellow, announced(['A1', 'S1']), NOW + 2 * H);
    expect(d.action).toBe('close');
    expect(d.body).toBe('cleared: all checks are green or yellow as of 2026-12-02 14:00 UTC');
    expect(decide(yellow, null, NOW + 2 * H).action).toBe('none');
  });
  it('a stale cache counts as red at once and raises H1', () => {
    const old = fresh([r('A', 'green')], null, NOW - 30 * H);
    const d = decide(old);
    expect(d.action).toBe('open');
    expect(d.ids).toEqual(['H1']);
    expect(decide(null).action).toBe('open');
    expect(decide(old, announced(['H1'])).action).toBe('none');
  });
  it('an old cache schema never crashes or alerts on the first computation', () => {
    const legacy = { v: 1, asOf: new Date(NOW).toISOString(), level: 'red', results: red1.results };
    expect(decide(legacy, null, NOW).action).toBe('none');
    expect(() => redIds(legacy, NOW)).not.toThrow();
  });
  it('re-raises once when the open issue carries no ids line', () => {
    expect(decide(red2, { number: 5, texts: ['body'] }).action).toBe('reraise');
  });
  it('the body holds red lines, the time and the status issue number, and no link or quoted title', () => {
    const { body } = decide(red2);
    expect(body).toContain('- 🔴 Alerts: 2 open watchdog alerts, oldest 8.1d: #6341 #6297');
    expect(body).toContain('- 🔴 Social: posted on 4 of 6 platform-days');
    expect(body).not.toContain('N1 line');
    expect(body).toContain('as of 2026-12-02 13:00 UTC');
    expect(body).toContain('Status page: #8');
    expect(body).not.toMatch(/https?:/);
    expect(body).not.toMatch(/["“”]/);
  });
  it('escapes angle brackets like the status page does', () => {
    const c = fresh([r('A1', 'red', 'a <b> c')], fresh([r('A1', 'red')]), NOW);
    expect(decide(c).body).not.toContain('<b>');
  });
});

describe('announcedIds', () => {
  it('takes the last ids line across body and comments, or null', () => {
    expect(announcedIds(['x'])).toBeNull();
    expect(announcedIds(['Red check ids: A1', 'Red check ids: P1, S1'])).toEqual(['P1', 'S1']);
  });
});

describe('main', () => {
  const statusIssue = (body: string) => ({ number: 8, title: 't', html_url: 'u', body, labels: [{ name: 'status-page' }], user: { login: 'x' } });
  const apiFor = (body: string, alerts: unknown[] = []) => async (p: string) => (p.includes('status-page') ? [statusIssue(body)] : p.includes('/comments') ? [] : alerts);
  it('exits cleanly and does nothing without credentials', async () => {
    const out: string[] = [];
    const calls: unknown[] = [];
    const code = await main({ env: {}, api: async () => { calls.push(1); return []; }, upsert: () => { calls.push(2); return 0; }, log: (l: string) => out.push(l) });
    expect(code).toBe(0);
    expect(calls).toEqual([]);
    expect(out.join(' ')).toContain('no GH_TOKEN');
  });
  it('opens through the upsert script with a body file when the cache is red twice', async () => {
    const calls: { action: string; title: string; body: string }[] = [];
    const upsert = (action: string, title: string, file: string) => { calls.push({ action, title, body: readFileSync(file, 'utf8') }); return 0; };
    const code = await main({ env: { GH_TOKEN: 't', GITHUB_REPOSITORY: 'o/r' }, api: apiFor(replaceHealth('# T', red2)), upsert, now: NOW + H, log: () => {} });
    expect(code).toBe(0);
    expect(calls).toHaveLength(1);
    expect(calls[0].action).toBe('open');
    expect(calls[0].title).toBe('Pipeline health is red');
    expect(calls[0].body).toContain('Status page: #8');
  });
  it('closes an open alert when the cache is green, and does nothing when the status issue cannot be read', async () => {
    const calls: string[] = [];
    const upsert = (action: string) => { calls.push(action); return 0; };
    const open = [{ number: 5, title: 'Pipeline health is red', body: 'Red check ids: A1', labels: [{ name: 'watchdog-alert' }], user: { login: 'x' }, state: 'open', created_at: '2026-12-01T00:00:00Z' }];
    const api = async (p: string) => (p.includes('status-page') ? [statusIssue(replaceHealth('# T', fresh([r('A1', 'green')], null, NOW)))] : p.includes('/comments') ? [] : open);
    await main({ env: { GH_TOKEN: 't' }, api, upsert, now: NOW + H, log: () => {} });
    expect(calls).toEqual(['close']);
    const broken = async () => { throw new Error('boom'); };
    expect(await main({ env: { GH_TOKEN: 't' }, api: broken, upsert, now: NOW, log: () => {} })).toBe(0);
    expect(calls).toEqual(['close']);
  });
});

describe('humanActions collector', () => {
  it('reads open entries from the checkout, and rejects when the file is missing', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'ha-'));
    writeFileSync(path.join(root, 'HUMAN-ACTIONS.md'), '# HA\n\n## #150 🔴 [BLOCKING] Token\n<!-- ha filed=2026-11-11 -->\n\n**Why:** watchdog #6624.\n\n## #144 🔴 [BLOCKING] Export\nnothing here\n');
    const collectors = makeCollectors({ gh: async () => ({ stdout: '[]' }), env: {}, root, repo: 'o/r' });
    const entries = await collectors.humanActions();
    expect(entries.map((e: { number: number }) => e.number)).toEqual([150, 144]);
    expect(entries[0].text).toContain('#6624');
    expect(entries[1].text).not.toContain('#6624');
    mkdirSync(path.join(root, 'empty'));
    const none = makeCollectors({ gh: async () => ({ stdout: '[]' }), env: {}, root: path.join(root, 'empty'), repo: 'o/r' });
    await expect(none.humanActions()).rejects.toThrow();
  });
});
