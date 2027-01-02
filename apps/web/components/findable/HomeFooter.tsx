'use client';

import Link from 'next/link';
import { ERAS } from '@swift2/experience';
import { SiteFooter } from '@swift2/ui/reader/legal/SiteFooter';
import { useAppState } from '@swift2/ui/reader/store/index';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from '@/lib/longlive/daily-game';
import { SKY_PATH, SONGS_PATH, eraPath } from '@/lib/longlive/findable-paths';
import { ON_THIS_DAY_PATH } from '@/lib/longlive/on-this-day-paths';

const MORE_LINK =
  'py-1.5 font-medium text-[color:var(--era-ink)] underline underline-offset-4 transition-opacity hover:opacity-80';

/**
 * The website reader's footer: the shared SiteFooter plus one quiet row of
 * links to the era pages, newest first, under a row of four links: On This Day
 * (docs/specs/2026-12-23-on-this-day.md), the Sky (docs/specs/2026-12-23-the-sky.md),
 * the daily game, `/daily` (docs/specs/2026-12-23-daily-game.md) and the song list, `/songs`
 * (docs/specs/2026-12-24-growth.md). These rows are the path
 * a crawler follows from the homepage to every `/era/<id>`, the date pages, the Sky, the game and the song pages (the era
 * grid in the reader is buttons, not links). It is website-only: the app mounts the shared footer
 * itself, and would hand a `/era/` link to the browser. It shows on the era
 * stream only, the surface the server renders for `/`; the other surfaces keep
 * the footer the parity gate compares against the app. The row is
 * inset on both sides: the reader's timeline rail is fixed over the right edge
 * and would sit on top of the last link of each line.
 */
export function HomeFooter() {
  const { mode } = useAppState();
  if (mode !== 'era') return <SiteFooter />;
  return (
    <SiteFooter>
      <nav
        aria-label="More pages"
        className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-center gap-x-5 gap-y-1 px-9 text-xs"
      >
        <Link href={ON_THIS_DAY_PATH} prefetch={false} className={MORE_LINK}>
          On this day in Taylor Swift history: find your birthday
        </Link>
        <Link href={SKY_PATH} prefetch={false} className={MORE_LINK}>
          The Sky: every story as a star
        </Link>
        <Link href={DAILY_GAME_PATH} prefetch={false} className={MORE_LINK}>
          {DAILY_GAME_NAME}, the daily game
        </Link>
        <Link href={SONGS_PATH} prefetch={false} className={MORE_LINK}>
          Every song, album by album
        </Link>
      </nav>
      <nav
        aria-label="Eras"
        className="mx-auto mt-2 flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-9 text-xs"
      >
        {[...ERAS].reverse().map((era) => (
          <Link
            key={era.id}
            href={eraPath(era.id)}
            prefetch={false}
            className="py-1.5 text-[color:var(--era-ink-soft)] underline underline-offset-4 transition-opacity hover:text-[color:var(--era-ink)]"
          >
            {era.shortName}
          </Link>
        ))}
      </nav>
    </SiteFooter>
  );
}
