import Link from 'next/link';
import { ERAS } from '@swift2/experience';
import { vaultStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import {
  SiteHeader,
  SkipLink,
  Qualifier,
  eyebrow,
  sectionHeading,
  textLink,
} from '@/components/findable/shared';
import { eraPath, eraPhrase, storyPath } from '@/lib/longlive/findable-paths';
import { skyCounts, skyList, skySummary } from '@/lib/longlive/sky-page';
import { SkyStage } from './SkyStage';

// The server-rendered `/sky` page (docs/specs/2026-12-23-the-sky.md), in the Threads vault's
// gold-on-charcoal palette. Without scripts it is a heading, what the page is, and every story as
// a link, era by era; the galaxy is drawn over that by `SkyStage`.

// The current era has close to two hundred rows, so the list is styled once on the `<ol>`.
const rows = [
  'mt-5 grid list-none gap-x-10 gap-y-3 p-0 md:grid-cols-2',
  '[&_time]:block [&_time]:text-xs [&_time]:uppercase [&_time]:tracking-widest [&_time]:text-[color:var(--era-ink-soft)]',
  '[&_a]:mt-0.5 [&_a]:inline-block [&_a]:rounded-sm [&_a]:py-0.5 [&_a]:leading-snug [&_a]:underline [&_a]:decoration-[color:var(--era-line)] [&_a]:underline-offset-4',
  '[&_a:hover]:decoration-[color:var(--era-accent)]',
  '[&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-[color:var(--era-ink)] [&_a:focus-visible]:ring-offset-2 [&_a:focus-visible]:ring-offset-[color:var(--era-bg)]',
].join(' ');

export function SkyPage() {
  const counts = skyCounts();
  const list = skyList();
  const intro = (
    <header className="px-4 lg:px-0 lg:pt-1">
      <nav aria-label="Breadcrumb" className="mb-3 text-xs text-[color:var(--era-ink-soft)]">
        <ol className="flex list-none items-center gap-2 p-0">
          <li>
            <Link href="/" prefetch={false} className={textLink}>
              Long Live
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page">The Sky</li>
        </ol>
      </nav>
      <p className={eyebrow}>The Long Live sky · fan-made</p>
      <h1 className="mt-2 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight lg:text-5xl">
        Every story is a star
      </h1>
      <p className="mt-3 text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)] sm:text-base">
        Taylor Swift’s whole career as one galaxy: {ERAS[0]!.start.slice(0, 4)} at the centre, today
        at the edge. Tap a star to read its story.
      </p>
    </header>
  );
  return (
    <div className="era-shell font-sans" style={vaultStyle()}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-[96rem] pt-5 lg:pt-6">
          <SkyStage stars={counts.stories} intro={intro} />
          <noscript>
            <p className="px-4 py-6 text-center text-sm text-[color:var(--era-ink-soft)]">
              The galaxy is drawn with JavaScript. Every star is in the list below.
            </p>
          </noscript>
        </div>

        <section
          aria-labelledby="sky-list-heading"
          className="mt-12 border-t border-[color:var(--era-line)]"
        >
          <div className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
            <p className={eyebrow}>The same sky, as a list</p>
            <h2 id="sky-list-heading" className={`mt-3 ${sectionHeading}`}>
              All {counts.stories} stars, era by era
            </h2>
            <p className="mt-3 max-w-3xl text-pretty text-base leading-relaxed text-[color:var(--era-ink-soft)]">
              {skySummary()}
            </p>
            <div className="mt-8 space-y-3">
              {list.map(({ era, stories }) => (
                <details key={era.id} className="era-card rounded-2xl border px-5 py-4">
                  <summary className="cursor-pointer list-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] [&::-webkit-details-marker]:hidden">
                    <span
                      aria-hidden
                      className="mr-3 inline-block size-2.5 rounded-full align-middle"
                      style={{ background: era.theme.accent }}
                    />
                    <span className="font-era text-xl font-semibold">{era.name}</span>
                    <span className="ml-3 text-sm text-[color:var(--era-ink-soft)]">
                      {era.yearLabel} · {stories.length} {stories.length === 1 ? 'star' : 'stars'}
                    </span>
                  </summary>
                  <p className="mt-4 text-sm">
                    <Link href={eraPath(era.id)} prefetch={false} className={textLink}>
                      Taylor Swift’s {eraPhrase(era)}, in full
                    </Link>
                  </p>
                  <ol className={rows}>
                    {stories.map((story) => (
                      <li key={story.key}>
                        {story.date ? (
                          <time dateTime={story.date}>{story.dateLabel}</time>
                        ) : (
                          <span>{story.dateLabel}</span>
                        )}
                        <Link href={storyPath(story.key)} prefetch={false}>
                          {story.title}
                        </Link>
                        {story.qualifier ? <Qualifier label={story.qualifier} /> : null}
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
