import { describe, expect, it } from 'vitest';
import type { SkyData, SkyStar } from '@/lib/longlive/sky-data';
import { layerStars, relatedStars, starBySlug, tappedAt } from './sky-select';
import { fitView, toScreen } from './sky-view';

// What each chip lights (docs/specs/2026-12-23-the-sky.md), on a sky small enough to read.

const star = (k: string, d: string, l: string): SkyStar => ({
  x: 0,
  y: 0,
  e: 0,
  m: 2,
  k,
  t: k,
  d,
  l,
  g: [],
  n: 1,
});

export const SMALL_SKY: SkyData = {
  eras: [
    {
      id: 'red',
      name: 'Red',
      short: 'Red',
      years: '2012–2014',
      color: '#d8433a',
      count: 5,
      cx: 0,
      cy: 0,
      glow: [],
    },
  ],
  stars: [
    star('a', '2012-10-22', 'October 22, 2012'),
    star('b', '2013-03-14', 'March 14, 2013'),
    { ...star('c', '2013-03-14', 'March 14, 2013'), q: 'Unconfirmed' },
    star('d', '2014-03-15', 'March 15, 2014'),
    star('e', '2014-08-18', 'August 18, 2014'),
  ],
  links: [0, 2, 2, 3],
  threads: [
    {
      id: 'love-story',
      title: 'Blank Spaces',
      kicker: 'The love story',
      href: '/blank-spaces',
      stars: [1, 3],
    },
  ],
  clues: [
    {
      id: 'clue-one',
      title: 'A clue',
      plant: { x: 10, y: 10, e: 0, when: 'March 2013', near: 1 },
      payoff: { x: 90, y: 90, e: 0, when: 'August 2014' },
      connection: 'One led to the other.',
      confirmed: false,
      days: 522,
    },
  ],
  eggs: [
    {
      id: 'egg-one',
      label: 'An egg',
      kind: 'clue',
      confirmed: true,
      x: 5,
      y: 5,
      e: 0,
      when: '2013',
    },
    {
      id: 'egg-two',
      label: 'Its answer',
      kind: 'payoff',
      confirmed: false,
      x: 50,
      y: 5,
      e: 0,
      when: '2014',
    },
  ],
  eggLinks: [{ a: 0, b: 1, label: 'pays off as' }],
};

describe('strings', () => {
  it('are read both ways: a related story is related back', () => {
    expect(relatedStars(SMALL_SKY)).toEqual([[2], [], [0, 3], [2], []]);
  });
});

describe('what a layer lights', () => {
  const lit = (layer: Parameters<typeof layerStars>[1]) => {
    const out = layerStars(SMALL_SKY, layer);
    return { ...out, lit: out.lit ? [...out.lit] : null };
  };

  it('lights nothing in particular with no layer on', () => {
    expect(lit({ kind: 'none' })).toEqual({ lit: null, path: null, window: 0, dim: false });
  });

  it('lights every star with a string', () => {
    expect(lit({ kind: 'strings' }).lit).toEqual([1, 0, 1, 1, 0]);
  });

  it('lights a thread’s stars and joins them in order', () => {
    expect(lit({ kind: 'thread', id: 'love-story' })).toMatchObject({
      lit: [0, 1, 0, 1, 0],
      path: [1, 3],
    });
    expect(lit({ kind: 'thread', id: 'no-such-thread' })).toEqual({
      lit: null,
      path: null,
      window: 0,
      dim: false,
    });
  });

  it('lights a day’s stories across the years, and says when it looked either side', () => {
    expect(lit({ kind: 'day', month: 3, day: 14 })).toMatchObject({
      lit: [0, 1, 1, 1, 0],
      path: [1, 2, 3],
      window: 1,
    });
    expect(lit({ kind: 'day', month: 6, day: 1 })).toMatchObject({ path: [], window: 3 });
  });

  it('steps every star back for The Decode and The Clue Web', () => {
    expect(lit({ kind: 'decode' })).toMatchObject({ lit: null, dim: true });
    expect(lit({ kind: 'eggs' })).toMatchObject({ lit: null, dim: true });
  });
});

describe('a star named in a link', () => {
  it('is found by its slug, and a name no story has finds nothing', () => {
    expect(starBySlug(SMALL_SKY, 'd')).toBe(3);
    expect(starBySlug(SMALL_SKY, 'constructor')).toBe(-1);
  });
});

describe('what a tap lands on', () => {
  const size = { w: 400, h: 400 };
  const view = fitView(size);
  // The fixture's stars share one spot, so give each its own for this.
  const spread = {
    ...SMALL_SKY,
    stars: SMALL_SKY.stars.map((s, i) => ({ ...s, x: -400 + i * 200, y: -600 })),
  };
  const tap = (
    layer: Parameters<typeof tappedAt>[1],
    lit: Uint8Array | null,
    x: number,
    y: number,
    reach = 16,
  ) => tappedAt(spread, layer, lit, view, size, ...toScreen(view, size, x, y), reach);

  it('is the star under it, and nothing when it lands on empty sky', () => {
    expect(tap('none', null, -195, -598)).toEqual({ kind: 'star', index: 1 });
    expect(tap('none', null, 700, 700)).toBeNull();
  });

  it('prefers a star the layer lights to a nearer one it does not', () => {
    const lit = new Uint8Array([0, 0, 1, 0, 0]);
    expect(tap('thread', lit, -150, -600, 60)).toEqual({ kind: 'star', index: 2 });
    expect(tap('thread', lit, -390, -600, 16)).toEqual({ kind: 'star', index: 0 });
  });

  it('is a clue from either of its ends, only while The Decode is on', () => {
    expect(tap('decode', null, 12, 12)).toEqual({ kind: 'clue', index: 0 });
    expect(tap('decode', null, 88, 91)).toEqual({ kind: 'clue', index: 0 });
    expect(tap('none', null, 12, 12)).toBeNull();
  });

  it('is an egg while The Clue Web is on', () => {
    expect(tap('eggs', null, 49, 6)).toEqual({ kind: 'egg', index: 1 });
    expect(tap('strings', null, 49, 6)).toBeNull();
  });
});
