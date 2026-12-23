'use client';

import Link from 'next/link';
import { ERAS } from '@swift2/experience';
import { SiteFooter } from '@swift2/ui/reader/legal/SiteFooter';
import { useAppState } from '@swift2/ui/reader/store/index';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from '@/lib/longlive/daily-game';
import { eraPath } from '@/lib/longlive/findable-paths';

/**
 * The website reader's footer: the shared SiteFooter plus a link to the daily game
 * (`/daily`) and one quiet row of links to the era pages, newest first. This row is the path a crawler follows
 * from the homepage to every `/era/<id>` (the era grid in the reader is
 * buttons, not links). It is website-only: the app mounts the shared footer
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
      <p className="mt-5 px-9 text-xs">
        <Link
          href={DAILY_GAME_PATH}
          prefetch={false}
          className="py-1.5 text-[color:var(--era-ink-soft)] underline underline-offset-4 transition-opacity hover:text-[color:var(--era-ink)]"
        >
          {DAILY_GAME_NAME}, the daily game
        </Link>
      </p>
      <nav
        aria-label="Eras"
        className="mx-auto mt-3 flex max-w-4xl flex-wrap items-center justify-center gap-x-4 gap-y-1 px-9 text-xs"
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
