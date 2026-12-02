import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { collectAll, parseCatFile, parseRecord, unionSocial } from './collect.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { readHealth, renderHealthLines, replaceHealth, rollup } from './verdict.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { readPreserved, renderStatusPage } from '../../marjorie/lib/status-render.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { main } from '../pipeline-health.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const H = 3_600_000;
const DAY = 24 * H;
const r = (id: string, level: string, line = `${id} line`) => ({ id, stage: 'S', level, line });

describe('rollup', () => {
  it('is green with all green, ignoring info; yellow for yellow or unknown; red for any red', () => {
    expect(rollup([r('A', 'green'), r('B', 'info')], null, NOW).level).toBe('green');
    expect(rollup([r('A', 'green'), r('B', 'yellow')], null, NOW).level).toBe('yellow');
    expect(rollup([r('A', 'unknown')], null, NOW).level).toBe('yellow');
    expect(rollup([r('A', 'yellow'), r('B', 'red')], null, NOW).level).toBe('red');
  });
  it('turns the same id unknown on two consecutive computations red', () => {
    const first = rollup([r('A', 'unknown')], null, NOW);
    expect(first.results[0].level).toBe('unknown');
    const second = rollup([r('A', 'unknown')], first, NOW + H);
    expect(second.results[0].level).toBe('red');
    expect(second.level).toBe('red');
    const recovered = rollup([r('A', 'green')], second, NOW + 2 * H);
    expect(recovered.level).toBe('green');
  });
  it('does not escalate an unknown that follows a different level', () => {
    const first = rollup([r('A', 'green')], null, NOW);
    expect(rollup([r('A', 'unknown')], first, NOW + H).results[0].level).toBe('unknown');
  });
  it('turns a yellow that has persisted 7 days red, keeping since across runs', () => {
    let cache = rollup([r('A', 'yellow')], null, NOW);
    cache = rollup([r('A', 'yellow')], cache, NOW + 7 * DAY - H);
    expect(cache.results[0].level).toBe('yellow');
    expect(cache.results[0].since).toBe(new Date(NOW).toISOString());
    cache = rollup([r('A', 'yellow')], cache, NOW + 7 * DAY);
    expect(cache.results[0].level).toBe('red');
    expect(cache.results[0].raw).toBe('yellow');
  });
  it('restarts the yellow clock when the level changes in between', () => {
    let cache = rollup([r('A', 'yellow')], null, NOW);
    cache = rollup([r('A', 'green')], cache, NOW + 3 * DAY);
    cache = rollup([r('A', 'yellow')], cache, NOW + 8 * DAY);
    expect(cache.results[0].level).toBe('yellow');
  });
});

describe('overall red streak', () => {
  it('counts consecutive red computations and resets on any non-red one', () => {
    const a = rollup([r('A', 'red')], null, NOW);
    expect(a.overallRedStreak).toBe(1);
    const b = rollup([r('A', 'red')], a, NOW + H);
    expect(b.overallRedStreak).toBe(2);
    expect(rollup([r('A', 'yellow')], b, NOW + 2 * H).overallRedStreak).toBe(0);
  });
  it('reads an old cache without the field as 0, and round-trips the field', () => {
    const old = '<!-- status-health {"v":1,"asOf":"2026-12-02T10:00:00.000Z","level":"red","results":[]} -->';
    expect(readHealth(old)?.overallRedStreak).toBe(0);
    expect(rollup([r('A', 'red')], readHealth(old), NOW).overallRedStreak).toBe(1);
    const c = rollup([r('A', 'red')], rollup([r('A', 'red')], null, NOW), NOW + H);
    expect(readHealth(replaceHealth('# T', c))?.overallRedStreak).toBe(2);
  });
});

describe('cache marker', () => {
  const cache = rollup([r('A', 'yellow', 'News: <b>5</b> > 3 & more'), r('B', 'green')], null, NOW);
  it('round-trips through the body, including < and > in a line, with no raw angle brackets in the marker', () => {
    const body = replaceHealth('# Title\n\nrest', cache);
    expect(readHealth(body)).toEqual(cache);
    const marker = body.split('\n')[1];
    expect(marker).toMatch(/^<!-- status-health \{/);
    expect(marker.slice('<!-- status-health '.length, -' -->'.length)).not.toMatch(/[<>]/);
    expect(body.startsWith('# Title\n')).toBe(true);
  });
  it('replaces an existing marker in place instead of adding a second', () => {
    const once = replaceHealth('# T\nrest', cache);
    const twice = replaceHealth(once, rollup([r('A', 'green')], cache, NOW + H));
    expect(twice.match(/status-health/g)).toHaveLength(1);
    expect(readHealth(twice)?.results).toHaveLength(1);
  });
  it('reads null from a missing or corrupt marker', () => {
    expect(readHealth('no marker')).toBeNull();
    expect(readHealth('<!-- status-health {nope} -->')).toBeNull();
    expect(readHealth('<!-- status-health {"asOf":"x","results":[]} -->')).toBeNull();
  });
  it('is kept by a re-render of the status page', () => {
    const body = replaceHealth('<!-- marjorie-status-page v1 -->\n# T', cache);
    expect(readPreserved(body).health).toEqual(cache);
    expect(readPreserved('').health).toBeNull();
  });
});

describe('renderHealthLines', () => {
  const lines = (c: unknown, now = NOW) => renderHealthLines(c, now).join('\n');
  it('shows an all-clear headline and every check inside details', () => {
    const out = lines(rollup([r('A', 'green'), r('B', 'info')], null, NOW));
    expect(out).toContain('## 🚦 Pipeline health');
    expect(out).toContain('🟢 **All clear**');
    expect(out).toContain('<details>');
    expect(out).toContain('**B**');
  });
  it('lists only non-green lines above the details, red first, and counts them', () => {
    const out = lines(rollup([r('A', 'green', 'fine line'), r('B', 'yellow', 'yellow line'), r('C', 'red', 'red line')], null, NOW));
    const top = out.slice(0, out.indexOf('<details>'));
    expect(top).toContain('🔴 **Needs attention** — 2 of 4');
    expect(top).not.toContain('fine line');
    expect(top.indexOf('red line')).toBeLessThan(top.indexOf('yellow line'));
    expect(out.slice(out.indexOf('<details>'))).toContain('fine line');
  });
  it('renders red when the cache is stale (over 26h) even if every cached check was green', () => {
    const stale = rollup([r('A', 'green')], null, NOW - 27 * H);
    const out = lines(stale);
    expect(out).toContain('🔴 **Needs attention**');
    expect(out).toContain('out of date');
    expect(out).toContain('1 of 2 pipeline checks are not green');
    expect(lines(rollup([r('A', 'green')], null, NOW - 25 * H))).toContain('All clear');
  });
  it('counts the stale-verdict check in the headline denominator, never printing more bad than total', () => {
    const allRed = rollup([r('A', 'red'), r('B', 'red')], null, NOW - 30 * H);
    expect(lines(allRed)).toContain('3 of 3 pipeline checks are not green');
    expect(lines(rollup([r('A', 'green')], null, NOW))).toContain('all 2 pipeline checks are green');
  });
  it('renders red when there is no cache at all', () => {
    expect(lines(null)).toContain('🔴 **Needs attention**');
  });
  it('escapes angle brackets in a line', () => {
    expect(lines(rollup([r('A', 'yellow', 'a <script> b')], null, NOW))).not.toContain('<script>');
  });
});

describe('status page integration', () => {
  const data = (health: unknown) => ({
    haMarkdown: '', mergedPrs: [], openPrs: [], plan: null, posted: [], draftPrs: [], metricsLatest: null, metricsPrior: null,
    note: { text: '', date: '' }, ping: null, warnings: [], health,
  });
  it('renders the health section first, before Needs you, and keeps its marker', () => {
    const cache = rollup([r('A', 'yellow')], null, NOW);
    const page = renderStatusPage(data(cache), { now: NOW, repo: 'o/r' });
    expect(page.indexOf('## 🚦 Pipeline health')).toBeGreaterThan(0);
    expect(page.indexOf('## 🚦 Pipeline health')).toBeLessThan(page.indexOf('## 🙋 Needs you'));
    expect(readHealth(page)).toEqual(cache);
  });
  it('shows a stale cache red on the page', () => {
    const page = renderStatusPage(data(rollup([r('A', 'green')], null, NOW - 30 * H)), { now: NOW, repo: 'o/r' });
    expect(page).toContain('🔴 **Needs attention**');
  });
  it('omits the section only when no health data was supplied at all', () => {
    expect(renderStatusPage(data(undefined), { now: NOW, repo: 'o/r' })).not.toContain('Pipeline health');
    expect(renderStatusPage(data(null), { now: NOW, repo: 'o/r' })).toContain('no pipeline verdict');
  });
});

describe('collectAll', () => {
  it('turns a throwing collector into null for that input only and logs without the url', async () => {
    const logs: string[] = [];
    const out = await collectAll({
      ok: async () => ({ fine: true }),
      boom: async () => { throw new Error('GET https://example.com/secret failed'); },
    }, (l: string) => logs.push(l));
    expect(out).toEqual({ ok: { fine: true }, boom: null });
    expect(logs.join(' ')).toContain('boom');
    expect(logs.join(' ')).not.toContain('example.com');
  });
});

describe('unreadable records', () => {
  it('parseRecord flags bad JSON and non-objects instead of throwing', () => {
    expect(parseRecord('f.json', '{nope')).toEqual({ file: 'f.json', bad: true });
    expect(parseRecord('f.json', '')).toEqual({ file: 'f.json', bad: true });
    expect(parseRecord('f.json', 'null')).toEqual({ file: 'f.json', bad: true });
    expect(parseRecord('f.json', '{"a":1}')).toEqual({ file: 'f.json', json: { a: 1 } });
  });
  it('unionSocial skips a bad record, counts it once, and prefers a good copy from the other side', () => {
    const ledger = [parseRecord('social/posted/a.json', '{bad'), parseRecord('social/posted/b.json', '{bad'), parseRecord('social/failed/c.json', '{"platform":"x","scheduledAt":"2026-12-01T00:00:00Z"}')];
    const main = [parseRecord('social/posted/a.json', '{"platform":"x","postedAt":"2026-12-01T10:00:00Z"}')];
    const out = unionSocial(ledger, main);
    expect(out.skipped).toBe(1);
    expect(out.posted).toEqual([{ platform: 'x', postedAt: '2026-12-01T10:00:00Z' }]);
    expect(out.failed).toHaveLength(1);
  });
});

describe('unionSocial and parseCatFile', () => {
  it('unions ledger and main by file, keeping a ledger-only record, and picks the failure timestamp', () => {
    const ledger = [
      { file: 'social/posted/a-x.json', json: { platform: 'x', postedAt: '2026-12-01T10:00:00Z' } },
      { file: 'social/failed/f.json', json: { platform: 'x', lastAttemptAt: '2026-12-01T09:00:00Z', scheduledAt: '2026-11-01T00:00:00Z' } },
    ];
    const main = [
      { file: 'social/posted/a-x.json', json: { platform: 'x', postedAt: '2026-12-01T10:00:00Z' } },
      { file: 'social/posted/b-ig.json', json: { platform: 'instagram', postedAt: '2026-12-01T11:00:00Z' } },
    ];
    const out = unionSocial(ledger, main);
    expect(out.posted).toHaveLength(2);
    expect(out.failed).toEqual([{ platform: 'x', ts: '2026-12-01T09:00:00Z' }]);
  });
  it('parses git cat-file --batch output', () => {
    const buf = Buffer.from('aaa blob 5\nhello\nbbb blob 3\nabc\n');
    const m = parseCatFile(buf);
    expect(m.get('aaa')?.toString()).toBe('hello');
    expect(m.get('bbb')?.toString()).toBe('abc');
  });
});

describe('CLI', () => {
  const collectors = {
    feed: async () => ({ items: [] }), era: async () => null, social: async () => null, queue: async () => null,
    switches: async () => ({}), vaultPrs: async () => null, openPrs: async () => [], alerts: async () => [],
  };
  const apiFor = (body: string) => async () => [{ number: 9, title: 't', html_url: 'u', body, labels: [{ name: 'status-page' }], user: { login: 'x' } }];

  it('dry-run prints the verdict and writes nothing', async () => {
    const out: string[] = [];
    const writes: unknown[] = [];
    const code = await main(['--dry-run'], { env: {}, api: apiFor(''), gh: async (a: unknown) => { writes.push(a); return { stdout: '' }; }, now: NOW, log: (l: string) => out.push(l), collectors });
    expect(code).toBe(0);
    expect(out.join('\n')).toContain('Pipeline health');
    expect(writes).toEqual([]);
  });
  it('apply skips recomputing a green cache under 6h old unless forced', async () => {
    const green = rollup([r('A', 'green')], null, NOW - 2 * H);
    const body = replaceHealth('# T', green);
    const out: string[] = [];
    const calls: string[][] = [];
    const gh = async (a: string[]) => { calls.push(a); return { stdout: '' }; };
    expect(await main(['--apply'], { env: {}, api: apiFor(body), gh, now: NOW, log: (l: string) => out.push(l), collectors })).toBe(0);
    expect(out.join(' ')).toContain('fresh');
    expect(calls).toEqual([]);
  });
});
