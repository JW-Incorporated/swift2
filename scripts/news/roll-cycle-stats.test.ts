import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { sanitizeStats } from '../lib/cycle-stats-sanitize.mjs';
import { MAX_BYTES, MAX_CYCLES, buildPutBody, main, rollCycles, serializeRolling } from './roll-cycle-stats.mjs';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const cycle = (at: string, stats: unknown = { a: 1 }, ok = true) => ({ at, ok, stats });

describe('rollCycles', () => {
  it('appends to an existing list, sorted by at', () => {
    const existing = { version: 1, cycles: [cycle('2026-12-02T09:00:00.000Z')] };
    const out = rollCycles(existing, cycle('2026-12-02T05:00:00Z'), NOW);
    expect(out.version).toBe(1);
    expect(out.cycles.map((c) => c.at)).toEqual(['2026-12-02T05:00:00.000Z', '2026-12-02T09:00:00.000Z']);
  });

  it('drops cycles older than 7 days against a fixed clock', () => {
    const existing = {
      version: 1,
      cycles: [cycle('2026-11-25T11:59:59.000Z'), cycle('2026-11-25T12:00:00.000Z'), cycle('2026-11-20T00:00:00.000Z')],
    };
    const out = rollCycles(existing, cycle('2026-12-02T11:00:00Z'), NOW);
    expect(out.cycles.map((c) => c.at)).toEqual(['2026-11-25T12:00:00.000Z', '2026-12-02T11:00:00.000Z']);
  });

  it('caps at 300, keeping the newest', () => {
    const many = Array.from({ length: 450 }, (_, i) => cycle(new Date(NOW - (450 - i) * 60_000).toISOString(), { i }));
    const out = rollCycles({ version: 1, cycles: many }, cycle(new Date(NOW).toISOString(), { i: 999 }), NOW);
    expect(out.cycles).toHaveLength(MAX_CYCLES);
    expect(out.cycles.at(-1)?.stats).toEqual({ i: 999 });
    expect(out.cycles[0]?.stats).toEqual({ i: 151 });
  });

  it('starts fresh from a corrupt or missing existing file', () => {
    for (const bad of [undefined, null, 'garbage', { version: 1 }, { cycles: 'x' }, []]) {
      expect(rollCycles(bad, cycle('2026-12-02T11:00:00Z'), NOW).cycles).toHaveLength(1);
    }
  });

  it('re-sanitizes a poisoned new cycle and poisoned history', () => {
    const poisoned = cycle('2026-12-02T11:00:00Z', { n: 2, headline: 'Secret headline', list: ['x'], map: { u: 'http://x', k: 1 } });
    const existing = { version: 1, cycles: [cycle('2026-12-02T10:00:00Z', { title: 'Old headline', c: 1 }), { bogus: true }] };
    const out = rollCycles(existing, { ...poisoned, extra: 'leak' }, NOW);
    expect(JSON.stringify(out)).not.toMatch(/headline|http|leak|Secret/);
    expect(out.cycles.map((c) => c.stats)).toEqual([{ c: 1 }, { n: 2, map: { k: 1 } }]);
  });
});

describe('serializeRolling', () => {
  it('emits parseable JSON with one cycle per line', () => {
    const rolled = rollCycles(undefined, cycle('2026-12-02T11:00:00Z'), NOW);
    const text = serializeRolling(rolled);
    expect(JSON.parse(text)).toEqual(rolled);
    expect(text.trimEnd().split('\n')).toHaveLength(3);
  });
});

const fullStats = (i: number) => ({
  sourcesPolled: 34, itemsIngested: 120 + i, newStories: 40, storiesClassified: 40, storiesVerified: 12,
  clustersConsidered: 30, extracted: 9, screenedOut: 2, skipped: 1, deferred: 3, dedupeMerged: 1,
  dedupeDiscarded: 2, dedupeDiscardReasons: { duplicate_of_moment: 1, legacy_item_vs_v2_original: 1, no_new_info: 2 },
  dedupeHeld: 0, attachedToVideo: 1, v2Held: 5, dailyTextCapHeld: 0, v2Deferred: 1, v2MissingFacts: 0, v2GaveUp: 1,
  v2GaveUpReasons: { writer_deferred: 1, judge_deferred: 2, 'writing_gate:lead_style': 1 },
  writerBudgetExhausted: false, heldImagesChecked: 4, heldImagesPublished: 1,
  heldPassReasons: { 'not_notable:minor_celebrity_news': 3, 'same_event_gate:unsure': 2, below_tier_floor: 4, daily_text_cap: 1, 'judge_below_bar:voice': 2 },
  embedsChecked: 2, embedsAttached: 1, embedsCleared: 0, embedPassWarnings: 0,
  significanceHeld: { 'not_notable:gossip': 3, 'not_notable:celebrity_relationship': 2, 'not_notable:no_taylor_link': 4 },
  significanceDeferred: 0, significanceFallback: 0, significanceBudgetExhausted: false, tier2CapHeld: 1,
  tierCounts: { '1': 2, '2': 5, '3': 6 }, theoriesUpserted: 0, theoryHoldReasons: { redline: 1, no_image: 2 },
  gnewsResolved: 5, gnewsUnresolved: 1, imageResolved: 3, imageGnewsUnresolved: 0, imageFetchFailed: 1, imageNoOg: 2,
  imageHostNotAllowlisted: 1, imageRejectedHosts: { 'gossip.example.com': 2, 'tabloid.example.org': 1 },
  errorCount: 0, schemaPending: 0, realErrors: 0, sourceWarnings: 2, warningCount: 2,
});

describe('put body and size headroom', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const uncapped = (n: number) =>
    serializeRolling({
      version: 1,
      cycles: Array.from({ length: n }, (_, i) => ({
        at: new Date(now - (n - i) * 60_000).toISOString(),
        ok: true,
        stats: sanitizeStats(fullStats(i)),
      })),
    });
  const build = (n: number) => {
    let rolling = { version: 1, cycles: [] as unknown[] };
    for (let i = 0; i < n; i++) {
      const at = new Date(now - (n - i) * 60_000).toISOString();
      rolling = rollCycles(rolling, { at, ok: true, stats: fullStats(i) }, now);
    }
    return serializeRolling(rolling as ReturnType<typeof rollCycles>);
  };

  it('keeps a worst-case file well under the 1 MB Contents API read limit', () => {
    const fat = { ...fullStats(0), ...Object.fromEntries(Array.from({ length: 150 }, (_, k) => [`extra_counter_${'x'.repeat(60)}_${k}`, k])) };
    const cycles = Array.from({ length: 450 }, (_, i) => ({ at: new Date(now - (450 - i) * 60_000).toISOString(), ok: true, stats: fat }));
    const out = rollCycles({ version: 1, cycles: cycles.slice(0, -1) }, cycles[449], now);
    const size = Buffer.byteLength(serializeRolling(out));
    expect(size).toBeLessThanOrEqual(MAX_BYTES);
    expect(out.cycles.length).toBeLessThan(MAX_CYCLES);
    expect(out.cycles.at(-1)?.at).toBe(cycles[449].at);
  });

  it('builds a body that parses and decodes back to the rolled file byte for byte', () => {
    const text = build(MAX_CYCLES);
    const sizes: Record<string, number> = {
      cycles168: Buffer.byteLength(uncapped(168)),
      cycles300: Buffer.byteLength(text),
      cycles400: Buffer.byteLength(uncapped(400)),
    };
    console.log(`rolled size bytes: ${JSON.stringify(sizes)}`);
    const dir = mkdtempSync(join(tmpdir(), 'put-body-'));
    writeFileSync(join(dir, 'rolled.json'), text);
    expect(main(['--put-body', join(dir, 'rolled.json'), join(dir, 'body.json'), 'abc123'])).toBe(0);
    const body = JSON.parse(readFileSync(join(dir, 'body.json'), 'utf8'));
    expect(body).toMatchObject({ message: 'chore(news): roll cycle stats', branch: 'news-digest', sha: 'abc123' });
    expect(Buffer.from(body.content, 'base64').toString('utf8')).toBe(text);
    expect(Buffer.byteLength(JSON.stringify(body))).toBeGreaterThan(128 * 1024);
    expect(sizes.cycles300).toBeLessThan(MAX_BYTES);
  });

  it('omits sha and uses the seed message when no sha is given', () => {
    const body = buildPutBody('{}');
    expect(body).toEqual({ message: 'chore(news): seed cycle stats', branch: 'news-digest', content: Buffer.from('{}').toString('base64') });
    expect(buildPutBody('{}', '')).not.toHaveProperty('sha');
  });
});

describe('main', () => {
  const dir = mkdtempSync(join(tmpdir(), 'roll-cycle-stats-'));
  const p = (name: string) => join(dir, name);

  it('writes the rolled file and keeps history from the existing file', () => {
    writeFileSync(p('existing.json'), serializeRolling(rollCycles(undefined, cycle('2026-12-02T08:00:00Z'), NOW)));
    writeFileSync(p('new.json'), JSON.stringify(cycle('2026-12-02T11:00:00Z', { z: 1 })));
    expect(main([p('existing.json'), p('new.json'), p('out.json')], NOW)).toBe(0);
    expect(JSON.parse(readFileSync(p('out.json'), 'utf8')).cycles).toHaveLength(2);
  });

  it('exits 0 and writes nothing when the new cycle file is missing or unusable', () => {
    expect(main([p('existing.json'), p('absent.json'), p('out2.json')], NOW)).toBe(0);
    writeFileSync(p('bad.json'), 'not json');
    expect(main([p('existing.json'), p('bad.json'), p('out2.json')], NOW)).toBe(0);
    expect(existsSync(p('out2.json'))).toBe(false);
  });

  it('starts fresh when the existing file is corrupt', () => {
    writeFileSync(p('corrupt.json'), '{{{');
    expect(main([p('corrupt.json'), p('new.json'), p('out3.json')], NOW)).toBe(0);
    expect(JSON.parse(readFileSync(p('out3.json'), 'utf8')).cycles).toHaveLength(1);
  });

  it('returns a usage error without enough arguments', () => {
    expect(main(['only-one'], NOW)).toBe(2);
  });
});

describe('plain node entry (how the workflow runs it)', () => {
  const script = join(__dirname, 'roll-cycle-stats.mjs');

  it('prints usage and exits non-zero with no args', () => {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/usage: node scripts\/news\/roll-cycle-stats\.mjs/);
  });

  it('rolls a cycle end to end', () => {
    const dir = mkdtempSync(join(tmpdir(), 'roll-cycle-stats-e2e-'));
    const now = new Date().toISOString();
    writeFileSync(join(dir, 'new.json'), JSON.stringify({ at: now, ok: false, stats: {} }));
    const r = spawnSync(process.execPath, [script, join(dir, 'none.json'), join(dir, 'new.json'), join(dir, 'out.json')], {
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')).cycles[0].ok).toBe(false);
  });
});
