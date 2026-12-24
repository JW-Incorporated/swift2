'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useHost } from '@swift2/ui/host';
import {
  DAILY_GAME_PATH,
  DAILY_MAX_TRIES,
  DIFFICULTY_LABEL,
  localDayKey,
  weekdayName,
} from '@/lib/longlive/daily-game';
import {
  DAILY_STORAGE_KEY,
  alreadyTried,
  dayStatus,
  openDay,
  openSealedDay,
  parseSave,
  puzzleFor,
  submitTry,
  swapCards,
  type DailySave,
  type SealedDay,
} from '@/lib/longlive/daily-game-state';
import { BoardSkeleton, DailyCard, focusRing } from './DailyCard';
import { DailyResult } from './DailyResult';
import { TryRows, describeRow } from './marks';

// Long Story Short, the board (docs/specs/2026-12-23-daily-game.md). The server sends a sealed
// puzzle for each day that is "today" somewhere; this opens the one for the visitor's own
// calendar day, keeps the board and the record in localStorage, and never talks to a server
// again: it plays offline. It holds no answer: a try is marked from per-card checks, and the
// dates open with the true order as their key (lib/longlive/daily-game-seal.ts).

export interface DailyGameProps {
  /** The sealed days the server sent (`dailySealedWindow`). */
  days: SealedDay[];
  /** The clock. Injected by tests; the browser's own otherwise. */
  now?: () => Date;
}

const browserNow = () => new Date();

export function DailyGame({ days, now = browserNow }: DailyGameProps) {
  const host = useHost();
  const storage = host.storage.local;
  // Null until mounted: the server cannot know the visitor's day or what their device holds.
  const [save, setSave] = useState<DailySave | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState('');
  /** The visitor's day, once it has moved past the board on screen. */
  const [newDay, setNewDay] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  const refocus = useRef<string | null>(null);

  // The effect below reads the latest record without re-subscribing on every move.
  const saveRef = useRef<DailySave | null>(null);
  const mountDay = useRef<string | null>(null);

  const show = useCallback((next: DailySave) => {
    saveRef.current = next;
    setSave(next);
  }, []);
  const commit = useCallback(
    (next: DailySave) => {
      show(next);
      storage.set(DAILY_STORAGE_KEY, JSON.stringify(next));
    },
    [show, storage],
  );

  // Open the visitor's day once, on mount: the board the device already holds if it is for
  // that day or a later one, else a fresh board. After that the board on screen is never
  // changed under the player. When their calendar day moves on, a notice offers the new one.
  useEffect(() => {
    const check = () => {
      const today = localDayKey(now());
      if (!saveRef.current) {
        mountDay.current = today;
        const held = parseSave(storage.get(DAILY_STORAGE_KEY));
        const puzzle = puzzleFor(days, today);
        const opened = puzzle ? openDay(held, puzzle) : held;
        if (opened === held) show(held);
        else commit(opened);
        return;
      }
      const showing = saveRef.current.progress?.puzzle.day;
      // Only a day that turned while the page was open: a device whose clock is far off was
      // given the nearest puzzle on purpose, and is not nagged about it.
      if (showing !== undefined && today > showing && today !== mountDay.current) setNewDay(today);
    };
    check();
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [commit, days, now, show, storage]);

  const progress = save?.progress;
  const orderKey = progress?.order.join('|') ?? '';

  // A swapped card slides to its new row instead of jumping there.
  useLayoutEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // Measured from the list, so a notice appearing above the board is not taken for a move.
    const base = listRef.current?.getBoundingClientRect().top ?? 0;
    for (const [slug, el] of cardRefs.current) {
      const top = el.getBoundingClientRect().top - base;
      const before = tops.current.get(slug);
      tops.current.set(slug, top);
      if (before === undefined || before === top || reduce || typeof el.animate !== 'function')
        continue;
      el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'none' }], {
        duration: 240,
        easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      });
    }
    if (refocus.current) {
      cardRefs.current.get(refocus.current)?.focus();
      refocus.current = null;
    }
  }, [orderKey]);

  if (!save) return <BoardSkeleton />;
  if (!progress) {
    return (
      <p className="era-card rounded-2xl border p-6 text-center text-sm text-[color:var(--era-ink-soft)]">
        No puzzle today. The vault is being restocked: come back tomorrow.
      </p>
    );
  }

  const { puzzle } = progress;
  const status = dayStatus(progress);
  const bySlug = new Map(puzzle.cards.map((card) => [card.slug, card]));
  const lastGuess = progress.guesses.at(-1);
  const lastRow = status.rows.at(-1);
  const repeat = alreadyTried(progress);

  const move = (from: number, to: number, keepFocus = false) => {
    const next = swapCards(progress, from, to);
    if (next === progress) return;
    if (keepFocus) refocus.current = progress.order[from] ?? null;
    commit({ ...save, progress: next });
    setSelected(null);
    setAnnouncement(
      `${bySlug.get(progress.order[from] ?? '')?.title ?? 'Moment'} moved to place ${to + 1}.`,
    );
  };

  const tap = (index: number) => {
    if (selected === null) setSelected(index);
    else if (selected === index) setSelected(null);
    else move(selected, index);
  };

  /** The nearest place above or below that is not locked. */
  const neighbour = (index: number, step: -1 | 1): number | null => {
    for (let i = index + step; i >= 0 && i < progress.order.length; i += step) {
      if (!status.locked[i]) return i;
    }
    return null;
  };

  // The new day's puzzle, when the server sent it with this page: it can then start with no
  // network. Otherwise the notice is a link that loads the page again.
  const nextSealed = newDay ? days.find((day) => day.day === newDay) : undefined;
  const startNewDay = () => {
    const puzzle = nextSealed ? openSealedDay(nextSealed) : undefined;
    const opened = puzzle ? openDay(save, puzzle) : save;
    if (opened === save) return window.location.assign(DAILY_GAME_PATH);
    commit(opened);
    setSelected(null);
    setNewDay(null);
    setAnnouncement(`Puzzle ${puzzle?.number ?? ''} is ready.`);
  };

  const submit = () => {
    const next = submitTry(save);
    if (next === save || !next.progress) return;
    commit(next);
    setSelected(null);
    const after = dayStatus(next.progress);
    const row = after.rows.at(-1);
    setAnnouncement(
      after.solved
        ? `Solved in ${after.rows.length} of ${DAILY_MAX_TRIES}.`
        : `Try ${after.rows.length}: ${row ? describeRow(row) : ''}.${after.done ? ' Out of tries.' : ''}`,
    );
  };

  return (
    <section aria-label={`Puzzle ${puzzle.number}`}>
      <p className="text-center text-xs uppercase tracking-[0.14em] text-[color:var(--era-ink-soft)]">
        No. {puzzle.number} · {weekdayName(puzzle.day)} · {DIFFICULTY_LABEL[puzzle.difficulty]}
      </p>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {newDay && (
        <p
          role="status"
          className="mt-4 rounded-xl border p-3 text-center text-sm"
          style={{ borderColor: 'var(--era-accent)' }}
        >
          A new puzzle is out.{' '}
          {nextSealed ? (
            <button
              type="button"
              onClick={startNewDay}
              className={`underline underline-offset-4 ${focusRing}`}
            >
              {status.done ? 'Play today’s five' : 'Leave this one and play today’s five'}
            </button>
          ) : (
            <a href={DAILY_GAME_PATH} className={`underline underline-offset-4 ${focusRing}`}>
              Load today’s five
            </a>
          )}
        </p>
      )}

      {status.done ? (
        <DailyResult progress={progress} status={status} stats={save.stats} now={now} />
      ) : (
        <>
          <p className="mt-3 min-h-5 text-center text-sm text-[color:var(--era-ink-soft)]">
            {selected !== null
              ? 'Now tap the moment to swap it with.'
              : repeat
                ? 'You have tried this order. Move something first.'
                : 'Tap two moments to swap them.'}
          </p>
          <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]">
            Earliest
          </p>
          <ol ref={listRef} className="mt-2 list-none space-y-2 p-0">
            {progress.order.map((slug, index) => {
              const card = bySlug.get(slug);
              if (!card) return null;
              // A mark belongs to the place it was earned in: it goes when the card is moved.
              const mark = lastGuess?.[index] === slug ? lastRow?.[index] : undefined;
              return (
                <li key={slug}>
                  <DailyCard
                    card={card}
                    index={index}
                    locked={status.locked[index] ?? false}
                    mark={mark}
                    selected={selected === index}
                    track={(el) => {
                      if (el) cardRefs.current.set(slug, el);
                      else cardRefs.current.delete(slug);
                    }}
                    onTap={() => tap(index)}
                    onStep={(step) => {
                      const to = neighbour(index, step);
                      if (to !== null) move(index, to, true);
                    }}
                  />
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]">
            Latest
          </p>

          {/* The button rides the bottom of a phone screen: five cards are taller than one. */}
          <div
            className="sticky bottom-0 z-10 mt-1 flex justify-center pb-3 pt-5"
            style={{ background: 'linear-gradient(to top, var(--era-bg) 60%, transparent)' }}
          >
            <button
              type="button"
              onClick={submit}
              disabled={repeat}
              className={`inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-full bg-[color:var(--era-accent)] px-7 py-3 text-base font-semibold text-[color:var(--era-accent-fg)] shadow-[0_8px_30px_-8px_#000] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:bg-[color:var(--era-surface-2)] disabled:text-[color:var(--era-ink-soft)] ${focusRing}`}
            >
              Check the order · try {status.rows.length + 1} of {DAILY_MAX_TRIES}
            </button>
          </div>
          <div className="mt-4">
            <TryRows rows={status.rows} total={DAILY_MAX_TRIES} />
          </div>
        </>
      )}
    </section>
  );
}
