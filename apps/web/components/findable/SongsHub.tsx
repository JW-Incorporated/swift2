import Link from 'next/link';
import { CURRENT_ERA_ID, getEra } from '@swift2/experience';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { eraPath, songPath } from '@/lib/longlive/findable-paths';
import type { SongsAlbum } from '@/lib/longlive/song-meta';
import { SiteHeader, SkipLink, eyebrow, sectionHeading, textLink } from './shared';

// The server-rendered list at `/songs` (docs/specs/2026-12-24-growth.md §7): every album in the
// order she released them, each with its songs in album order, every one a link to its own page.
// Plain HTML in the current era's theme, so it reads the same with JavaScript off.

export function SongsHub({ albums }: { albums: SongsAlbum[] }) {
  const count = albums.reduce((total, album) => total + album.songs.length, 0);
  return (
    <div className="era-shell font-sans" style={eraStyle(getEra(CURRENT_ERA_ID))}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-5xl px-4 pb-16 pt-10 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-8 text-xs text-[color:var(--era-ink-soft)]">
            <ol className="flex list-none items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={textLink}>
                  Long Live
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page">Songs</li>
            </ol>
          </nav>

          <p className={eyebrow}>The track guide · fan-made</p>
          <h1 className="mt-4 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Every Taylor Swift song, album by album
          </h1>
          <p className="mt-6 max-w-2xl text-pretty text-base leading-relaxed sm:text-lg">
            {count} songs across {albums.length} albums, in the order she released them. Each one
            has its own page: who wrote and produced it, when it came out, and what is confirmed
            about it kept apart from what is a fan theory, with the sources.
          </p>

          {albums.map(({ era, songs }) => (
            <section
              key={era.id}
              aria-labelledby={`${era.id}-heading`}
              className="mt-12 border-t border-[color:var(--era-line)] pt-8"
            >
              <p className={eyebrow}>{era.yearLabel}</p>
              <h2 id={`${era.id}-heading`} className={`mt-2 ${sectionHeading}`}>
                <Link href={eraPath(era.id)} prefetch={false} className={textLink}>
                  {era.album}
                </Link>
              </h2>
              <ol className="mt-6 grid list-none gap-x-10 gap-y-1 p-0 sm:grid-cols-2 lg:grid-cols-3">
                {songs.map((song, index) => (
                  <li key={song.slug} className="flex gap-3">
                    <span className="w-6 shrink-0 pt-1.5 text-right font-era text-sm text-[color:var(--era-accent-text)]">
                      {song.trackNumber ?? index + 1}
                    </span>
                    <Link
                      href={songPath(song.slug)}
                      prefetch={false}
                      className={`inline-block py-1.5 ${textLink}`}
                    >
                      {song.title}
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          <DailyGameInvite className="mt-14" />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
