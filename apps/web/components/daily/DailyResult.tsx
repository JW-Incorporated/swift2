'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { useHost } from '@swift2/ui/host';
import {
  DAILY_GAME_PATH,
  DAILY_MAX_TRIES,
  dayNumber,
  formatCountdown,
  localDayKey,
  msUntilNextLocalDay,
} from '@/lib/longlive/daily-game';
import { resultTitle, shareText } from '@/lib/longlive/daily-game-share';
import {
  currentStreak,
  revealOf,
  type DailyStats,
  type DayProgress,
  type DayStatus,
} from '@/lib/longlive/daily-game-state';
import { TryRows } from './marks';

// Long Story Short, once the day is over: the score, the share button, the record, and the
// five moments in their true order, each wearing its own era's colours and linking to its story.

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';

type Shared = 'idle' | 'copied' | 'manual';

export function DailyResult({
  progress,
  status,
  stats,
  now,
}: {
  progress: DayProgress;
  status: DayStatus;
  stats: DailyStats;
  now: () => Date;
}) {
  const host = useHost();
  const { puzzle } = progress;
  const [shared, setShared] = useState<Shared>('idle');
  const [countdown, setCountdown] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  // The dates, eras and links open only now: their key is the true order (daily-game-seal.ts).
  const reveal = useMemo(() => revealOf(progress), [progress]);
  const titles = new Map(puzzle.cards.map((card) => [card.slug, card.title]));

  const streak = currentStreak(stats, puzzle.day);
  const text = shareText({
    number: puzzle.number,
    rows: status.rows,
    url: `${host.env.origin}${DAILY_GAME_PATH}`,
    streak,
  });

  useEffect(() => {
    const tick = () => {
      const at = now();
      // A device that is a day behind the board it holds (a westward flight) waits a day more.
      const ahead = Math.max(0, dayNumber(puzzle.day) - dayNumber(localDayKey(at)));
      setCountdown(formatCountdown(msUntilNextLocalDay(at) + ahead * 86_400_000));
    };
    tick();
    const timer = window.setInterval(tick, 20_000);
    return () => window.clearInterval(timer);
  }, [now, puzzle.day]);

  // The true order turns over one card at a time.
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    [...(list.current?.children ?? [])].forEach((el, i) => {
      if (typeof el.animate !== 'function') return;
      el.animate(
        [
          { opacity: 0, transform: 'translateY(14px) scale(0.97)' },
          { opacity: 1, transform: 'none' },
        ],
        {
          duration: 420,
          delay: 140 * i,
          easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          fill: 'backwards',
        },
      );
    });
  }, []);

  const share = async () => {
    // A phone's own share sheet when it has one; a desktop's is clumsier than the clipboard.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (touch && typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await (host.clipboard ?? navigator.clipboard).writeText(text);
      setShared('copied');
    } catch {
      setShared('manual');
    }
  };

  const solvedShare = stats.played > 0 ? Math.round((stats.wins / stats.played) * 100) : 0;
  const figures: [string, number | string][] = [
    ['Played', stats.played],
    ['Solved', `${solvedShare}%`],
    ['Streak', streak],
    ['Best', stats.best],
  ];

  return (
    <div className="mt-6">
      <div className="era-card rounded-3xl border px-5 py-7 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]">
          {status.tries === null
            ? 'Not this time'
            : `Solved in ${status.tries} of ${DAILY_MAX_TRIES}`}
        </p>
        <h2 className="mt-2 font-era text-4xl font-semibold tracking-tight sm:text-5xl">
          {resultTitle(status.tries)}
        </h2>
        <div className="mt-5">
          <TryRows rows={status.rows} total={status.rows.length} />
        </div>

        <button
          type="button"
          onClick={share}
          className={`mt-6 inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-full bg-[color:var(--era-accent)] px-7 py-3 text-base font-semibold text-[color:var(--era-accent-fg)] transition-opacity hover:opacity-90 ${focusRing}`}
        >
          {shared === 'copied' ? 'Copied. Paste it anywhere' : 'Share your result'}
        </button>
        <p className="mt-2 text-xs text-[color:var(--era-ink-soft)]" role="status">
          {shared === 'copied'
            ? 'Squares only: it gives nothing away.'
            : 'Shares the squares, never the answer.'}
        </p>
        {shared === 'manual' && (
          <textarea
            readOnly
            aria-label="Your result, to copy"
            value={text}
            rows={status.rows.length + 3}
            onFocus={(event) => event.currentTarget.select()}
            className="mt-3 w-full max-w-xs rounded-xl border border-[color:var(--era-line)] bg-[color:var(--era-bg)] p-3 text-left text-sm"
          />
        )}

        <dl className="mx-auto mt-7 grid max-w-xs grid-cols-4 gap-2">
          {figures.map(([label, value]) => (
            <div key={label}>
              <dd className="font-era text-2xl font-semibold tabular-nums">{value}</dd>
              <dt className="text-[11px] uppercase tracking-[0.14em] text-[color:var(--era-ink-soft)]">
                {label}
              </dt>
            </div>
          ))}
        </dl>
        <p className="mt-5 min-h-5 text-sm text-[color:var(--era-ink-soft)]">
          {countdown ? `Next five in ${countdown}.` : ''}
        </p>
      </div>

      <h2 className="mt-10 text-center text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]">
        How it really went
      </h2>
      {!reveal && (
        <p className="mt-3 text-center text-sm text-[color:var(--era-ink-soft)]">
          The dates could not be opened on this device.{' '}
          <a href={DAILY_GAME_PATH} className={`underline underline-offset-4 ${focusRing}`}>
            Reload the page
          </a>
        </p>
      )}
      <ol ref={list} className="mt-3 list-none space-y-2.5 p-0">
        {(reveal ?? []).map((card) => (
          <li key={card.slug}>
            <Link
              href={card.href}
              prefetch={false}
              style={card.theme as CSSProperties}
              className={`block rounded-2xl border border-[color:var(--era-line)] bg-[color:var(--era-bg)] px-4 py-3.5 text-[color:var(--era-ink)] transition-shadow hover:shadow-[0_10px_40px_-18px_var(--era-glow)] ${focusRing}`}
            >
              <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="font-era text-lg font-semibold text-[color:var(--era-accent-text)]">
                  {card.dateLabel}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[color:var(--era-ink-soft)]">
                  {card.eraName}
                </span>
              </span>
              <span className="mt-1 block text-pretty text-[15px] font-medium leading-snug sm:text-base">
                {titles.get(card.slug)}
              </span>
              <span className="mt-2 block text-sm underline decoration-[color:var(--era-line)] underline-offset-4">
                Read the story <span aria-hidden>&rarr;</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
