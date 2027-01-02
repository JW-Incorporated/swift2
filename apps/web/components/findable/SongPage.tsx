import Link from 'next/link';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { SONGS_PATH, eraPath, songExperiencePath, songPath } from '@/lib/longlive/findable-paths';
import { onThisDayPath } from '@/lib/longlive/on-this-day-paths';
import type { SongPageModel, SongRef } from '@/lib/longlive/song';
import { SongFacts } from './SongFacts';
import { SongKeepReading } from './SongKeepReading';
import { Paragraphs, Section, Tier, soft, subHeading } from './SongParts';
import {
  NeighbourLinks,
  SiteHeader,
  SkipLink,
  buttonLink,
  eyebrow,
  navLink,
  textLink,
} from './shared';

// The server-rendered page for one song (docs/specs/2026-12-24-growth.md): the track guide's own
// sourced writing as plain HTML in its era's theme, with no client script of its own. It prints
// what the reader's song view prints, less every paragraph that quotes a line, and the button
// opens the same song inside the experience.

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** "What Mean is about"; a title that ends on its own punctuation ("Question...?") takes the plain form. */
const aboutHeading = (title: string) =>
  /[?!.]$/.test(title) ? 'What the song is about' : `What ${title} is about`;

const neighbour = (song: SongRef | undefined) =>
  song && {
    href: songPath(song.slug),
    title: song.track.title,
    detail: song.track.trackNumber ? `Track ${song.track.trackNumber}` : song.era.album,
  };

export function SongPage({ model }: { model: SongPageModel }) {
  const { song, meaning, released } = model;
  const { era, track } = song;
  const title = track.title;
  const tiers = meaning.confirmed.length + meaning.supported.length + meaning.fanTheories.length;
  const listen = track.youtubeId && YOUTUBE_ID.test(track.youtubeId) ? track.youtubeId : undefined;

  return (
    <div className="era-shell font-sans" style={eraStyle(era)}>
      <SkipLink />
      <SiteHeader>
        <Link href={SONGS_PATH} prefetch={false} className={navLink}>
          All songs
        </Link>
      </SiteHeader>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <article className="mx-auto max-w-2xl px-5 pb-12 pt-8 sm:pt-12">
          <nav aria-label="Breadcrumb" className={`mb-8 text-xs ${soft}`}>
            <ol className="flex list-none flex-wrap items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={`inline-block py-1 ${textLink}`}>
                  Long Live
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link
                  href={SONGS_PATH}
                  prefetch={false}
                  className={`inline-block py-1 ${textLink}`}
                >
                  Songs
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link
                  href={eraPath(era.id)}
                  prefetch={false}
                  className={`inline-block py-1 ${textLink}`}
                >
                  {era.name}
                </Link>
              </li>
            </ol>
          </nav>

          <p className={eyebrow}>
            {model.album}
            {track.trackNumber ? ` · Track ${track.trackNumber}` : ''}
          </p>
          <h1 className="mt-3 font-era text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {title}
          </h1>
          <p className={`mt-3 text-sm ${soft}`}>
            A song by Taylor Swift
            {released ? (
              <>
                , released{' '}
                {released.day ? (
                  <Link
                    href={onThisDayPath(released.day.slug)}
                    prefetch={false}
                    title={`Everything on ${released.day.label} in Taylor Swift history`}
                    className={textLink}
                  >
                    <time dateTime={released.iso}>{released.label}</time>
                  </Link>
                ) : (
                  <time dateTime={released.iso}>{released.label}</time>
                )}
              </>
            ) : null}
            . Fan-made notes, with sources.
          </p>

          {model.lead && (
            <p className="mt-6 text-pretty font-era text-xl leading-snug sm:text-2xl">
              {model.lead}
            </p>
          )}

          <SongFacts model={model} />

          {model.about.length > 0 && (
            <Section id="about" title={aboutHeading(title)}>
              <Paragraphs paragraphs={model.about} />
            </Section>
          )}

          {model.why.length > 0 && (
            <Section id="why" title="Why it matters">
              <Paragraphs paragraphs={model.why} />
            </Section>
          )}

          {tiers > 0 && (
            <Section id="meaning" title="What is confirmed, and what is a theory">
              <Tier
                label="Confirmed"
                detail="said by Taylor, a collaborator or the record"
                paragraphs={meaning.confirmed}
              />
              <Tier
                label="Supported"
                detail="well supported, not confirmed by her"
                paragraphs={meaning.supported}
              />
              <Tier label="Fan theory" detail="unconfirmed" paragraphs={meaning.fanTheories} />
            </Section>
          )}

          {model.live.length > 0 && (
            <Section id="live" title="On stage">
              <ul className="mt-6 list-none space-y-5 p-0">
                {model.live.map((moment) => (
                  <li key={`${moment.event}-${moment.dateLabel ?? ''}`}>
                    <p className={`text-xs uppercase tracking-widest ${soft}`}>
                      {moment.dateLabel ? `${moment.dateLabel} · ` : ''}
                      {moment.event}
                    </p>
                    <p className="mt-1 leading-relaxed">{moment.note}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {model.voices.length > 0 && (
            <Section id="voices" title="What they said about it">
              <ul className="mt-6 list-none space-y-5 p-0">
                {model.voices.map((voice) => (
                  <li key={`${voice.who}-${voice.note}`}>
                    <p className={`text-xs uppercase tracking-widest ${soft}`}>
                      {voice.who}
                      {voice.context ? ` · ${voice.context}` : ''}
                    </p>
                    <p className="mt-1 leading-relaxed">{voice.note}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {model.heldBack > 0 && (
            <p className={`mt-10 text-sm leading-relaxed ${soft}`}>
              This page prints no lines from the song.{' '}
              {model.heldBack === 1
                ? 'One paragraph of the guide quotes one, and is'
                : `${model.heldBack} paragraphs of the guide quote one, and are`}{' '}
              in the full song guide.
            </p>
          )}
          <p className="mt-8">
            <Link href={songExperiencePath(model.trackKey)} prefetch={false} className={buttonLink}>
              Open the full song guide
            </Link>
          </p>
          {listen && (
            <p className="mt-4">
              <a
                href={`https://www.youtube.com/watch?v=${listen}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-block py-1 ${textLink}`}
              >
                Listen to {title} on Taylor Swift’s official YouTube channel
              </a>
            </p>
          )}

          {model.sources.length > 0 && (
            <>
              <h2 className={subHeading}>{model.sources.length > 1 ? 'Sources' : 'Source'}</h2>
              <ul className="mt-3 list-none space-y-1.5 p-0 text-sm">
                {model.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-block py-0.5 ${textLink}`}
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}

          <DailyGameInvite className="mt-12" />
        </article>

        <SongKeepReading model={model} />

        <NeighbourLinks
          label={`More of ${era.album}`}
          before="The track before"
          after="The track after"
          previous={neighbour(model.previous)}
          next={neighbour(model.next)}
        />

        <p className="mx-auto flex max-w-5xl flex-col items-start gap-x-6 px-4 pb-16 pt-2 sm:flex-row">
          <Link href={eraPath(era.id)} prefetch={false} className={`inline-block py-1 ${textLink}`}>
            Every song and story of {era.name}
          </Link>
          <Link href={SONGS_PATH} prefetch={false} className={`inline-block py-1 ${textLink}`}>
            Every Taylor Swift song, album by album
          </Link>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
