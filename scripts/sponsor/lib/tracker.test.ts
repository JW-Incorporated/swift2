// The sponsor threshold tracker: metrics from committed snapshots, distance to each program, the
// arrival date at today's pace, and the three triggers. Spec: docs/specs/2026-12-24-sponsor.md.
import { describe, expect, it } from 'vitest';
import { addDays, cleanSnapshots, followerSeries, metricsFrom, ratePerDay, windowTotal } from './metrics.mjs';
import { arrival, arrivalText, buildTracker, evaluateProgram, evaluateRequirement, nearest, renderTrackerMarkdown } from './tracker.mjs';

const snap = (date: string, followers: Record<string, number | null>) => ({ date, followers });
const SERIES = [
  snap('2026-01-01', { instagram: 100, facebook: 8, x: null }),
  snap('2026-03-02', { instagram: 400, facebook: 8, x: 2 }),
  snap('2026-04-11', { instagram: 600, facebook: 8, x: 2 }),
];
const PROGRAMS = {
  checkedOn: '2026-04-01',
  kitFloor: { metric: 'followers.largest', target: 1000, why: 'too small' },
  programs: [
    { id: 'ig', platform: 'instagram', name: 'IG', pays: 'p', source: 's', sourceKind: 'official', requirements: [{ metric: 'followers.instagram', label: 'followers', target: 1000 }], blockers: ['b'] },
    { id: 'tt', platform: 'tiktok', name: 'TT', pays: 'p', source: 's', sourceKind: 'secondary', requirements: [{ metric: 'followers.tiktok', label: 'followers', target: 10000 }, { metric: 'views30d.tiktok', label: 'views', target: 1000 }] },
    { id: 'fb', platform: 'facebook', name: 'FB', pays: 'p', source: 's', sourceKind: 'official', inviteOnly: true, requirements: [] },
  ],
};

describe('metrics from committed snapshots', () => {
  it('keeps one snapshot a day, oldest first, and drops what is not a snapshot', () => {
    const out = cleanSnapshots([snap('2026-02-02', { x: 1 }), { date: 'groups' }, null, snap('2026-02-01', { x: 0 }), snap('2026-02-02', { x: 5 })]);
    expect(out.map((s) => [s.date, s.followers.x])).toEqual([['2026-02-01', 0], ['2026-02-02', 5]]);
  });

  it('a day the platform gave no number is left out, never read as zero', () => {
    expect(followerSeries(SERIES, 'x')).toEqual([{ date: '2026-03-02', value: 2 }, { date: '2026-04-11', value: 2 }]);
    expect(metricsFrom({ snapshots: SERIES, postMetrics: [] }).values['followers.tiktok']).toBeNull();
  });

  it('measures the pace over the window asked for, and over the whole series', () => {
    const points = followerSeries(SERIES, 'instagram');
    expect(ratePerDay(points, 30)).toMatchObject({ perDay: 5, days: 40, from: { date: '2026-03-02' } });
    expect(ratePerDay(points)).toMatchObject({ perDay: 5, days: 100, from: { date: '2026-01-01' } });
    expect(ratePerDay(points, 365)).toBeNull();
    expect(ratePerDay([{ date: '2026-01-01', value: 3 }])).toBeNull();
  });

  it('sums views only for that platform, inside the window, up to the end of the as-of day', () => {
    const rows = [
      { platform: 'tiktok', postedAt: '2026-04-11T23:00:00Z', views: 100 },
      { platform: 'tiktok', postedAt: '2026-03-13T00:00:00Z', views: 20 },
      { platform: 'tiktok', postedAt: '2026-03-12T23:59:59Z', views: 5000 },
      { platform: 'tiktok', postedAt: '2026-04-12T00:00:00Z', views: 7000 },
      { platform: 'tiktok', postedAt: '2026-04-01T00:00:00Z', views: null },
      { platform: 'instagram', postedAt: '2026-04-01T00:00:00Z', views: 900 },
    ];
    expect(windowTotal(rows, { platform: 'tiktok', field: 'views', asOf: '2026-04-11', days: 30 })).toEqual({ total: 120, pieces: 2 });
    expect(windowTotal(rows, { platform: 'youtube', field: 'views', asOf: '2026-04-11', days: 30 })).toBeNull();
  });

  it('takes the newest snapshot as today and names the largest account', () => {
    const m = metricsFrom({ snapshots: SERIES, postMetrics: [] });
    expect(m.asOf).toBe('2026-04-11');
    expect(m.largest).toBe('instagram');
    expect(m.values['followers.largest']).toBe(600);
    expect(m.values['impressions90d.x']).toBeNull();
    expect(addDays('2026-12-24', 8)).toBe('2027-01-01');
  });
});

describe('distance and arrival', () => {
  const metrics = metricsFrom({ snapshots: SERIES, postMetrics: [{ platform: 'tiktok', postedAt: '2026-04-10T00:00:00Z', views: 250 }] });

  it('gives the gap, the share and the date today\'s pace arrives', () => {
    const r = evaluateRequirement({ metric: 'followers.instagram', label: 'followers', target: 1000 }, metrics);
    expect(r).toMatchObject({ current: 600, gap: 400, share: 0.6, status: 'approaching', perDayForOneYear: 1.1 });
    expect(r.eta.whole).toMatchObject({ never: false, days: 80, date: '2026-06-30', perDay: 5 });
  });

  it('never invents a date for a count that is not growing', () => {
    const r = evaluateRequirement({ metric: 'followers.facebook', label: 'followers', target: 100 }, metrics);
    expect(r.status).toBe('far');
    expect(r.eta.whole).toMatchObject({ never: true });
    expect(r.eta.whole.date).toBeUndefined();
    expect(arrivalText(r.eta.whole)).toMatch(/^never/);
  });

  it('gives years, not a date, when the arrival is past ten years', () => {
    const a = arrival(9996, { perDay: 4 / 159, days: 159 }, '2026-12-24');
    expect(a).toMatchObject({ never: false, date: null });
    expect(Math.round(a.years)).toBe(1088);
    expect(arrivalText(a)).toMatch(/about 1,088 years/);
  });

  it('a number nobody collects is "not collected", not zero and not met', () => {
    expect(evaluateRequirement({ metric: 'followers.tiktok', label: 'followers', target: 1 }, metrics)).toMatchObject({ status: 'not-collected', current: null, gap: null, eta: null });
  });

  it('a ceiling can show a bar is not met, never that it is met or half way', () => {
    const x = { metric: 'followers.x', label: 'verified followers', target: 4, ceilingOnly: true };
    expect(evaluateRequirement({ ...x, target: 3 }, metrics)).toMatchObject({ current: 2, status: 'far', share: 0.6667, ceilingOnly: true });
    expect(evaluateRequirement({ ...x, target: 2 }, metrics)).toMatchObject({ current: 2, status: 'not-collected', gap: null });
    expect(evaluateRequirement({ ...x, target: 3, ceilingOnly: false }, metrics).status).toBe('approaching');
    const programs = { ...PROGRAMS, programs: [{ id: 'x', platform: 'x', name: 'X', pays: 'p', source: 's', sourceKind: 'secondary', requirements: [{ ...x, target: 3 }] }] };
    const t = buildTracker({ metrics, programs });
    expect(t.fired).not.toContain('approaching');
    expect(t.nearest).toBeNull();
    expect(buildTracker({ metrics, programs: { ...programs, programs: [{ ...programs.programs[0], requirements: [{ ...x, target: 2 }] }] } }).fired).not.toContain('program-eligible');
  });

  it('a views total has a multiple and no arrival date', () => {
    expect(evaluateRequirement({ metric: 'views30d.tiktok', label: 'views', target: 1000 }, metrics)).toMatchObject({ current: 250, multiple: 4, eta: null, status: 'far' });
  });

  it('a program is eligible only when every number is met, and an invite-only one never is', () => {
    const met = metricsFrom({ snapshots: [snap('2026-04-11', { instagram: 1000 })], postMetrics: [] });
    expect(evaluateProgram(PROGRAMS.programs[0], met).status).toBe('eligible');
    expect(evaluateProgram(PROGRAMS.programs[0], metrics).status).toBe('not-yet');
    expect(evaluateProgram(PROGRAMS.programs[1], met).status).toBe('not-yet');
    expect(evaluateProgram(PROGRAMS.programs[2], met).status).toBe('invite-only');
  });
});

describe('the tracker', () => {
  it('fires nothing while every account is small, and names the nearest open requirement', () => {
    const t = buildTracker({ metrics: metricsFrom({ snapshots: [snap('2026-04-01', { instagram: 4, facebook: 11, x: 1 })], postMetrics: [] }), programs: PROGRAMS });
    expect(t.fired).toEqual([]);
    expect(t.nearest).toMatchObject({ program: 'ig', current: 4, target: 1000 });
    expect(nearest([])).toBeNull();
  });

  it('fires "approaching" at half way, then the kit floor and "eligible" at the target', () => {
    const at = (instagram: number) => buildTracker({ metrics: metricsFrom({ snapshots: [snap('2026-04-01', { instagram })], postMetrics: [] }), programs: PROGRAMS }).fired;
    expect(at(499)).toEqual([]);
    expect(at(500)).toEqual(['approaching']);
    expect(at(1000)).toEqual(['kit-floor', 'program-eligible']);
  });

  it('renders the same page from the same input, with every program and its source', () => {
    const build = () => renderTrackerMarkdown(buildTracker({ metrics: metricsFrom({ snapshots: SERIES, postMetrics: [] }), programs: PROGRAMS }));
    const page = build();
    expect(build()).toBe(page);
    expect(page).toContain('Follower numbers as of 2026-04-11');
    expect(page).toContain('600 of 1,000 (60.00%), 400 short');
    expect(page).toContain('**not collected**');
    expect(page).toContain('Status: **invite-only**');
    expect(page).toContain('**FIRED**: A requirement is at least halfway there');
  });
});
