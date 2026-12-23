'use client';

import Link from 'next/link';
import { ERAS } from '@swift2/experience';
import { SiteFooter } from '@swift2/ui/reader/legal/SiteFooter';
import { useAppState } from '@swift2/ui/reader/store/index';
import { SKY_PATH, eraPath } from '@/lib/longlive/findable-paths';
import { ON_THIS_DAY_PATH } from '@/lib/longlive/on-this-day-paths';

/**
 * The website reader's footer: the shared SiteFooter plus one quiet row of
 * links to the era pages, newest first, under one link to On This Day
 * (docs/specs/2026-12-23-on-this-day.md). These rows are the path a crawler
 * follows from the homepage to every `/era/<id>` and to the date pages (the era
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
      <nav aria-label="More pages" className="mx-auto mt-5 flex max-w-4xl justify-center px-9 text-xs">
        <Link
          href={ON_THIS_DAY_PATH}
          prefetch={false}
          className="py-1.5 font-medium text-[color:var(--era-ink)] underline underline-offset-4 transition-opacity hover:opacity-80"
        >
          On this day in Taylor Swift history: find your birthday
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
      {/* The way from the home page to the Sky (docs/specs/2026-12-23-the-sky.md), for people and crawlers. */}
      <p className="mx-auto mt-3 max-w-4xl px-9 text-center text-xs">
        <Link
          href={SKY_PATH}
          prefetch={false}
          className="py-1.5 text-[color:var(--era-ink-soft)] underline underline-offset-4 transition-opacity hover:text-[color:var(--era-ink)]"
        >
          The Sky: every story as a star
        </Link>
      </p>
    </SiteFooter>
  );
}
