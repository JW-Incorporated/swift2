'use client';

import { Clapperboard, ExternalLink } from 'lucide-react';
import { VIDEO_KIND_LABEL, isPlayable, type WatchableVideoNote } from '@swift2/content-enrichment';
import { formatMonthYear, youtubePosterUrl } from '@swift2/experience';
import { useHost } from '../../host/context';
import { MomentVideo, VideoFrame } from './MomentVideo';
import { useStillFallback } from './useStillFallback';
import type { Era } from '@swift2/experience';

// Split out of EraSection.tsx (PLAN.md P3 step 15 — see MAP.md).

/**
 * Lightweight timeline entry for a video duplicated in from the era's videos
 * (issue #439 part 2 for music videos; every kind under the Videos filter).
 * Deliberately thinner than MomentCard's tiers — this is just the date, title,
 * and the same click-to-play facade (MomentVideo) used everywhere else a video
 * embeds.
 *
 * A record with no `releasedOn` (only reachable under the Videos filter) is
 * anchored at `sortDate` — the entry's `anchor.sortDate` from mergeEraFeed
 * (era-feed.ts), which resolveAnchor (anchor-date.ts) computes.
 *
 * Leaving it unanchored was the first instinct — never invent a date — and it
 * was wrong in a way review caught: an unanchored card leaves TimelineScrubber
 * interpolating across a region containing no anchors at all, so dragging maps
 * to badly wrong dates exactly where the filter is most used. The anchor is
 * not a fabricated claim about the video: `data-ll-date` positions the card,
 * `data-ll-exact` tells TimelineScrubber whether that position may ever be
 * shown/announced, and the card itself renders `displayDate` only, which is
 * null (and reads "Date unknown") for anything but an authored `releasedOn`
 * (adversarial review finding #1, 2026-08-13 — a synthetic anchor was
 * reaching the scrubber's visible pill and `aria-valuetext`).
 */
export function VideoMomentCard({
  video,
  eraId,
  sortDate,
  displayDate,
  eager = false,
}: {
  video: WatchableVideoNote;
  eraId: Era['id'];
  sortDate: string;
  /** Positioning only via `sortDate` above — see anchor-date.ts's honesty
   * rule. Rendered (and exposed to the scrubber) only when non-null. */
  displayDate: string | null;
  /** Poster loads eagerly at high priority (first-viewport cards only). */
  eager?: boolean;
}) {
  const anchorProps = {
    'data-ll-item': `era-video-${video.slug}`,
    'data-ll-era': eraId,
    'data-ll-date': new Date(sortDate).getTime(),
    // Tells TimelineScrubber whether this position's date may be shown/
    // announced (finding #1 — a synthetic anchor was leaking into the
    // scrubber's pill and aria-valuetext even though the card itself
    // correctly renders "Date unknown").
    'data-ll-exact': displayDate != null ? '1' : '0',
  };
  const kindLabel = video.kind ? VIDEO_KIND_LABEL[video.kind] : 'Video';
  // `videosForEra` (#3476) widened from playable-only to watchable: a record
  // reaching this component either plays in-app (isPlayable) or carries a
  // verified `watchUrl`/`platform` link-out — never neither. The branch below
  // is the one place that distinction becomes two different affordances.
  //
  // Full width because this card always carries a 16/9 facade (embed or
  // watch-link poster), which is unreadable squeezed into a half-width track.
  //
  // NB: this comment lives OUTSIDE the tag on purpose. A `//` comment in JSX
  // attribute position parses under tsc but is a hard syntax error in Next's
  // SWC parser, so it passes typecheck and tests and then fails only in the
  // browser as a blank page (2026-07-21).
  return (
    <li
      className="relative min-w-0 scroll-mt-28 md:col-span-2"
      {...anchorProps}
    >
      <div className="era-card block w-full rounded-2xl border p-5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
            {displayDate ? formatMonthYear(displayDate) : 'Date unknown'}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium uppercase tracking-widest text-[color:var(--era-accent-text)]">
            <Clapperboard className="h-3.5 w-3.5" aria-hidden />
            {kindLabel}
          </span>
        </div>
        <h3 className="mt-2 font-[family-name:var(--era-font)] text-xl font-semibold leading-snug">
          {video.title}
        </h3>
        {video.summary && (
          <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
            {video.summary}
          </p>
        )}
        {isPlayable(video) ? (
          <MomentVideo
            video={{ youtubeId: video.youtubeId, title: video.title }}
            caption={null}
            playNoun={kindLabel.toLowerCase()}
            className="mt-4"
            priority={eager}
          />
        ) : (
          <>
          {video.posterVideoId && (
            <PosterStill
              posterVideoId={video.posterVideoId}
              title={video.title}
              watchUrl={video.watchUrl}
              priority={eager}
            />
          )}
          <a
            href={video.watchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="era-card mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition hover:opacity-90"
          >
            <span>
              Watch on {video.platform}
              <span className="sr-only">: {video.title}</span>
            </span>
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
          </a>
          </>
        )}

      </div>
    </li>
  );
}

/**
 * A link-out card's picture (#7378): the official trailer's thumbnail in the
 * same 16:9 frame as `VideoPoster`, but with no play glyph, because nothing
 * plays here. It links to the same watch page as the text link below it, so
 * it is hidden from assistive tech and the tab order (one link, not two). A
 * thumbnail that fails to load drops the card back to the text-only link.
 */
function PosterStill({
  posterVideoId,
  title,
  watchUrl,
  priority,
}: {
  posterVideoId: string;
  title: string;
  watchUrl: string;
  priority: boolean;
}) {
  const { Image } = useHost();
  const { still, onError } = useStillFallback([
    { url: youtubePosterUrl(posterVideoId), credit: title, kind: 'archival' },
  ]);
  if (!still) return null;
  return (
    <a
      href={watchUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-hidden
      tabIndex={-1}
      className="group mt-4 block"
    >
      <VideoFrame>
        <Image
          src={still.url}
          alt=""
          fill
          sizes="(max-width: 672px) 100vw, 672px"
          className="object-cover transition motion-safe:group-hover:scale-[1.03]"
          priority={priority}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          unoptimized
          onError={onError}
        />
      </VideoFrame>
    </a>
  );
}
