'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { parseSkyHash, skyHash, type SkyData, type SkyLayer } from '@/lib/longlive/sky-data';
import { SkyCard } from './SkyCard';
import { SkyDay, SkyEras, SkyLayers, SkyTools } from './SkyControls';
import { SKY_BOX, SkyFrame } from './SkyFrame';
import type { SkyPick } from './sky-draw';
import { saveSkyPicture, skyCaption } from './sky-export';
import { layerStars, relatedStars, starBySlug, tappedAt } from './sky-select';
import { fitView, isOnScreen, nearestPoint, viewOn } from './sky-view';
import { useSkyCamera, type Camera } from './use-sky-camera';
import { useSkyPainter } from './use-sky-painter';

// The Sky itself (docs/specs/2026-12-23-the-sky.md): one canvas, the layer chips over it and the
// card beside it. Loaded on demand by `SkyStage`; the page works without it.

const NONE: readonly number[] = [];
/** How close a tap must land to pick something, in pixels: a thumb gets more room than a mouse. */
const REACH = { touch: 30, mouse: 16, hover: 12 };
/** How far in a link to a star or an era flies. */
const STAR_ZOOM = 3.2;
const ERA_ZOOM = 2.6;

export default function SkyCanvas({ data, intro }: { data: SkyData; intro: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fontProbe = useRef<HTMLSpanElement>(null);
  const cameraRef = useRef<Camera | null>(null);
  const [layer, setLayer] = useState<SkyLayer>({ kind: 'none' });
  const [selected, setSelected] = useState(-1);
  const [pick, setPick] = useState<SkyPick | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [saving, setSaving] = useState(false);
  /** The era a link or a chip flew to, and whether the link's own view has been read yet. */
  const [era, setEra] = useState<string>();
  const [ready, setReady] = useState(false);
  const [lost, setLost] = useState(false);
  const [still] = useState(
    () =>
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const adjacency = useMemo(() => relatedStars(data), [data]);
  const lit = useMemo(() => layerStars(data, layer), [data, layer]);
  const related = selected >= 0 ? (adjacency[selected] ?? NONE) : NONE;
  const painter = useSkyPainter(canvasRef, cameraRef, data, still);
  const { requestDraw, show, setHover, growIn, readFonts } = painter;

  const choose = useCallback(
    (star: number, fly = true) => {
      setSelected(star);
      setPick(null);
      setLost(false);
      const camera = cameraRef.current;
      const s = data.stars[star];
      if (!camera || !s || !fly) return;
      const zoom = camera.view.current.k / fitView(camera.size.current).k;
      if (!isOnScreen(camera.view.current, camera.size.current, s.x, s.y, 36)) {
        camera.flyTo(viewOn(camera.size.current, s.x, s.y, Math.max(zoom, 1)));
      }
    },
    [data],
  );

  const onTap = useCallback(
    (sx: number, sy: number, touch: boolean) => {
      const camera = cameraRef.current;
      if (!camera) return;
      const reach = touch ? REACH.touch : REACH.mouse;
      const { view, size } = camera;
      const hit = tappedAt(data, layer.kind, lit.lit, view.current, size.current, sx, sy, reach);
      if (hit?.kind === 'star') {
        choose(hit.index, false);
        // On a phone the card is under the sky: bring its link into view, and no further.
        requestAnimationFrame(() =>
          document
            .querySelector('[data-sky-read]')
            ?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }),
        );
        return;
      }
      setSelected(-1);
      setPick(hit ? { kind: hit.kind, index: hit.index } : null);
      if (hit) setLost(false);
    },
    [choose, data, layer.kind, lit.lit, still],
  );

  const camera = useSkyCamera(
    canvasRef,
    {
      onChange: requestDraw,
      onTap,
      onZoomed: setZoomed,
      // The era in the address is where a link or a chip flew to; a view moved by hand is not it.
      onHand: () => setEra(undefined),
      onHover(point) {
        const cam = cameraRef.current;
        const star =
          point && cam
            ? nearestPoint(data.stars, cam.view.current, cam.size.current, ...point, REACH.hover)
            : -1;
        if (setHover(star) && canvasRef.current) {
          canvasRef.current.style.cursor = star >= 0 ? 'pointer' : '';
        }
      },
    },
    still,
  );
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  // What React knows is handed to the painter, which asks for a frame.
  useEffect(() => {
    show({
      layer: layer.kind,
      lit: lit.lit,
      path: lit.path,
      dim: lit.dim,
      selected,
      related,
      pick,
    });
  }, [layer, lit, selected, related, pick, show]);

  const turnOn = useCallback(
    (next: SkyLayer) => {
      setLayer(next);
      setPick(null);
      setLost(false);
      if (next.kind === 'thread' || next.kind === 'day') setSelected(-1);
      if (next.kind !== 'none') {
        camera.reset();
        setEra(undefined);
      }
      growIn(next.kind !== 'none');
    },
    [camera, growIn],
  );

  // Whatever the link asked to see, once, when the sky first appears.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    readFonts(fontProbe.current);
    const asked = parseSkyHash(window.location.hash);
    const layer = asked.layer;
    const noThread = layer?.kind === 'thread' && !data.threads.some((t) => t.id === layer.id);
    if (layer && !noThread) turnOn(layer);
    const star = asked.star ? starBySlug(data, asked.star) : -1;
    const flown = asked.era ? data.eras.find((e) => e.id === asked.era) : undefined;
    const { size } = camera;
    if (star >= 0) {
      setSelected(star);
      camera.flyTo(viewOn(size.current, data.stars[star]!.x, data.stars[star]!.y, STAR_ZOOM), 900);
    } else if (flown) {
      setEra(flown.id);
      camera.flyTo(viewOn(size.current, flown.cx, flown.cy, ERA_ZOOM), 900);
    }
    // A link to a star, an era or a thread this sky does not have says so, and is not kept.
    setLost(Boolean(noThread || (asked.star && star < 0) || (asked.era && star < 0 && !flown)));
    setReady(true);
  }, [camera, data, readFonts, turnOn]);

  // The address keeps up with the view, so a copied link opens the same sky. It waits for the
  // link's own view to land first, so the address a visitor arrived on is never blanked.
  const slug = selected >= 0 ? data.stars[selected]!.k : undefined;
  useEffect(() => {
    if (!ready) return;
    const hash = skyHash(layer, slug, era);
    const next = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(window.history.state, '', next);
  }, [ready, layer, slug, era]);

  const home = useCallback(() => {
    camera.reset();
    setEra(undefined);
  }, [camera]);
  const zoom = useCallback(
    (factor: number) => {
      camera.zoomBy(factor);
      setEra(undefined);
    },
    [camera],
  );

  const step = useCallback(
    (by: -1 | 1) => {
      const path = lit.path?.includes(selected) ? lit.path : null;
      const next = path ? path[path.indexOf(selected) + by] : selected + by;
      if (next !== undefined && next >= 0 && next < data.stars.length) choose(next);
    },
    [choose, data, lit.path, selected],
  );

  const clear = () => {
    setSelected(-1);
    setPick(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === '+' || e.key === '=') zoom(1.7);
    else if (e.key === '-') zoom(1 / 1.7);
    else if (e.key === '0') home();
    else if (e.key === 'Escape') clear();
    else return;
    e.preventDefault();
  };

  const save = () => {
    const scene = painter.scene();
    if (!scene) return;
    setSaving(true);
    const day = { stars: lit.path?.length ?? 0, window: lit.window };
    void saveSkyPicture(scene, skyCaption(data, layer, day)).finally(() => setSaving(false));
  };

  const eras = (
    <SkyEras
      data={data}
      onEra={(e) => {
        setEra(data.eras[e]!.id);
        camera.flyTo(viewOn(camera.size.current, data.eras[e]!.cx, data.eras[e]!.cy, ERA_ZOOM));
      }}
    />
  );
  const sky = (
    <>
      <SkyLayers data={data} layer={layer} onLayer={turnOn} />
      <div
        role="group"
        tabIndex={0}
        aria-label="The sky. Arrow keys step through the stars, plus and minus zoom, zero shows the whole galaxy."
        onKeyDown={onKeyDown}
        className={`mt-3 ${SKY_BOX} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-accent)]`}
      >
        <span ref={fontProbe} aria-hidden className="font-era absolute size-0 overflow-hidden" />
        <canvas
          ref={canvasRef}
          role="img"
          data-sky-canvas
          aria-label={`A galaxy of ${data.stars.length} stars, one for each story, in ${data.eras.length} eras. The same stories are listed under the sky.`}
          className="block size-full select-none"
          style={{ touchAction: zoomed ? 'none' : 'pan-y' }}
          {...camera.handlers}
        />
        <SkyTools zoomed={zoomed} saving={saving} onZoom={zoom} onReset={home} onSave={save} />
      </div>
      <div className="mt-3 hidden lg:block">{eras}</div>
    </>
  );
  const side = (
    <>
      {lost && (
        <p
          role="status"
          data-sky-lost
          className="mb-3 rounded-lg border border-[color:var(--era-line)] px-4 py-3 text-sm text-[color:var(--era-ink-soft)]"
        >
          That link points to something this sky does not have. Every story is still here: pick a
          star, or find it in the list under the sky.
        </p>
      )}
      <SkyCard
        data={data}
        layer={layer}
        layerStars={lit}
        selected={selected}
        related={related}
        pick={pick}
        onSelect={choose}
        onPick={setPick}
        onStep={step}
        onClear={clear}
      />
      <SkyDay layer={layer} onLayer={turnOn} />
      {/* On a phone the era key sits under the card, so the card is the first thing below the sky. */}
      <div className="lg:hidden">{eras}</div>
    </>
  );
  return <SkyFrame intro={intro} sky={sky} side={side} />;
}
