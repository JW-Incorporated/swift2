'use client';

import { useState } from 'react';
import { MONTH_NAMES, isRealDay, type SkyData, type SkyLayer } from '@/lib/longlive/sky-data';

// The Sky's controls (docs/specs/2026-12-23-the-sky.md): which layer is on, a jump to each era,
// and the day picker. Plain buttons and selects, so all of it works from a keyboard.

const ring =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';
const chip = `shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${ring}`;
const chipOff =
  'border-[color:var(--era-line)] text-[color:var(--era-ink-soft)] hover:border-[color:var(--era-accent)] hover:text-[color:var(--era-ink)]';
const chipOn =
  'border-[color:var(--era-accent)] bg-[color:var(--era-accent)] text-[color:var(--era-accent-fg)]';
const field = `min-h-11 rounded-lg border border-[color:var(--era-line)] bg-[color:var(--era-surface)] px-3 text-sm text-[color:var(--era-ink)] ${ring}`;

const sameLayer = (a: SkyLayer, b: SkyLayer) =>
  a.kind === b.kind && (a.kind !== 'thread' || (b.kind === 'thread' && a.id === b.id));

/** The row of layers over the canvas. One is on at a time; "All stars" is none. */
export function SkyLayers({
  data,
  layer,
  onLayer,
}: {
  data: SkyData;
  layer: SkyLayer;
  onLayer: (layer: SkyLayer) => void;
}) {
  const layers: { label: string; layer: SkyLayer }[] = [
    { label: 'All stars', layer: { kind: 'none' } },
    { label: 'Invisible strings', layer: { kind: 'strings' } },
    ...data.threads.map((thread) => ({
      label: thread.title,
      layer: { kind: 'thread', id: thread.id } as SkyLayer,
    })),
    { label: 'The Decode', layer: { kind: 'decode' } },
    { label: 'The Clue Web', layer: { kind: 'eggs' } },
  ];
  return (
    <div
      role="group"
      aria-label="What the sky shows"
      className="flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
    >
      {layers.map((entry) => {
        const on = sameLayer(entry.layer, layer);
        return (
          <button
            key={entry.label}
            type="button"
            aria-pressed={on}
            className={`${chip} ${on ? chipOn : chipOff}`}
            onClick={() => onLayer(entry.layer)}
          >
            {entry.label}
          </button>
        );
      })}
    </div>
  );
}

/** The twelve eras as a key to the colours, newest last; each flies to its stretch of the arm. */
export function SkyEras({ data, onEra }: { data: SkyData; onEra: (era: number) => void }) {
  return (
    <div role="group" aria-label="Fly to an era" className="flex flex-wrap gap-x-1 gap-y-0.5">
      {data.eras.map((era, e) => (
        <button
          key={era.id}
          type="button"
          onClick={() => onEra(e)}
          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs text-[color:var(--era-ink-soft)] transition-colors hover:text-[color:var(--era-ink)] ${ring}`}
        >
          <span
            aria-hidden
            className="inline-block size-2.5 rounded-full"
            style={{ background: era.color }}
          />
          {era.short}
        </button>
      ))}
    </div>
  );
}

/** "Your day": a month and a day, and the stories of that day in any year light up. */
export function SkyDay({
  layer,
  onLayer,
}: {
  layer: SkyLayer;
  onLayer: (layer: SkyLayer) => void;
}) {
  // Until the visitor picks, the selects show the day the link asked for, else her birthday.
  const [picked, setPicked] = useState<{ month: number; day: number } | null>(null);
  const { month, day } = picked ?? (layer.kind === 'day' ? layer : { month: 12, day: 13 });
  const setMonth = (next: number) => setPicked({ month: next, day });
  const setDay = (next: number) => setPicked({ month, day: next });
  const real = isRealDay(month, day);
  return (
    <div className="era-card rounded-2xl border p-5">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (real) onLayer({ kind: 'day', month, day });
        }}
      >
        <label className="text-xs text-[color:var(--era-ink-soft)]">
          <span className="mb-1 block font-semibold uppercase tracking-widest">Your day</span>
          <select
            aria-label="Month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className={field}
          >
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label="Day of the month"
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          className={field}
        >
          {Array.from({ length: 31 }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={!real}
          data-sky-day
          className={`min-h-11 rounded-full border border-[color:var(--era-accent)] px-4 text-sm font-semibold text-[color:var(--era-accent-text)] transition-colors hover:bg-[color:var(--era-accent)] hover:text-[color:var(--era-accent-fg)] disabled:opacity-40 ${ring}`}
        >
          Light up my day
        </button>
      </form>
      <p className="mt-3 text-xs leading-relaxed text-[color:var(--era-ink-soft)]">
        A birthday, an anniversary, the day you became a fan: every story from that day, in any
        year, becomes its own constellation.
      </p>
    </div>
  );
}

/** The buttons that sit on the canvas itself. */
export function SkyTools({
  zoomed,
  saving,
  onZoom,
  onReset,
  onSave,
}: {
  zoomed: boolean;
  saving: boolean;
  onZoom: (factor: number) => void;
  onReset: () => void;
  onSave: () => void;
}) {
  const tool = `flex size-11 items-center justify-center rounded-full border border-[color:var(--era-line)] bg-[color:var(--era-surface)]/85 text-lg text-[color:var(--era-ink)] backdrop-blur transition-colors hover:border-[color:var(--era-accent)] disabled:opacity-40 ${ring}`;
  return (
    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-end justify-between">
      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        data-sky-save
        className={`pointer-events-auto min-h-11 rounded-full border border-[color:var(--era-line)] bg-[color:var(--era-surface)]/85 px-4 text-sm font-medium text-[color:var(--era-ink)] backdrop-blur transition-colors hover:border-[color:var(--era-accent)] disabled:opacity-60 ${ring}`}
      >
        {saving ? 'Saving…' : 'Save this sky'}
      </button>
      <div className="pointer-events-auto flex flex-col gap-2">
        <button type="button" className={tool} onClick={() => onZoom(1.7)} aria-label="Zoom in">
          +
        </button>
        <button
          type="button"
          className={tool}
          onClick={() => onZoom(1 / 1.7)}
          disabled={!zoomed}
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className={`${tool} text-sm`}
          onClick={onReset}
          disabled={!zoomed}
          aria-label="Show the whole galaxy"
        >
          ⤢
        </button>
      </div>
    </div>
  );
}
