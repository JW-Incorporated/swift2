import { describe, expect, it } from 'vitest';
import {
  SKY_EXTENT,
  alongEra,
  armPoint,
  dayNumber,
  eraAnchors,
  eraShares,
  seeded,
  seededAcross,
} from './sky-layout';

// The Sky's geometry (docs/specs/2026-12-23-the-sky.md). The arm must read as time, hold every
// star inside the frame, and put a star in the same place on every build.

const radius = (p: { x: number; y: number }) => Math.hypot(p.x, p.y);

describe('the arm', () => {
  it('winds outward: later is always further from the centre', () => {
    let last = -1;
    for (let i = 0; i <= 200; i++) {
      const r = radius(armPoint(i / 200));
      expect(r).toBeGreaterThan(last);
      last = r;
    }
  });

  it('keeps both of its edges inside the model square', () => {
    for (let i = 0; i <= 200; i++) {
      for (const across of [-1, 0, 1]) {
        const p = armPoint(i / 200, across);
        expect(Math.abs(p.x)).toBeLessThanOrEqual(SKY_EXTENT * 1.05);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(SKY_EXTENT * 1.05);
      }
    }
  });

  it('never lets two turns of the arm overlap', () => {
    // One turn on, the inner edge is still outside the outer edge of the turn before.
    for (let i = 0; i <= 100; i++) {
      const s = i / 100;
      const here = armPoint(s);
      const outerEdge = radius(armPoint(s, 1));
      let next = s;
      while (next < 1 && radius(armPoint(next)) < radius(here) + 300) next += 0.005;
      if (next >= 1) break;
      expect(radius(armPoint(next, -1))).toBeGreaterThan(outerEdge);
    }
  });

  it('steps evenly: equal shares of the arm are equal lengths', () => {
    const step = (s: number) => {
      const a = armPoint(s);
      const b = armPoint(s + 0.01);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    expect(step(0.9) / step(0.1)).toBeGreaterThan(0.85);
    expect(step(0.9) / step(0.1)).toBeLessThan(1.15);
  });

  it('clamps a share outside 0 to 1 to the arm’s ends', () => {
    expect(armPoint(-3)).toEqual(armPoint(0));
    expect(armPoint(7)).toEqual(armPoint(1));
  });
});

describe('where a name lands', () => {
  it('is the same every time, and differs by name and by salt', () => {
    expect(seeded('fearless-wins-album-of-the-year')).toBe(
      seeded('fearless-wins-album-of-the-year'),
    );
    expect(seeded('a')).not.toBe(seeded('b'));
    expect(seeded('a', 'x')).not.toBe(seeded('a', 'y'));
  });

  it('spreads names across the whole range', () => {
    const values = Array.from({ length: 2000 }, (_, i) => seeded(`story-${i}`));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    const mean = values.reduce((n, v) => n + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
    expect(values.filter((v) => v < 0.1).length).toBeGreaterThan(120);
    expect(values.filter((v) => v > 0.9).length).toBeGreaterThan(120);
  });

  it('keeps a star between the arm’s edges, more often near the middle', () => {
    const across = Array.from({ length: 2000 }, (_, i) => seededAcross(`story-${i}`));
    expect(Math.min(...across)).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...across)).toBeLessThanOrEqual(1);
    expect(across.filter((v) => Math.abs(v) < 0.5).length).toBeGreaterThan(1200);
  });
});

describe('how the arm is shared between eras', () => {
  it('sums to one and gives a bigger era more', () => {
    const shares = eraShares([
      { count: 40, days: 700 },
      { count: 200, days: 400 },
      { count: 60, days: 700 },
    ]);
    expect(shares.reduce((n, s) => n + s, 0)).toBeCloseTo(1, 10);
    expect(shares[1]).toBeGreaterThan(shares[2]!);
    expect(shares[2]).toBeGreaterThan(shares[0]!);
  });

  it('never squeezes a thin, short era to nothing', () => {
    const shares = eraShares([
      { count: 1, days: 10 },
      { count: 900, days: 5000 },
    ]);
    expect(shares[0]).toBeGreaterThan(0.03);
  });

  it('survives an empty vault', () => {
    expect(eraShares([{ count: 0, days: 0 }])).toEqual([1]);
  });
});

describe('where a date falls in its era', () => {
  const start = dayNumber('2020-01-01');
  const end = dayNumber('2020-12-31');
  const days = ['2020-02-01', '2020-02-01', '2020-02-02', '2020-11-30'].map(dayNumber);
  const anchors = eraAnchors(days, start, end);

  it('never runs backwards, so the arm stays time', () => {
    for (let i = 1; i < anchors.length; i++) {
      expect(anchors[i]![0]).toBeGreaterThanOrEqual(anchors[i - 1]![0]);
      expect(anchors[i]![1]).toBeGreaterThanOrEqual(anchors[i - 1]![1]);
    }
    expect(anchors[0]![1]).toBe(0);
    expect(anchors[anchors.length - 1]![1]).toBe(1);
  });

  it('gives stories of the same week room, where date alone would stack them', () => {
    const byDateAlone = (days[2]! - days[0]!) / (end - start);
    expect(anchors[3]![1] - anchors[1]![1]).toBeGreaterThan(byDateAlone * 20);
  });

  it('places any other date between its neighbours, and clamps one outside the era', () => {
    const mid = alongEra(anchors, dayNumber('2020-06-15'));
    expect(mid).toBeGreaterThan(anchors[3]![1]);
    expect(mid).toBeLessThan(anchors[4]![1]);
    expect(alongEra(anchors, dayNumber('2019-01-01'))).toBe(0);
    expect(alongEra(anchors, dayNumber('2031-01-01'))).toBe(1);
  });

  it('stretches to hold a story dated outside its era’s own dates', () => {
    const early = eraAnchors([start - 100, start + 5], start, end);
    expect(early[0]![0]).toBe(start - 100);
    expect(alongEra(early, start - 100)).toBeGreaterThanOrEqual(0);
  });

  it('holds an era with no stories', () => {
    const empty = eraAnchors([], start, end);
    expect(alongEra(empty, (start + end) / 2)).toBeCloseTo(0.5, 2);
  });
});
