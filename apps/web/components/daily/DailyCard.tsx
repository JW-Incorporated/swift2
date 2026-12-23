import type { Mark } from '@/lib/longlive/daily-game';
import type { DailyCard as Card } from '@/lib/longlive/daily-game-state';
import { MARK_COLOUR, MARK_WORD } from './marks';

// One row of the board: a moment to place. A card that is in place is locked (a plain box); any
// other is a button that is picked up with a tap and moved with a second tap or the arrow keys.

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';

const shell =
  'flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-[color:var(--era-ink)]';

export interface DailyCardProps {
  card: Card;
  index: number;
  locked: boolean;
  /** The mark this card earned in this place on the last try; gone once it is moved. */
  mark: Mark | undefined;
  selected: boolean;
  track: (el: HTMLElement | null) => void;
  onTap: () => void;
  /** Move one free place up (-1) or down (1). */
  onStep: (step: -1 | 1) => void;
}

export function DailyCard(props: DailyCardProps) {
  const { card, index, locked, mark, selected, track, onTap, onStep } = props;
  const body = (
    <>
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[color:var(--era-line)] text-sm font-semibold tabular-nums"
        style={
          mark && mark !== 'miss'
            ? { background: MARK_COLOUR[mark], borderColor: 'transparent', color: '#0b0b0f' }
            : undefined
        }
      >
        {locked ? '✓' : index + 1}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--era-ink-soft)]">
          {card.tag}
          {mark ? (
            <span style={mark === 'miss' ? undefined : { color: MARK_COLOUR[mark] }}>
              {' · '}
              {MARK_WORD[mark]}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block text-pretty text-[15px] font-medium leading-snug sm:text-base">
          {card.title}
        </span>
      </span>
    </>
  );

  if (locked) {
    return (
      <div
        ref={track}
        aria-label={`Place ${index + 1}, in place: ${card.title}`}
        className={`${shell} bg-[color:var(--era-surface)]`}
        style={{ borderColor: MARK_COLOUR.hit }}
      >
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      ref={track}
      aria-pressed={selected}
      aria-label={`Place ${index + 1}${mark ? `, ${MARK_WORD[mark].toLowerCase()}` : ''}: ${card.title}`}
      onClick={onTap}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
        if (step === 0) return;
        event.preventDefault();
        onStep(step);
      }}
      // globals.css sets every border colour outside Tailwind's layers, so a border utility
      // cannot change one: the selected card's border is an inline style.
      style={selected ? { borderColor: 'var(--era-accent)' } : undefined}
      className={`${shell} cursor-pointer touch-manipulation transition-[background-color,box-shadow] ${focusRing} ${
        selected
          ? 'bg-[color:var(--era-surface-2)] shadow-[0_10px_40px_-18px_var(--era-glow)]'
          : 'bg-[color:var(--era-surface)] hover:bg-[color:var(--era-surface-2)]'
      }`}
    >
      {body}
    </button>
  );
}

/** What the server renders, and the first paint: the board's shape, with nothing to read yet. */
export function BoardSkeleton() {
  return (
    <div aria-hidden className="mt-12">
      <ol className="list-none space-y-2 p-0">
        {Array.from({ length: 5 }, (_, i) => (
          <li
            key={i}
            className="h-[68px] rounded-2xl border border-[color:var(--era-line)] bg-[color:var(--era-surface)] opacity-60"
          />
        ))}
      </ol>
    </div>
  );
}
