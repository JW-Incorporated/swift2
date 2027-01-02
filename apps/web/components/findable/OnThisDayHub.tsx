import Link from 'next/link';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { storyPath } from '@/lib/longlive/findable-paths';
import { onThisDayPath, type HubModel } from '@/lib/longlive/on-this-day';
import { dayHolds, topMoments } from '@/lib/longlive/on-this-day-meta';
import { BirthdayPicker, LocalToday } from './BirthdayPicker';
import { NewsletterInvite } from './NewsletterSignup';
import {
  Qualifier,
  SiteHeader,
  SkipLink,
  buttonLink,
  eyebrow,
  sectionHeading,
  textLink,
} from './shared';

// The On This Day hub (`/on-this-day`, docs/specs/2026-12-23-on-this-day.md
// §4): today's date, the birthday picker, and a plain link to each of the 366
// date pages. Server-rendered in the theme of today's date.

// Styled once on the list: 366 links each carrying their own classes would triple the page.
const dayGrid = [
  'mt-3 grid list-none grid-cols-7 gap-1 p-0 sm:grid-cols-[repeat(16,minmax(0,1fr))]',
  '[&_a]:flex [&_a]:h-10 [&_a]:items-center [&_a]:justify-center [&_a]:rounded-lg [&_a]:text-sm [&_a]:tabular-nums',
  '[&_a]:text-[color:var(--era-ink-soft)]',
  '[&_a[data-on]]:border [&_a[data-on]]:border-[color:var(--era-line)] [&_a[data-on]]:font-semibold [&_a[data-on]]:text-[color:var(--era-ink)]',
  '[&_a:hover]:bg-[color:var(--era-line)]',
  '[&_a:focus-visible]:outline-none [&_a:focus-visible]:ring-2 [&_a:focus-visible]:ring-[color:var(--era-ink)]',
].join(' ');

export function OnThisDayHub({ model }: { model: HubModel }) {
  const { today, months, totals } = model;
  const holds = dayHolds(today);
  const leads = topMoments(today, 3);
  const nearest = [today.nearest.before, today.nearest.after].filter((found) => found !== undefined);
  return (
    <div className="era-shell font-sans" style={eraStyle(today.theme)}>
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
              <li aria-current="page">On this day</li>
            </ol>
          </nav>

          <p className={eyebrow}>The vault by date · fan-made</p>
          <h1 className="mt-4 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            On this day in Taylor Swift history
          </h1>
          <p className="mt-6 text-pretty text-base leading-relaxed sm:text-lg">
            Every date of the year has a page: {totals.moments} sourced moments, {totals.nights} tour
            nights and {totals.releases} releases, filed under the day they happened. One of them is
            your birthday.
          </p>

          <section aria-labelledby="today-heading" className="era-card mt-10 rounded-2xl border p-5">
            <p className={eyebrow}>Today</p>
            <h2 id="today-heading" className="mt-2 font-era text-3xl font-semibold tracking-tight">
              {today.day.label}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
              {holds
                ? `${holds.charAt(0).toUpperCase()}${holds.slice(1)}.`
                : 'Nothing in the vault happened on this date yet.'}
            </p>
            {leads.length > 0 && (
              <ul className="mt-4 list-none space-y-2 p-0">
                {leads.map((moment) => (
                  <li key={moment.key} className="text-base leading-snug">
                    <span className="mr-2 text-sm tabular-nums text-[color:var(--era-ink-soft)]">
                      {moment.year}
                    </span>
                    <Link href={storyPath(moment.key)} prefetch={false} className={textLink}>
                      {moment.title}
                    </Link>
                    {moment.qualifier ? <Qualifier label={moment.qualifier} /> : null}
                  </li>
                ))}
              </ul>
            )}
            {nearest.length > 0 && (
              <p className="mt-3 text-base leading-relaxed">
                The closest dates that hold something:{' '}
                {nearest.map((found, i) => (
                  <span key={found.day.slug}>
                    {i > 0 && ' and '}
                    <Link href={onThisDayPath(found.day.slug)} prefetch={false} className={textLink}>
                      {found.day.label}
                    </Link>
                  </span>
                ))}
                .
              </p>
            )}
            <div className="mt-5">
              <Link href={onThisDayPath(today.day.slug)} prefetch={false} className={buttonLink}>
                Open {today.day.label}
              </Link>
            </div>
            <LocalToday serverDay={today.day} />
          </section>

          <section aria-labelledby="yours-heading" className="mt-12">
            <p className={eyebrow}>Your Taylor day</p>
            <h2 id="yours-heading" className={`mt-3 ${sectionHeading}`}>
              Find your birthday
            </h2>
            <p className="mt-2 text-pretty text-base leading-relaxed">
              Pick the day you were born and see everything Taylor did on it.
            </p>
            <div className="mt-5">
              <BirthdayPicker />
            </div>
          </section>

          <NewsletterInvite className="mt-12" />

          <section aria-labelledby="year-heading" className="mt-14">
            <p className={eyebrow}>The whole year</p>
            <h2 id="year-heading" className={`mt-3 ${sectionHeading}`}>
              All 366 dates
            </h2>
            <p className="mt-2 text-sm text-[color:var(--era-ink-soft)]">
              {totals.daysWithEntries} dates hold something so far. Those are outlined.
            </p>
            {months.map((month) => (
              <section key={month.name} aria-labelledby={`m-${month.name}`} className="mt-8">
                <h3 id={`m-${month.name}`} className="font-era text-xl font-semibold">
                  {month.name}
                </h3>
                <ol className={dayGrid}>
                  {month.days.map(({ day, entries }) => (
                    <li key={day.slug}>
                      <Link
                        href={onThisDayPath(day.slug)}
                        prefetch={false}
                        data-on={entries > 0 ? '' : undefined}
                        aria-label={`${day.label}: ${entries === 0 ? 'nothing yet' : `${entries} ${entries === 1 ? 'entry' : 'entries'}`}`}
                      >
                        {day.day}
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
