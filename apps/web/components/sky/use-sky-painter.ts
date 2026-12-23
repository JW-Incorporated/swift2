'use client';

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import type { SkyData } from '@/lib/longlive/sky-data';
import { drawScene, type Scene } from './sky-draw';
import type { Camera } from './use-sky-camera';

// When the Sky draws (docs/specs/2026-12-23-the-sky.md). A frame is drawn only when one is asked
// for: the view moved, the pick changed, a layer is drawing itself out, or the slow twinkle ticks.
// The twinkle has no timer at all while the canvas is off screen, the tab is hidden, or nobody
// has touched the sky for a while, and nothing moves on its own for a visitor who asked for less
// motion.

/** How long a layer's lines take to draw themselves out. */
const GROW_MS = 1500;
/** The twinkle is slow, so four frames a second carry it. */
const TWINKLE_MS = 250;
/** With no input for this long the stars hold still: an open tab left alone costs nothing. */
const REST_MS = 20_000;

/** The part of a frame React decides. */
export type Shown = Pick<Scene, 'layer' | 'lit' | 'path' | 'dim' | 'selected' | 'related' | 'pick'>;

const NOTHING: Shown = {
  layer: 'none',
  lit: null,
  path: null,
  dim: false,
  selected: -1,
  related: [],
  pick: null,
};

export function useSkyPainter(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  cameraRef: RefObject<Camera | null>,
  data: SkyData,
  still: boolean,
) {
  const shown = useRef<Shown>(NOTHING);
  const hover = useRef(-1);
  const grow = useRef(1);
  const growing = useRef(0);
  const frame = useRef(0);
  const twinkle = useRef(0);
  const inView = useRef(false);
  const touched = useRef(0);
  const fonts = useRef({ heading: 'serif', body: 'sans-serif' });

  /** The frame as it stands, for the screen or for the saved picture. */
  const scene = useCallback((): Scene | null => {
    const camera = cameraRef.current;
    if (!camera || camera.size.current.w === 0) return null;
    return {
      data,
      view: camera.view.current,
      size: camera.size.current,
      ...shown.current,
      hover: hover.current,
      grow: grow.current,
      time: still ? 0 : performance.now(),
      headingFont: fonts.current.heading,
      bodyFont: fonts.current.body,
    };
  }, [cameraRef, data, still]);

  const draw = useCallback(() => {
    frame.current = 0;
    const ctx = canvasRef.current?.getContext('2d');
    const next = scene();
    const density = cameraRef.current?.density.current ?? 1;
    if (!ctx || !next) return;
    ctx.setTransform(density, 0, 0, density, 0, 0);
    drawScene(ctx, next);
  }, [cameraRef, canvasRef, scene]);

  const queue = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(draw);
  }, [draw]);

  const rest = useCallback(() => {
    clearInterval(twinkle.current);
    twinkle.current = 0;
  }, []);

  /** Something happened: the stars twinkle again, until REST_MS passes with nothing more. */
  const wake = useCallback(() => {
    touched.current = performance.now();
    if (still || twinkle.current || !inView.current || document.visibilityState !== 'visible')
      return;
    twinkle.current = window.setInterval(() => {
      if (performance.now() - touched.current > REST_MS) rest();
      else queue();
    }, TWINKLE_MS);
  }, [queue, rest, still]);

  const requestDraw = useCallback(() => {
    wake();
    queue();
  }, [queue, wake]);

  const show = useCallback(
    (next: Shown) => {
      shown.current = next;
      requestDraw();
    },
    [requestDraw],
  );

  /** The star under the pointer, or -1. True when it changed. */
  const setHover = useCallback(
    (star: number): boolean => {
      if (star === hover.current) return false;
      hover.current = star;
      requestDraw();
      return true;
    },
    [requestDraw],
  );

  /** A layer was switched: its lines draw themselves out, or simply appear. */
  const growIn = useCallback(
    (animated: boolean) => {
      const run = ++growing.current;
      if (still || !animated) {
        grow.current = 1;
        return requestDraw();
      }
      const start = performance.now();
      const step = (now: number) => {
        if (run !== growing.current) return;
        grow.current = Math.min(1, (now - start) / GROW_MS);
        draw();
        if (grow.current < 1) requestAnimationFrame(step);
      };
      grow.current = 0;
      requestAnimationFrame(step);
    },
    [draw, requestDraw, still],
  );

  /** The canvas writes in the page's own fonts: read them off an element that wears them. */
  const readFonts = useCallback(
    (probe: HTMLElement | null) => {
      if (!probe) return;
      fonts.current = {
        heading: getComputedStyle(probe).fontFamily || 'serif',
        body: getComputedStyle(probe.parentElement ?? probe).fontFamily || 'sans-serif',
      };
      void document.fonts?.ready.then(requestDraw);
    },
    [requestDraw],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const seen = (now: boolean) => {
      inView.current = now;
      if (now) wake();
      else rest();
    };
    const watcher =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => seen(entries.some((e) => e.isIntersecting)))
        : null;
    if (watcher) watcher.observe(canvas);
    else seen(true);
    const onVisibility = () => (document.visibilityState === 'visible' ? wake() : rest());
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('pointermove', wake, { passive: true });
    return () => {
      watcher?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointermove', wake);
      rest();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      growing.current++;
    };
  }, [canvasRef, rest, wake]);

  return { scene, requestDraw, show, setHover, growIn, readFonts };
}
