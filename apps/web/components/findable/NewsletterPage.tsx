import Link from 'next/link';
import { CURRENT_ERA_ID, getEra } from '@swift2/experience';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { storyPath } from '@/lib/longlive/findable-paths';
import type { SignupState } from '@/lib/longlive/newsletter';
import { releaseKindLabel } from '@/lib/longlive/on-this-day-meta';
import { onThisDayPath } from '@/lib/longlive/on-this-day-paths';
import { NEWSLETTER_NAME, yearsAgoLabel, type WeeklyDigest } from '@/lib/longlive/weekly-digest';
import { NewsletterSignup } from './NewsletterSignup';
import { SiteHeader, SkipLink, eyebrow, sectionHeading, textLink } from './shared';

// The sign-up page (`/newsletter`, docs/specs/2026-12-24-audience.md §5): what
// the weekly email is, the form, and this week's issue printed in full, so a
// visitor sees exactly what they are signing up for. The issue is the same
// model the email is written from (`weekly-digest.ts`). Server-rendered, no
// script, in the theme of the era the issue opens on.

const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

export function NewsletterPage({ digest, state }: { digest: WeeklyDigest; state?: SignupState }) {
  const { lead } = digest;
  return (
    <div className="era-shell font-sans" style={eraStyle(getEra(lead?.eraId ?? CURRENT_ERA_ID))}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-8 text-xs text-[color:var(--era-ink-soft)]">
            <ol className="flex list-none items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={textLink}>
                  Long Live
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page">Weekly email</li>
            </ol>
          </nav>

          <p className={eyebrow}>{NEWSLETTER_NAME} · fan-made</p>
          <h1 className="mt-4 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            This week in Taylor Swift history, by email
          </h1>
          <p className="mt-6 text-pretty text-base leading-relaxed sm:text-lg">
            Every Monday: what happened on each date of the week ahead, in every year of her
            career, and what is new in the vault. Every line links to a sourced story. Free, and
            made by fans, not by Taylor Swift or her team.
          </p>

          <div className="mt-8">
            <NewsletterSignup state={state} />
          </div>

          <section aria-labelledby="issue-heading" className="mt-14">
            <p className={eyebrow}>This week’s issue</p>
            <h2 id="issue-heading" className={`mt-3 ${sectionHeading}`}>
              {digest.range}
            </h2>

            {lead ? (
              <div className="era-card mt-6 rounded-2xl border p-5">
                <p className="text-sm text-[color:var(--era-ink-soft)]">
                  {yearsAgoLabel(lead.yearsAgo)}, on {lead.day.label}
                </p>
                <h3 className="mt-1 font-era text-2xl font-semibold leading-tight">
                  <Link href={storyPath(lead.key)} prefetch={false} className={textLink}>
                    {lead.title}
                  </Link>
                </h3>
                {lead.summary ? (
                  <p className="mt-2 text-pretty text-base leading-relaxed">{lead.summary}</p>
                ) : null}
              </div>
            ) : null}

            {digest.days.map((day) => (
              <section key={day.date} aria-labelledby={`d-${day.date}`} className="mt-8">
                <h3 id={`d-${day.date}`} className="font-era text-xl font-semibold">
                  {day.weekday}, {day.day.label}
                </h3>
                <ul className="mt-3 list-none space-y-2 p-0">
                  {day.moments.map((moment) => (
                    <li key={moment.key} className="text-base leading-snug">
                      <span className="mr-2 text-sm tabular-nums text-[color:var(--era-ink-soft)]">
                        {moment.year}
                      </span>
                      <Link href={storyPath(moment.key)} prefetch={false} className={textLink}>
                        {moment.title}
                      </Link>
                    </li>
                  ))}
                  {day.releases.map((release) => (
                    <li key={`${release.date}-${release.title}`} className="text-base leading-snug">
                      <span className="mr-2 text-sm tabular-nums text-[color:var(--era-ink-soft)]">
                        {release.date.slice(0, 4)}
                      </span>
                      {release.title} came out ({releaseKindLabel(release.kind)})
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm text-[color:var(--era-ink-soft)]">
                  {day.nights > 0 ? `${plural(day.nights, 'tour night')} on this date. ` : ''}
                  <Link href={onThisDayPath(day.day.slug)} prefetch={false} className={textLink}>
                    {day.more > 0 ? `${plural(day.more, 'more moment')} and the full list` : 'The full list'}{' '}
                    for {day.day.label}
                  </Link>
                </p>
              </section>
            ))}

            {digest.fresh.length > 0 ? (
              <section aria-labelledby="fresh-heading" className="mt-10">
                <h3 id="fresh-heading" className="font-era text-xl font-semibold">
                  New in the vault
                </h3>
                <ul className="mt-3 list-none space-y-2 p-0">
                  {digest.fresh.map((story) => (
                    <li key={story.key} className="text-base leading-snug">
                      <Link href={storyPath(story.key)} prefetch={false} className={textLink}>
                        {story.title}
                      </Link>
                      <span className="ml-2 text-sm text-[color:var(--era-ink-soft)]">
                        {story.dateLabel}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
