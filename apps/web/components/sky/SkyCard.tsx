'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { eraPath, storyPath } from '@/lib/longlive/findable-paths';
import { starFacts, waitLabel, type SkyData, type SkyPoint } from '@/lib/longlive/sky-data';
import { SkyLayerCard } from './SkyLayerCard';
import {
  Qualifier,
  StarLine,
  cta,
  heading,
  kicker,
  quiet,
  ring,
  rowButton,
  soft,
  type SkyCardProps,
} from './sky-card-parts';

export type { SkyCardProps };

// What the Sky says about the thing the visitor picked (docs/specs/2026-12-23-the-sky.md): a
// star, a clue pair, an egg, or the layer that is on. Every card ends on a link into the site.

export function SkyCard(props: SkyCardProps) {
  const { data, selected, pick } = props;
  let body: ReactNode;
  if (selected >= 0) body = <StarCard {...props} />;
  else if (pick?.kind === 'clue') body = <ClueCard {...props} index={pick.index} />;
  else if (pick?.kind === 'egg') body = <EggCard {...props} index={pick.index} />;
  else body = <SkyLayerCard {...props} />;
  return (
    <section
      aria-live="polite"
      aria-label="What is picked in the sky"
      data-sky-card
      className="era-card rounded-2xl border p-5"
    >
      {body}
      <p className="mt-4 text-xs text-[color:var(--era-ink-soft)]">
        {data.stars.length} stars · fan-made, from the Long Live vault
      </p>
    </section>
  );
}

function Close({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label="Close"
      className={`-mr-2 -mt-2 rounded-full px-3 py-1 text-xl leading-none text-[color:var(--era-ink-soft)] hover:text-[color:var(--era-ink)] ${ring}`}
    >
      ×
    </button>
  );
}

function StarCard({
  data,
  selected,
  related,
  layerStars,
  onSelect,
  onStep,
  onClear,
}: SkyCardProps) {
  const star = data.stars[selected]!;
  const era = data.eras[star.e]!;
  const path = layerStars.path?.includes(selected) ? layerStars.path : null;
  const place = path ? path.indexOf(selected) : selected;
  const last = (path ? path.length : data.stars.length) - 1;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className={kicker}>
          <span
            aria-hidden
            className="mr-2 inline-block size-2 rounded-full align-middle"
            style={{ background: era.color }}
          />
          {era.short} · {star.l}
        </p>
        <Close onClear={onClear} />
      </div>
      <h2 className={heading}>
        <Qualifier label={star.q} />
        {star.t}
      </h2>
      <p className={`mt-2 ${soft}`}>{starFacts(star)}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link href={storyPath(star.k)} prefetch={false} className={cta} data-sky-read>
          Read the story
        </Link>
        <button
          type="button"
          className={quiet}
          onClick={() => onStep(-1)}
          disabled={place <= 0}
          aria-label="The star before this one"
        >
          ← Earlier
        </button>
        <button
          type="button"
          className={quiet}
          onClick={() => onStep(1)}
          disabled={place >= last}
          aria-label="The star after this one"
        >
          Later →
        </button>
      </div>
      {related.length > 0 && (
        <div className="mt-5 border-t border-[color:var(--era-line)] pt-4">
          <p className={kicker}>
            {related.length === 1
              ? 'One string from this star'
              : `${related.length} strings from this star`}
          </p>
          <ul className="mt-2 list-none space-y-1 p-0">
            {related.map((other) => (
              <StarLine key={other} data={data} star={other} onSelect={onSelect} />
            ))}
          </ul>
        </div>
      )}
      <p className="mt-4 text-sm">
        <Link
          href={eraPath(era.id)}
          prefetch={false}
          className={`underline decoration-[color:var(--era-line)] underline-offset-4 hover:decoration-[color:var(--era-accent)] ${ring}`}
        >
          All {era.count} stories of {era.name}
        </Link>
      </p>
    </>
  );
}

function Near({
  data,
  point,
  onSelect,
}: {
  data: SkyData;
  point: SkyPoint;
  onSelect: (star: number) => void;
}) {
  if (point.near === undefined) return null;
  return (
    <div className="mt-2 border-l border-[color:var(--era-line)] pl-1">
      <p className="px-2 text-[11px] uppercase tracking-widest text-[color:var(--era-ink-soft)]">
        A story from around then
      </p>
      <ul className="list-none p-0">
        <StarLine data={data} star={point.near} onSelect={onSelect} />
      </ul>
    </div>
  );
}

function ClueCard({ data, index, onSelect, onClear }: SkyCardProps & { index: number }) {
  const clue = data.clues[index]!;
  const end = (name: string, point: SkyPoint) => (
    <div className="mt-3">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--era-ink-soft)]">
        {name} · {point.when} · {data.eras[point.e]!.short}
      </p>
      <Near data={data} point={point} onSelect={onSelect} />
    </div>
  );
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className={kicker}>The Decode · {clue.confirmed ? 'Confirmed' : 'Fan theory'}</p>
        <Close onClear={onClear} />
      </div>
      <h2 className={heading}>{clue.title}</h2>
      {end('Planted', clue.plant)}
      {end(`Paid off ${waitLabel(clue.days)} later`, clue.payoff)}
      <p className={`mt-3 ${soft}`}>{clue.connection}</p>
      <p className={`mt-2 ${soft}`}>
        What happened at each end, with its sources, is in The Decode.
      </p>
      <div className="mt-4">
        <Link href="/?lens=hidden-clues" prefetch={false} className={cta}>
          Open The Decode
        </Link>
      </div>
    </>
  );
}

function EggCard({ data, index, onPick, onClear }: SkyCardProps & { index: number }) {
  const egg = data.eggs[index]!;
  const joined = data.eggLinks.flatMap((link) =>
    link.a === index
      ? [{ to: link.b, label: link.label }]
      : link.b === index
        ? [{ to: link.a, label: link.label }]
        : [],
  );
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className={kicker}>
          The Clue Web · {egg.kind === 'payoff' ? 'Payoff' : 'Clue'} ·{' '}
          {egg.confirmed ? 'Confirmed' : 'Fan theory'}
        </p>
        <Close onClear={onClear} />
      </div>
      <h2 className={heading}>{egg.label}</h2>
      <p className="mt-1 text-[11px] font-semibold uppercase tracking-widest text-[color:var(--era-ink-soft)]">
        {egg.when} · {data.eras[egg.e]!.short}
      </p>
      <p className={`mt-2 ${soft}`}>The whole of this egg, with its sources, is in the Clue Web.</p>
      {joined.length > 0 && (
        <ul className="mt-3 list-none space-y-1 border-t border-[color:var(--era-line)] p-0 pt-3">
          {joined.map((link) => (
            <li key={link.to}>
              <button
                type="button"
                className={rowButton}
                onClick={() => onPick({ kind: 'egg', index: link.to })}
              >
                <span className="block text-[11px] uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                  {link.label}
                </span>
                {data.eggs[link.to]!.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4">
        <Link href="/?lens=easter-eggs" prefetch={false} className={cta}>
          Open The Clue Web
        </Link>
      </div>
    </>
  );
}
