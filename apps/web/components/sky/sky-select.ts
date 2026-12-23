import { starsOnDay, type SkyData, type SkyLayer } from '@/lib/longlive/sky-data';
import { nearestPoint, type Size, type View } from './sky-view';

// Which stars a layer lights (docs/specs/2026-12-23-the-sky.md). Pure, so each chip's promise is
// tested without a canvas.

/** For each star, the stars the vault says it is related to. */
export function relatedStars(data: SkyData): number[][] {
  const out: number[][] = data.stars.map(() => []);
  for (let i = 0; i + 1 < data.links.length; i += 2) {
    const a = data.links[i]!;
    const b = data.links[i + 1]!;
    out[a]?.push(b);
    out[b]?.push(a);
  }
  return out;
}

export interface LayerStars {
  /** 1 for each star the layer lights; null when the layer lights none in particular. */
  lit: Uint8Array | null;
  /** Stars joined by a line, in order: a thread's or a day's constellation. */
  path: number[] | null;
  /** For a day: how many days either side were taken in. */
  window: number;
  /** True when every star steps back so the layer's own marks can be read. */
  dim: boolean;
}

const NOTHING: LayerStars = { lit: null, path: null, window: 0, dim: false };

function mark(count: number, stars: readonly number[]): Uint8Array {
  const lit = new Uint8Array(count);
  for (const star of stars) lit[star] = 1;
  return lit;
}

export function layerStars(data: SkyData, layer: SkyLayer): LayerStars {
  const count = data.stars.length;
  switch (layer.kind) {
    case 'strings':
      return { ...NOTHING, lit: mark(count, data.links) };
    case 'thread': {
      const thread = data.threads.find((t) => t.id === layer.id);
      return thread ? { ...NOTHING, lit: mark(count, thread.stars), path: thread.stars } : NOTHING;
    }
    case 'day': {
      const found = starsOnDay(data.stars, layer.month, layer.day);
      return { lit: mark(count, found.stars), path: found.stars, window: found.window, dim: false };
    }
    case 'decode':
    case 'eggs':
      return { ...NOTHING, dim: true };
    default:
      return NOTHING;
  }
}

/** The star with this slug, or -1. */
export function starBySlug(data: SkyData, slug: string): number {
  return data.stars.findIndex((star) => star.k === slug);
}

/** What a tap landed on. */
export type Tapped = { kind: 'star' | 'clue' | 'egg'; index: number } | null;

/**
 * What is under a tap at a canvas point, within `reach` pixels. A layer's own marks come first
 * (a clue's diamond, an egg), then the stars the layer lights, then any star.
 */
export function tappedAt(
  data: SkyData,
  layer: SkyLayer['kind'],
  lit: Uint8Array | null,
  view: View,
  size: Size,
  sx: number,
  sy: number,
  reach: number,
): Tapped {
  if (layer === 'decode') {
    const ends = data.clues.flatMap((clue) => [clue.plant, clue.payoff]);
    const end = nearestPoint(ends, view, size, sx, sy, reach);
    if (end >= 0) return { kind: 'clue', index: end >> 1 };
  }
  if (layer === 'eggs') {
    const egg = nearestPoint(data.eggs, view, size, sx, sy, reach);
    if (egg >= 0) return { kind: 'egg', index: egg };
  }
  const own = lit ? nearestPoint(data.stars, view, size, sx, sy, reach, lit) : -1;
  const star = own >= 0 ? own : nearestPoint(data.stars, view, size, sx, sy, reach);
  return star >= 0 ? { kind: 'star', index: star } : null;
}
