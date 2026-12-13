import Image from 'next/image';
import Link from 'next/link';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import {
  eraExperiencePath,
  eraPath,
  eraPhrase,
  indefiniteArticle,
  type EraPageModel,
} from '@/lib/longlive/findable';
import { EraIndex } from './EraIndex';

// The server-rendered page for one era (docs/specs/2026-12-12-findable-pages.md).
// Everything here is plain HTML styled with the era's own theme tokens: no
// client state, so it reads the same with JavaScript off. The reader's hero
// (packages/ui EraSection) is the visual reference; the links into `/?era=`,
// `/?item=` and `/?guide=` are the reader's existing deep links. No link here
// prefetches: every route is rendered per request (nonce CSP), so a prefetch
// is a function call spent on a visitor who may never click.

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';
const textLink = `rounded-sm underline decoration-[color:var(--era-line)] underline-offset-4 transition-colors hover:decoration-[color:var(--era-accent)] ${focusRing}`;
const eyebrow =
  'text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]';
const sectionHeading = 'font-era text-3xl font-semibold leading-tight tracking-tight sm:text-4xl';
const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

function Qualifier({ label }: { label: string }) {
  return (
    <span className="ml-3 inline-flex rounded-full border border-dashed border-[color:var(--era-accent-text)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[color:var(--era-accent-text)]">
      {label}
    </span>
  );
}

export function EraPage({ model }: { model: EraPageModel }) {
  const { era, position, total, previous, next, momentCount, tracks, trackGaps, moments } = model;
  const phrase = eraPhrase(era);
  const experience = eraExperiencePath(era.id);

  return (
    <div className="era-shell font-sans" style={eraStyle(era)}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-[color:var(--era-ink)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[color:var(--era-bg)]"
      >
        Skip to content
      </a>

      <header className="relative z-10 border-b border-[color:var(--era-line)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link
            href="/"
            prefetch={false}
            className={`rounded-md font-era text-lg font-semibold tracking-tight transition-opacity hover:opacity-70 md:text-xl ${focusRing}`}
          >
            Long Live
          </Link>
          <nav
            aria-label="Site"
            className="flex items-center gap-5 text-sm text-[color:var(--era-ink-soft)]"
          >
            <a
              href="#all-eras"
              className={`rounded-sm py-2 transition-colors hover:text-[color:var(--era-ink)] ${focusRing}`}
            >
              All eras
            </a>
            <Link
              href="/"
              prefetch={false}
              className={`rounded-sm py-2 transition-colors hover:text-[color:var(--era-ink)] ${focusRing}`}
            >
              The time machine
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <article>
          <div className="relative overflow-hidden">
            <div className="absolute inset-0" aria-hidden>
              <Image
                src={era.image}
                alt=""
                fill
                priority
                sizes="100vw"
                className="object-cover opacity-40"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to bottom, color-mix(in srgb, var(--era-bg) 70%, transparent) 0%, color-mix(in srgb, var(--era-bg) 55%, transparent) 45%, var(--era-bg) 100%)',
                }}
              />
            </div>

            <div className="relative mx-auto max-w-4xl px-4 pb-12 pt-10 text-center sm:pb-16 sm:pt-16">
              <nav
                aria-label="Breadcrumb"
                className="mb-8 text-xs text-[color:var(--era-ink-soft)]"
              >
                <ol className="flex list-none items-center justify-center gap-2 p-0">
                  <li>
                    <Link href="/" prefetch={false} className={textLink}>
                      Long Live
                    </Link>
                  </li>
                  <li aria-hidden>/</li>
                  <li aria-current="page">{era.shortName}</li>
                </ol>
              </nav>

              <p className={eyebrow}>
                {era.isCurrent ? 'Current era' : `Era ${position} of ${total}`} · {era.yearLabel}
              </p>
              <h1 className="mt-4 font-era text-balance font-semibold leading-[1.05] tracking-tight text-[length:min(3rem,calc(100vw/7))] sm:text-7xl">
                {era.name}
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-pretty font-era text-xl italic leading-snug text-[color:var(--era-ink-soft)] sm:text-2xl">
                {era.tagline}
              </p>
              <p className="mx-auto mt-5 max-w-xl text-pretty text-base leading-relaxed sm:text-lg">
                {era.intro}
              </p>

              <div className="mt-8 flex flex-col items-center gap-4">
                <Link
                  href={experience}
                  prefetch={false}
                  className={`inline-flex min-h-12 items-center justify-center rounded-full bg-[color:var(--era-accent)] px-7 py-3 text-base font-semibold text-[color:var(--era-accent-fg)] transition-opacity hover:opacity-90 ${focusRing}`}
                >
                  Step into the {phrase}
                </Link>
                <p className="text-sm text-[color:var(--era-ink-soft)]">
                  {momentCount} sourced {momentCount === 1 ? 'moment' : 'moments'}
                  {tracks.length > 0
                    ? `, ${indefiniteArticle(tracks.length)} ${tracks.length}-song track guide`
                    : ''}{' '}
                  and the theories, in the full experience.
                </p>
              </div>
            </div>
          </div>

          {moments.length > 0 && (
            <section
              aria-labelledby="moments-heading"
              className="mx-auto max-w-3xl px-4 py-12 sm:py-16"
            >
              <p className={eyebrow}>The moments that defined it</p>
              <h2 id="moments-heading" className={`mt-3 ${sectionHeading}`}>
                The {phrase} in {moments.length} {moments.length === 1 ? 'moment' : 'moments'}
              </h2>
              <ol className="mt-8 list-none space-y-8 border-l border-[color:var(--era-line)] p-0 pl-6">
                {moments.map((moment) => (
                  <li key={moment.key} className="relative">
                    <span
                      aria-hidden
                      className="absolute -left-[calc(1.5rem+5px)] top-1.5 h-2.5 w-2.5 rounded-full bg-[color:var(--era-accent)]"
                    />
                    <p className="text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                      <time dateTime={moment.date}>{moment.dateLabel}</time>
                      {moment.qualifier ? <Qualifier label={moment.qualifier} /> : null}
                    </p>
                    <h3 className="mt-2 font-era text-xl font-semibold leading-snug sm:text-2xl">
                      <Link
                        href={`/?item=${encodeURIComponent(moment.key)}`}
                        prefetch={false}
                        className={textLink}
                      >
                        {moment.title}
                      </Link>
                    </h3>
                    <p className="mt-2 leading-relaxed text-[color:var(--era-ink-soft)]">
                      {moment.summary}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="mt-10">
                <Link href={experience} prefetch={false} className={textLink}>
                  Read all {momentCount} moments of the {phrase}, newest first
                </Link>
              </p>
            </section>
          )}

          {tracks.length > 0 && (
            <section
              aria-labelledby="tracks-heading"
              className="border-t border-[color:var(--era-line)] bg-[color:var(--era-surface)]"
            >
              <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
                <p className={eyebrow}>Track guide</p>
                <h2 id="tracks-heading" className={`mt-3 ${sectionHeading}`}>
                  {era.album}, song by song
                </h2>
                <ol className="mt-8 grid list-none gap-x-10 gap-y-5 p-0 md:grid-cols-2">
                  {tracks.map((track, index) => (
                    <li key={`${track.trackNumber ?? 'x'}-${track.title}`} className="flex gap-4">
                      <span className="w-6 shrink-0 pt-0.5 text-right font-era text-sm text-[color:var(--era-accent-text)]">
                        {track.trackNumber ?? index + 1}
                      </span>
                      <span>
                        <span className="block font-semibold leading-snug">{track.title}</span>
                        <span className="mt-1 block text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
                          {track.note}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                {trackGaps.length > 0 && (
                  <p className="mt-6 text-sm text-[color:var(--era-ink-soft)]">
                    Numbered as on the album. {trackGaps.length === 1 ? 'Track' : 'Tracks'}{' '}
                    {listFormat.format(trackGaps.map(String))}{' '}
                    {trackGaps.length === 1
                      ? 'has no entry of its own'
                      : 'have no entries of their own'}{' '}
                    in this guide.
                  </p>
                )}
                <p className="mt-10">
                  <Link href={`/?guide=${era.id}`} prefetch={false} className={textLink}>
                    Open the full track guide, with sources for every song
                  </Link>
                </p>
              </div>
            </section>
          )}
        </article>

        <nav aria-label="Neighbouring eras" className="border-t border-[color:var(--era-line)]">
          <div className="mx-auto grid max-w-5xl gap-3 px-4 py-8 sm:grid-cols-2">
            {previous ? (
              <Link
                href={eraPath(previous.id)}
                prefetch={false}
                className={`era-card rounded-2xl border p-5 ${focusRing}`}
              >
                <span className="block text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                  &larr; The era before
                </span>
                <span className="mt-1 block font-era text-xl font-semibold">{previous.name}</span>
                <span className="block text-sm text-[color:var(--era-ink-soft)]">
                  {previous.yearLabel}
                </span>
              </Link>
            ) : (
              <span className="hidden sm:block" />
            )}
            {next ? (
              <Link
                href={eraPath(next.id)}
                prefetch={false}
                className={`era-card rounded-2xl border p-5 sm:text-right ${focusRing}`}
              >
                <span className="block text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                  The era after &rarr;
                </span>
                <span className="mt-1 block font-era text-xl font-semibold">{next.name}</span>
                <span className="block text-sm text-[color:var(--era-ink-soft)]">
                  {next.yearLabel}
                </span>
              </Link>
            ) : null}
          </div>
        </nav>

        <section
          id="all-eras"
          aria-labelledby="all-eras-heading"
          className="mx-auto max-w-5xl scroll-mt-4 px-4 pb-16 pt-8"
        >
          <h2 id="all-eras-heading" className={sectionHeading}>
            All twelve eras
          </h2>
          <p className="mb-6 mt-2 text-sm text-[color:var(--era-ink-soft)]">
            Twelve chapters, newest first.
          </p>
          <EraIndex currentEraId={era.id} />
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
