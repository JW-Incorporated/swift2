import { longDate, type SkyData, type SkyLayer } from '@/lib/longlive/sky-data';
import type { SkyPick } from './sky-draw';
import type { LayerStars } from './sky-select';

// What the Sky's cards share (docs/specs/2026-12-23-the-sky.md): their type, and the one way a
// story's headline is printed, with its qualifier beside it.

export const ring =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-surface)]';
export const kicker =
  'text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--era-accent-text)]';
export const soft = 'text-sm leading-relaxed text-[color:var(--era-ink-soft)]';
export const heading = 'mt-2 font-era text-2xl font-semibold leading-tight';
export const cta = `inline-flex min-h-11 scroll-mb-6 items-center justify-center whitespace-nowrap rounded-full bg-[color:var(--era-accent)] px-4 py-2 text-sm font-semibold text-[color:var(--era-accent-fg)] transition-opacity hover:opacity-90 ${ring}`;
export const quiet = `inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-full border border-[color:var(--era-line)] px-3.5 py-2 text-sm font-medium transition-colors hover:border-[color:var(--era-accent)] disabled:opacity-40 ${ring}`;
export const rowButton = `block w-full rounded-md px-2 py-1.5 text-left text-sm leading-snug transition-colors hover:bg-[color:var(--era-surface-2)] ${ring}`;

/** "Unconfirmed" / "Debunked" before a sub-confirmed headline: the reader's own chip, without its imports. */
export function Qualifier({ label }: { label?: string }) {
  if (!label) return null;
  return (
    <span
      data-qualifier={label}
      className="mr-2 inline-flex rounded-full border border-dashed border-[color:var(--era-accent-text)] px-1.5 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-widest text-[color:var(--era-accent-text)]"
    >
      {label}
    </span>
  );
}

export interface SkyCardProps {
  data: SkyData;
  layer: SkyLayer;
  layerStars: LayerStars;
  selected: number;
  related: readonly number[];
  pick: SkyPick | null;
  onSelect: (star: number) => void;
  onPick: (pick: SkyPick) => void;
  onStep: (by: -1 | 1) => void;
  onClear: () => void;
}

export function StarLine({
  data,
  star,
  onSelect,
}: {
  data: SkyData;
  star: number;
  onSelect: (star: number) => void;
}) {
  const s = data.stars[star]!;
  return (
    <li>
      <button type="button" className={rowButton} onClick={() => onSelect(star)}>
        <span className="block text-[11px] uppercase tracking-widest text-[color:var(--era-ink-soft)]">
          {longDate(s.d)} · {data.eras[s.e]!.short}
        </span>
        <Qualifier label={s.q} />
        {s.t}
      </button>
    </li>
  );
}
