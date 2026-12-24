import Link from 'next/link';
import { getEra } from '@swift2/experience';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { blankSpacesEntries, blankSpacesNames, blankSpacesSummary } from '@/lib/longlive/blank-spaces';
import { skyThreadPath } from '@/lib/longlive/findable-paths';
import { SiteHeader, SkipLink, buttonLink, eyebrow, textLink } from './shared';

// The server-rendered Blank Spaces page (`/blank-spaces`). Plain HTML styled with the Lover era's
// theme tokens (the thread's own card art), so it reads the same with JavaScript off. The
// timeline is the reader's Love Story thread data, printed as a list.

const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

export function BlankSpacesPage() {
  const entries = blankSpacesEntries();
  return (
    <div className="era-shell font-sans" style={eraStyle(getEra('lover'))}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <article className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-8 text-xs text-[color:var(--era-ink-soft)]">
            <ol className="flex list-none items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={textLink}>
                  Long Live
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page">Blank Spaces</li>
            </ol>
          </nav>

          <p className={eyebrow}>A Long Live thread · fan-made</p>
          <h1 className="mt-4 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Blank Spaces: Taylor Swift’s dating timeline
          </h1>
          <p className="mt-6 text-pretty text-base leading-relaxed sm:text-lg">{blankSpacesSummary()}</p>
          <p className="mt-4 text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
            In order: {blankSpacesNames()}.
          </p>
          <div className="mt-8">
            <Link href="/?lens=love-story" prefetch={false} className={buttonLink}>
              Open the timeline in the time machine
            </Link>
          </div>
          <p className="mt-4">
            <Link href={skyThreadPath('love-story')} prefetch={false} className={`inline-block py-1 ${textLink}`}>
              See these stories as a constellation in the sky
            </Link>
          </p>

          <ol className="mt-12 list-none space-y-4 p-0">
            {entries.map((entry) => (
              <li
                key={entry.id}
                className={
                  entry.kind === 'relationship'
                    ? 'era-card rounded-2xl border p-5'
                    : 'rounded-2xl border border-dashed border-[color:var(--era-line)] px-5 py-3'
                }
              >
                <h2
                  className={
                    entry.kind === 'relationship'
                      ? 'font-era text-2xl font-semibold'
                      : 'text-sm font-semibold uppercase tracking-widest text-[color:var(--era-ink-soft)]'
                  }
                >
                  {entry.name}
                </h2>
                <p className="mt-1 text-sm text-[color:var(--era-ink-soft)]">
                  {entry.span}
                  {entry.duration ? ` · ${entry.duration}` : ''} · {listFormat.format(entry.eras)}
                </p>
                <p className="mt-2 text-pretty text-base leading-relaxed">{entry.note}</p>
                {entry.songs.length > 0 && (
                  <p className="mt-2 text-sm text-[color:var(--era-ink-soft)]">
                    Songs: {entry.songs.join(', ')}
                  </p>
                )}
              </li>
            ))}
          </ol>

          <DailyGameInvite className="mt-12" />
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
