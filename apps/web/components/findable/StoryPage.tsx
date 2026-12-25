import Link from 'next/link';
import { PERSONAS, confidenceQualifier, getEra, type ContentItem } from '@swift2/experience';
import { SignificanceBadge } from '@swift2/ui/reader/era/SignificanceBadge';
import { TAG_META } from '@swift2/ui/reader/lib/tags';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { eraPath, eraPhrase, skyStarPath, storyExperiencePath, storyPath, threadPath } from '@/lib/longlive/findable';
import { momentDay, onThisDayPath } from '@/lib/longlive/on-this-day-paths';
import { storyKey, type StoryPageModel } from '@/lib/longlive/story';
import type { StoryShopSlot } from '@/lib/longlive/story-shop';
import { StoryBody } from './StoryBody';
import { StoryShop } from './StoryShop';
import {
  NeighbourLinks,
  Qualifier,
  SiteHeader,
  SkipLink,
  buttonLink,
  eyebrow,
  focusRing,
  navLink,
  sectionHeading,
  textLink,
} from './shared';

// The server-rendered page for one story (docs/specs/2026-12-12-findable-pages.md
// §5.2): a curated moment's own address, with its text, sources and media as
// plain HTML in its era's theme. It shows what the reader's moment view shows;
// the button opens the same moment inside the experience.

function Byline({ item }: { item: ContentItem }) {
  const persona = item.author ? PERSONAS[item.author] : undefined;
  if (!persona) return null;
  return (
    <p className="mt-4 text-sm text-[color:var(--era-ink-soft)]">
      <Link
        href={`/desk#${persona.slug}`}
        prefetch={false}
        className={`inline-flex items-center gap-2 rounded-sm py-1 hover:text-[color:var(--era-ink)] ${focusRing}`}
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 items-center justify-center rounded-full bg-[color:var(--era-accent)] text-xs font-semibold text-[color:var(--era-accent-fg)]"
        >
          {persona.mark}
        </span>
        <span>
          By <span className="font-medium text-[color:var(--era-ink)]">{persona.name}</span>
          <span className="sr-only">, one of our editorial characters. Meet the desk.</span>
        </span>
      </Link>
    </p>
  );
}

const storyNeighbour = (item?: ContentItem) =>
  item && {
    href: storyPath(storyKey(item)),
    title: item.title,
    detail: item.dateLabel,
    qualifier: confidenceQualifier(item.confidence),
  };

export function StoryPage({
  model,
  shop = [],
}: {
  model: StoryPageModel;
  /** The story’s shop slots. Empty while `STORY_SHOP_ENABLED` is off. */
  shop?: readonly StoryShopSlot[];
}) {
  const { item, era, covered, related, threads, previous, next } = model;
  const phrase = eraPhrase(era);
  // The story's date has a page of its own when the day is on record (On This Day).
  const day = momentDay(item);

  return (
    <div className="era-shell font-sans" style={eraStyle(era)}>
      <SkipLink />
      <SiteHeader>
        <Link href={eraPath(era.id)} prefetch={false} className={navLink}>
          {era.shortName}
        </Link>
      </SiteHeader>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <article className="mx-auto max-w-2xl px-5 pb-12 pt-8 sm:pt-12">
          <nav aria-label="Breadcrumb" className="mb-8 text-xs text-[color:var(--era-ink-soft)]">
            <ol className="flex list-none flex-wrap items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={`inline-block py-1 ${textLink}`}>
                  Long Live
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
            {era.name} ·{' '}
            {day ? (
              <Link
                href={onThisDayPath(day.slug)}
                prefetch={false}
                title={`Everything on ${day.label} in Taylor Swift history`}
                className={`rounded-sm underline decoration-[color:var(--era-line)] underline-offset-4 hover:decoration-[color:var(--era-accent)] ${focusRing}`}
              >
                <time dateTime={item.date}>{item.dateLabel}</time>
              </Link>
            ) : (
              <time dateTime={item.date}>{item.dateLabel}</time>
            )}
          </p>
          {item.significance && (
            <div className="mt-3">
              <SignificanceBadge significance={item.significance} size="detail" />
            </div>
          )}
          <h1 className="mt-3 font-era text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            {item.title}
          </h1>
          <Byline item={item} />
          {item.tags.length > 0 && (
            <ul aria-label="Topics" className="mt-4 flex list-none flex-wrap gap-1.5 p-0">
              {item.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-full border border-[color:var(--era-line)] px-2.5 py-0.5 text-xs font-medium text-[color:var(--era-ink-soft)]"
                >
                  {TAG_META[tag].label}
                </li>
              ))}
            </ul>
          )}

          <StoryBody item={item} />

          {covered.length > 0 && (
            <section aria-labelledby="more-heading" className="mt-14">
              <h2 id="more-heading" className={sectionHeading}>
                More from this story
              </h2>
              {covered.map((moment) => (
                <section
                  key={moment.id}
                  id={storyKey(moment)}
                  aria-labelledby={`${storyKey(moment)}-heading`}
                  className="mt-8 scroll-mt-4 border-t border-[color:var(--era-line)] pt-8"
                >
                  <p className="text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                    <time dateTime={moment.date}>{moment.dateLabel}</time>
                  </p>
                  <h3
                    id={`${storyKey(moment)}-heading`}
                    className="mt-2 font-era text-2xl font-semibold leading-snug sm:text-3xl"
                  >
                    {moment.title}
                  </h3>
                  <StoryBody item={moment} nested />
                </section>
              ))}
            </section>
          )}

          <StoryShop slots={shop} />

          <p className="mt-12">
            <Link
              href={storyExperiencePath(storyKey(item))}
              prefetch={false}
              className={buttonLink}
            >
              Open this moment in the time machine
            </Link>
          </p>
          <p className="mt-4">
            <Link href={skyStarPath(storyKey(item))} prefetch={false} className={`inline-block py-1 ${textLink}`}>
              Find this story’s star in the sky
            </Link>
          </p>

          <DailyGameInvite className="mt-10" />
        </article>

        {(related.length > 0 || threads.length > 0) && (
          <section
            aria-labelledby="related-heading"
            className="border-t border-[color:var(--era-line)] bg-[color:var(--era-surface)]"
          >
            <div className="mx-auto max-w-2xl px-5 py-12">
              <h2 id="related-heading" className={sectionHeading}>
                Keep reading
              </h2>
              {related.length > 0 && (
                <ul className="mt-6 list-none space-y-5 p-0">
                  {related.map((other) => (
                    <li key={other.id}>
                      <p className="text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                        {getEra(other.eraId).name} ·{' '}
                        <time dateTime={other.date}>{other.dateLabel}</time>
                        {confidenceQualifier(other.confidence) ? (
                          <Qualifier label={confidenceQualifier(other.confidence)!} />
                        ) : null}
                      </p>
                      <Link
                        href={storyPath(storyKey(other))}
                        prefetch={false}
                        className={`mt-1 inline-block py-0.5 font-era text-xl font-semibold leading-snug ${textLink}`}
                      >
                        {other.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {threads.length > 0 && (
                <p className="mt-8 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
                  Part of a bigger story:{' '}
                  {threads.map((thread, i) => (
                    <span key={thread.id}>
                      {i > 0 && ', '}
                      <Link
                        href={threadPath(thread.id)}
                        prefetch={false}
                        className={`inline-block py-1 text-[color:var(--era-ink)] ${textLink}`}
                      >
                        {thread.title}
                      </Link>
                    </span>
                  ))}
                </p>
              )}
            </div>
          </section>
        )}

        <NeighbourLinks
          label={`More of the ${phrase}`}
          before="The story before"
          after="The story after"
          previous={storyNeighbour(previous)}
          next={storyNeighbour(next)}
        />

        <p className="mx-auto max-w-5xl px-4 pb-16 pt-2">
          <Link href={eraPath(era.id)} prefetch={false} className={`inline-block py-1 ${textLink}`}>
            Every story of the {phrase}
          </Link>
          {day ? (
            <>
              {' · '}
              <Link
                href={onThisDayPath(day.slug)}
                prefetch={false}
                className={`inline-block py-1 ${textLink}`}
              >
                Everything else on {day.label}
              </Link>
            </>
          ) : null}
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
