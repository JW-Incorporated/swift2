import Link from 'next/link';
import { eyebrow, focusRing } from '@/components/findable/shared';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from '@/lib/longlive/daily-game';

/**
 * The way to the daily game from a story, an era page or the Blank Spaces timeline: one card,
 * plain server HTML, in the colours of the page it sits on. It names no moment of the day's
 * puzzle, so it is the same every day and can be cached with the page.
 */
export function DailyGameInvite({ className = '' }: { className?: string }) {
  return (
    <aside aria-label="Daily game" className={className}>
      <Link
        href={DAILY_GAME_PATH}
        prefetch={false}
        className={`era-card block rounded-2xl border p-5 ${focusRing}`}
      >
        <span className={`block ${eyebrow}`}>Today’s game · fan-made</span>
        <span className="mt-2 block font-era text-2xl font-semibold leading-tight">
          {DAILY_GAME_NAME} <span aria-hidden>&rarr;</span>
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
          Five moments from Taylor Swift’s life, out of order. Put them right in four tries. A new
          puzzle every day.
        </span>
      </Link>
    </aside>
  );
}
