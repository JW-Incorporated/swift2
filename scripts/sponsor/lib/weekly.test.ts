// The switch that keeps the sponsor section out of the weekly evidence until the owner says yes.
// Spec: docs/specs/2026-12-24-sponsor.md.
import { describe, expect, it } from 'vitest';
import { collect } from '../../marjorie/growth-data.mjs';
import { BOOL_SWITCHES, validate } from '../../ops/set-switch.mjs';
import { checkout } from './checkout.test-helper';
import { readCommitted, readPrograms } from './read.mjs';
import { sponsorTrackerEnabled, weeklySponsorSection } from './weekly.mjs';

describe('SPONSOR_TRACKER_ENABLED', () => {
  it('is on only for the exact text "true", and agents may set it either way with a reason', () => {
    for (const value of [undefined, '', 'false', 'TRUE', '1', 'yes']) expect(sponsorTrackerEnabled({ SPONSOR_TRACKER_ENABLED: value })).toBe(false);
    expect(sponsorTrackerEnabled({ SPONSOR_TRACKER_ENABLED: 'true' })).toBe(true);
    expect(BOOL_SWITCHES.has('SPONSOR_TRACKER_ENABLED')).toBe(true);
    expect(validate('SPONSOR_TRACKER_ENABLED', 'true', 'the owner said yes')).toBeNull();
    expect(validate('SPONSOR_TRACKER_ENABLED', 'false', 'paused')).toBeNull();
    expect(validate('SPONSOR_TRACKER_ENABLED', 'true', '')).toMatch(/reason/);
  });

  it('off, the weekly evidence has no sponsor section and is what it was', async () => {
    const root = checkout(4);
    const base = { root, nowMs: Date.parse('2026-12-24T12:00:00Z'), noGh: true };
    const off = await collect({ ...base, env: {} });
    expect('sponsor' in off).toBe(false);
    expect(JSON.stringify(await collect({ ...base, env: { SPONSOR_TRACKER_ENABLED: 'false' } }))).toBe(JSON.stringify(off));
    const on = await collect({ ...base, env: { SPONSOR_TRACKER_ENABLED: 'true' } });
    const { sponsor, ...rest } = on;
    expect(JSON.stringify(rest)).toBe(JSON.stringify(off));
    expect(sponsor).toMatchObject({ asOf: '2026-12-24', fired: [] });
    expect(sponsor.note).toMatch(/owner's calls/);
    expect(sponsor.programs.map((p: { id: string }) => p.id)).toContain('tiktok-creator-rewards');
  });

  it('on, the section reads only the dated snapshots, so a stray file cannot fire a trigger', async () => {
    const on = await collect({ root: checkout(4), nowMs: Date.parse('2026-12-24T12:00:00Z'), noGh: true, env: { SPONSOR_TRACKER_ENABLED: 'true' } });
    expect(on.sponsor.nearest).toMatchObject({ program: 'brand-deals-nano', current: 11, target: 1000 });
  });

  it('on, the section says what fired', () => {
    const { snapshots, postMetrics } = readCommitted(checkout(1200));
    const s = weeklySponsorSection({ snapshots, postMetrics, programs: readPrograms() });
    expect(s.fired).toEqual(['kit-floor', 'program-eligible']);
    expect(s.nearest).toMatchObject({ program: 'brand-deals-micro', current: 1200, target: 10000 });
  });
});
