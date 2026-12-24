'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { SKY_DATA_PATH, type SkyData } from '@/lib/longlive/sky-data';
import { SKY_BOX, SkyFrame } from './SkyFrame';

// The Sky's doorway (docs/specs/2026-12-23-the-sky.md). The page ships only this: when the stage
// nears the viewport it fetches the canvas code and the stars together. Until then, and if either
// fails, the page is still whole: every story is listed under it. Before scripts run the stage
// promises nothing ("841 stars"); it says "Lighting" only once it is.

type Loaded = { Canvas: ComponentType<{ data: SkyData; intro: ReactNode }>; data: SkyData };
type State = { status: 'waiting' | 'loading' | 'failed' } | ({ status: 'ready' } & Loaded);

async function load(): Promise<Loaded> {
  const [code, response] = await Promise.all([import('./SkyCanvas'), fetch(SKY_DATA_PATH)]);
  if (!response.ok) throw new Error(`sky data: ${response.status}`);
  return { Canvas: code.default, data: (await response.json()) as SkyData };
}

/** `intro` is the page's own heading, rendered on the server and placed by the frame. */
export function SkyStage({ stars, intro }: { stars: number; intro: ReactNode }) {
  const holder = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<State>({ status: 'waiting' });

  const start = useCallback(() => {
    setState({ status: 'loading' });
    load().then(
      (loaded) => setState({ status: 'ready', ...loaded }),
      () => setState({ status: 'failed' }),
    );
  }, []);

  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    // A link that names a view (`/sky#star=…`) is a link to the sky itself. Followed from far down
    // another page, the router keeps that page's scroll position, which here is the list.
    const box = node.getBoundingClientRect();
    const offScreen = box.bottom < 0 || box.top > window.innerHeight;
    if (window.location.hash.length > 1 && offScreen) window.scrollTo(0, 0);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          start();
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [start]);

  if (state.status === 'ready') return <state.Canvas data={state.data} intro={intro} />;
  return (
    <SkyFrame
      intro={intro}
      sky={
        <div
          ref={holder}
          data-sky-waiting={state.status}
          className={`${SKY_BOX} flex flex-col items-center justify-center gap-4 bg-[radial-gradient(closest-side,rgba(255,233,196,0.16),rgba(203,162,77,0.05)_45%,transparent_75%)] px-6 text-center`}
        >
          {state.status === 'failed' ? (
            <>
              <p className="max-w-sm text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
                The sky did not load. Every story is still in the list below.
              </p>
              <button
                type="button"
                onClick={start}
                className="min-h-11 rounded-full border border-[color:var(--era-accent)] px-5 text-sm font-semibold text-[color:var(--era-accent-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)]"
              >
                Try again
              </button>
            </>
          ) : (
            <p
              role="status"
              className="text-sm uppercase tracking-[0.2em] text-[color:var(--era-ink-soft)]"
            >
              {state.status === 'loading' ? `Lighting ${stars} stars…` : `${stars} stars`}
            </p>
          )}
        </div>
      }
    />
  );
}
