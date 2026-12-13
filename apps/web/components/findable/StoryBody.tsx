import Image from 'next/image';
import {
  focalPointOf,
  isEraArtFallback,
  primaryImageRef,
  qualifiedHeadline,
  type ContentItem,
  type ImageRef,
} from '@swift2/experience';
import { outletLabel } from '@swift2/shared';
import { MomentVideo } from '@swift2/ui/reader/era/MomentVideo';
import {
  detailVideoFor,
  heroVideoFor,
  imageDuplicatesPageVideo,
} from '@swift2/ui/reader/lib/video-affordance';
import {
  ConfidenceBanner,
  ConfidenceNote,
  chipOutlet,
} from '@swift2/ui/reader/moment/ConfidenceBanner';
import {
  IMAGE_KIND_BADGE,
  IMAGE_KIND_NOTE,
  isRemoteUrl,
} from '@swift2/ui/reader/moment/momentShared';
import { RumorSection } from '@swift2/ui/reader/moment/RumorSection';
import { textLink } from './shared';

// One moment's own content on a story page (docs/specs/2026-12-12-findable-pages.md
// §5.2), in the order the reader's MomentDetail shows it: the confidence chip
// before any media, the confirmed text kept apart from what is only rumoured,
// then the sources. Used for the story itself and for each moment it covers.

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const subHeading =
  'mt-8 text-sm font-bold uppercase tracking-wider text-[color:var(--era-ink-soft)]';

function StoryFigure({ img, title, lead }: { img: ImageRef; title: string; lead?: boolean }) {
  return (
    <figure className="era-card overflow-hidden rounded-2xl border">
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        <Image
          src={img.url}
          alt={img.caption ?? `Photo: ${title}`}
          fill
          priority={lead}
          sizes="(min-width: 42rem) 42rem, 100vw"
          unoptimized={isRemoteUrl(img.url)}
          className="object-cover"
          style={{ objectPosition: focalPointOf(img) }}
        />
      </div>
      {(img.kind !== 'primary' || img.caption || img.credit) && (
        <figcaption className="space-y-1.5 p-3">
          {img.kind !== 'primary' && (
            <p className="text-xs font-medium text-[color:var(--era-ink-soft)]">
              {IMAGE_KIND_BADGE[img.kind]}
              {img.kind === 'reference' ? `. ${IMAGE_KIND_NOTE.reference}` : ''}
            </p>
          )}
          {img.caption && <p className="text-sm leading-relaxed">{img.caption}</p>}
          {img.credit && (
            <p className="text-xs text-[color:var(--era-ink-soft)]">Credit: {img.credit}</p>
          )}
        </figcaption>
      )}
    </figure>
  );
}

export function StoryBody({
  item,
  nested = false,
}: {
  item: ContentItem;
  /** A covered moment under "More from this story": its headings sit one level down. */
  nested?: boolean;
}) {
  const Heading = nested ? 'h4' : 'h2';
  const video = heroVideoFor(item) ?? detailVideoFor(item)?.video;
  const playable = video && YOUTUBE_ID.test(video.youtubeId) ? video : undefined;
  // A moment whose only image is the era's artwork has no photo of its own to show.
  const photos = item.images.filter(
    (img) => !isEraArtFallback(img.url) && !imageDuplicatesPageVideo(item, img.url),
  );
  const lead = photos.find((img) => img === primaryImageRef(item)) ?? photos[0];
  const hasRumors = (item.rumors?.length ?? 0) > 0;

  return (
    <>
      {/* The chip comes before the footage and the photos: a reader must meet
          "Rumor — unconfirmed" before the media, never after (MomentDetail). */}
      {item.confidence && (
        <ConfidenceBanner confidence={item.confidence} outlet={chipOutlet(item.sources?.[0])} />
      )}
      {playable && <MomentVideo video={playable} priority={!nested} />}
      {/* The poster above plays through a script. Without one it cannot, so the video gets a plain link. */}
      {playable && (
        <noscript>
          <p className="mt-3 text-sm">
            <a
              href={`https://www.youtube.com/watch?v=${playable.youtubeId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-block py-1 ${textLink}`}
            >
              Watch “{playable.title}” on YouTube
            </a>
          </p>
        </noscript>
      )}
      {lead && (
        <div className="mt-6">
          <StoryFigure img={lead} title={qualifiedHeadline(item)} lead={!nested && !playable} />
        </div>
      )}

      <p className="mt-7 text-pretty text-xl font-medium leading-relaxed">{item.summary}</p>
      {hasRumors && <Heading className={subHeading}>What&rsquo;s confirmed</Heading>}
      <div className="mt-6 space-y-6 text-lg leading-relaxed">
        {item.body.map((para, i) => (
          <p key={i} className="text-pretty">
            {para}
          </p>
        ))}
        {photos
          .filter((img) => img !== lead)
          .map((img, i) => (
            <StoryFigure key={`${img.url}-${i}`} img={img} title={qualifiedHeadline(item)} />
          ))}
      </div>

      {/* The reader embeds the post a moment is about; this page loads nothing from a third party,
          so it links to the post instead: a story built on a post always shows where to read it. */}
      {item.socialPost && (
        <p className="mt-8 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
          {item.socialPost.label}{' '}
          <a
            href={`https://www.instagram.com/p/${item.socialPost.shortcode}/`}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-block py-0.5 text-[color:var(--era-ink)] ${textLink}`}
          >
            See the post on Instagram
          </a>
        </p>
      )}

      {hasRumors && item.rumors && <RumorSection rumors={item.rumors} />}
      {item.confidence && <ConfidenceNote confidence={item.confidence} />}

      {item.sources && item.sources.length > 0 && (
        <>
          <Heading className={subHeading}>{item.sources.length > 1 ? 'Sources' : 'Source'}</Heading>
          <ul className="mt-3 list-none space-y-1.5 p-0 text-sm">
            {item.sources.map((source, i) => (
              <li key={`${source.url}-${i}`}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-block py-0.5 ${textLink}`}
                >
                  {outletLabel(source)}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
