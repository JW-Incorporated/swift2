// The ad-network gates in the weekly evidence, behind ADS_READINESS_ENABLED
// (docs/specs/2026-12-24-ads.md). Kept apart from growth-data.test.ts, which
// is already past the 300-line file limit.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { collect } from './growth-data.mjs';

const NOW = Date.parse('2026-09-30T12:00:00Z');
const WEEK = { pageviews: 50, visitors: 39 };

/** Vercel Web Analytics, answering every count with one week and every breakdown with one row. */
function fakeAnalytics(week = WEEK) {
  const respond = (data: unknown) => ({
    ok: true,
    status: 200,
    json: async () => ({ version: 1, query: {}, data }),
  });
  return vi.fn(async (url: URL) => {
    const u = new URL(String(url));
    if (u.pathname.endsWith('/count')) return respond(week);
    const key = u.searchParams.get('by') === 'requestPath' ? 'requestPath' : 'referrerHostname';
    return respond([{ [key]: '/', pageviews: week.pageviews, visitors: week.visitors }]);
  });
}

function run(env: Record<string, string>, week = WEEK) {
  return collect({
    root: mkdtempSync(path.join(tmpdir(), 'growth-ads-')),
    nowMs: NOW,
    gh: vi.fn(async () => ({ stdout: '[]' })),
    fetchContent: vi.fn(async () => []),
    env,
    fetchImpl: fakeAnalytics(week) as never,
  });
}

const TOKEN = { VERCEL_TOKEN: 'tok_SECRET', VERCEL_PROJECT_ID: 'prj_1' };

describe('collect() and ADS_READINESS_ENABLED', () => {
  it('adds nothing unless the variable is exactly true', async () => {
    for (const off of [
      {},
      { ADS_READINESS_ENABLED: '' },
      { ADS_READINESS_ENABLED: 'false' },
      { ADS_READINESS_ENABLED: 'TRUE' },
      { ADS_READINESS_ENABLED: '1' },
    ]) {
      const out = await run({ ...TOKEN, ...off });
      expect('money' in out, JSON.stringify(off)).toBe(false);
      expect(out.traffic).toMatchObject({ visitors: 39, pageviews: 50 });
    }
  });

  it('adds the gates for the week collected, and never the token', async () => {
    const on = await run({ ...TOKEN, ADS_READINESS_ENABLED: 'true' });
    expect(on.money.ads).toMatchObject({
      available: true,
      week: { visitors: 39, pageviews: 50 },
      nextGate: { id: 'journey' },
      payoutBand: 'low',
    });
    expect(JSON.stringify(on)).not.toContain('tok_SECRET');
  });

  it('with no traffic collected it says so, and the rest of the evidence is unharmed', async () => {
    const out = await run({ ADS_READINESS_ENABLED: 'true' });
    expect(out.traffic).toBeNull();
    expect(out.money.ads).toMatchObject({ available: false });
    expect(out.followers).toBeDefined();
  });

  it('a week of zero visits reads as no traffic, not as every gate met', async () => {
    const out = await run(
      { ...TOKEN, ADS_READINESS_ENABLED: 'true' },
      { pageviews: 0, visitors: 0 },
    );
    expect(out.money.ads).toMatchObject({
      available: true,
      noTraffic: true,
      nextGate: { id: 'journey' },
    });
    expect(
      out.money.ads.gates.filter((g: { met: boolean }) => g.met).map((g: { id: string }) => g.id),
    ).toEqual(['adsense']);
  });
});
