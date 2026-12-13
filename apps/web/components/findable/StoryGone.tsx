import Link from 'next/link';
import { CURRENT_ERA_ID, formatFullDate, getEra, type Era } from '@swift2/experience';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { eraPath, eraPhrase } from '@/lib/longlive/findable';
import { SiteHeader, SkipLink, eyebrow, textLink } from './shared';

// What a withdrawn story's address shows (docs/specs/2026-12-12-findable-pages.md
// §4.3). The proxy sends it with a 410, so a crawler drops the URL while a
// person who followed an old link is told why and where to go next.
export function StoryGone({ on, reason, era }: { on: string; reason: string; era?: Era }) {
  return (
    <div className="era-shell font-sans" style={eraStyle(era ?? getEra(CURRENT_ERA_ID))}>
      <SkipLink />
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-2xl px-5 py-16 sm:py-24">
          <p className={eyebrow}>Withdrawn</p>
          <h1 className="mt-3 font-era text-balance text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
            This story is no longer on Long Live
          </h1>
          <p className="mt-6 text-lg leading-relaxed">
            We took it down on <time dateTime={on}>{formatFullDate(on)}</time>. {reason}
          </p>
          <p className="mt-8">
            {era ? (
              <Link
                href={eraPath(era.id)}
                prefetch={false}
                className={`inline-block py-1 ${textLink}`}
              >
                Every story of the {eraPhrase(era)}
              </Link>
            ) : (
              <Link href="/" prefetch={false} className={`inline-block py-1 ${textLink}`}>
                Back to Long Live
              </Link>
            )}
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
