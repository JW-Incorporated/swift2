import Image from 'next/image';
import Link from 'next/link';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import {
  eraExperiencePath,
  eraPath,
  eraPhrase,
  indefiniteArticle,
  skyEraPath,
  songPath,
  storyPath,
  type EraPageModel,
} from '@/lib/longlive/findable';
import { EraIndex } from './EraIndex';
import { EraStories } from './EraStories';
import {
  NeighbourLinks,
  Qualifier,
  SiteHeader,
  SkipLink,
  buttonLink,
  eyebrow,
  navLink,
  sectionHeading,
  textLink,
} from './shared';

// The server-rendered page for one era (docs/specs/2026-12-12-findable-pages.md).
// Everything here is plain HTML styled with the era's own theme tokens: no
// client state, so it reads the same with JavaScript off. The reader's hero
// (packages/ui EraSection) is the visual reference; the links into `/?era=`
// and `/?guide=` are the reader's existing deep links, and each moment links
// to its own story page.

const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

export function EraPage({ model }: { model: EraPageModel }) {
  const { era, position, total, previous, next, momentCount, tracks, trackGaps, moments } = model;
  const neighbour = (other?: typeof era) =>
    other && { href: eraPath(other.id), title: other.name, detail: other.yearLabel };
  const phrase = eraPhrase(era);
  const experience = eraExperiencePath(era.id);

  return (
    <div className="era-shell font-sans" style={eraStyle(era)}>
      <SkipLink />
      <SiteHeader>
        <a href="#all-eras" className={navLink}>
          All eras
        </a>
      </SiteHeader>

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
                <Link href={experience} prefetch={false} className={buttonLink}>
                  Step into the {phrase}
                </Link>
                <p className="text-sm text-[color:var(--era-ink-soft)]">
                  {momentCount} sourced {momentCount === 1 ? 'moment' : 'moments'}
                  {tracks.length > 0
                    ? `, ${indefiniteArticle(tracks.length)} ${tracks.length}-song track guide`
                    : ''}{' '}
                  and the theories, in the full experience.
                </p>
                <Link href={skyEraPath(era.id)} prefetch={false} className={`text-sm ${textLink}`}>
                  See the {phrase} in the sky
                </Link>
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
                      <Link href={storyPath(moment.key)} prefetch={false} className={textLink}>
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
                        {track.slug ? (
                          <Link
                            href={songPath(track.slug)}
                            prefetch={false}
                            className={`-my-0.5 inline-block py-0.5 font-semibold leading-snug ${textLink}`}
                          >
                            {track.title}
                          </Link>
                        ) : (
                          <span className="block font-semibold leading-snug">{track.title}</span>
                        )}
                        <span className="mt-1 block text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
                          {track.note}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
                {trackGaps.length > 0 && (
                  <p className="mt-6 text-sm text-[color:var(--era-ink-soft)]">
                    Track numbers match the album. {trackGaps.length === 1 ? 'Track' : 'Tracks'}{' '}
                    {listFormat.format(trackGaps.map(String))}{' '}
                    {trackGaps.length === 1 ? 'isn’t' : 'aren’t'} covered here.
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

        <EraStories era={era} stories={model.stories} />

        <DailyGameInvite className="mx-auto max-w-5xl px-4 pb-10" />

        <NeighbourLinks
          label="Neighbouring eras"
          before="The era before"
          after="The era after"
          previous={neighbour(previous)}
          next={neighbour(next)}
        />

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
