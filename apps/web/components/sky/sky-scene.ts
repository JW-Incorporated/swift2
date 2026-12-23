import type { SkyData, SkyLayer } from '@/lib/longlive/sky-data';
import { fitScale, toScreen, type Size, type View } from './sky-view';

// What one frame of the Sky is drawn from (docs/specs/2026-12-23-the-sky.md).

/** A clue pair or an egg the visitor picked. */
export interface SkyPick {
  kind: 'clue' | 'egg';
  index: number;
}

export interface Scene {
  data: SkyData;
  view: View;
  size: Size;
  layer: SkyLayer['kind'];
  lit: Uint8Array | null;
  path: readonly number[] | null;
  dim: boolean;
  /** The picked star, or -1. */
  selected: number;
  related: readonly number[];
  hover: number;
  pick: SkyPick | null;
  /** 0 to 1: how far the layer's lines have been drawn out. */
  grow: number;
  /** Milliseconds, for the twinkle and the newest star's pulse; 0 holds everything still. */
  time: number;
  headingFont: string;
  bodyFont: string;
}

export const CORE_RADIUS = [3.1, 1.85, 1.05] as const;

/** How big things are drawn for this canvas and zoom: the core radius of a star of each rank. */
export function starScale(scene: Scene): number {
  const screen = Math.min(1.3, Math.max(0.78, Math.min(scene.size.w, scene.size.h) / 640));
  const zoom = Math.min(3.4, Math.sqrt(scene.view.k / fitScale(scene.size)));
  return screen * zoom;
}

export function starRadius(scene: Scene, star: number): number {
  return CORE_RADIUS[scene.data.stars[star]!.m] * starScale(scene);
}

/** Where a point of the model is on the canvas, and the things every part of a frame needs. */
export interface Brush {
  ctx: CanvasRenderingContext2D;
  scene: Scene;
  at: (x: number, y: number) => [number, number];
  /** The galaxy's centre on the canvas: lines bow toward it. */
  cx: number;
  cy: number;
  scale: number;
}

export function brushFor(ctx: CanvasRenderingContext2D, scene: Scene): Brush {
  const at = (x: number, y: number) => toScreen(scene.view, scene.size, x, y);
  const [cx, cy] = at(0, 0);
  return { ctx, scene, at, cx, cy, scale: starScale(scene) };
}
