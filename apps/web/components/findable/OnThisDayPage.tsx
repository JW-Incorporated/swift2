import Link from 'next/link';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { eraPath, eraPhrase, storyPath } from '@/lib/longlive/findable-paths';
import {
  ON_THIS_DAY_PATH,
  onThisDayPath,
  type DayCount,
  type DayPageModel,
  type DayRef,
  type DayYear,
} from '@/lib/longlive/on-this-day';
import { ERA_WINDOWS, dayHolds, releaseKindLabel } from '@/lib/longlive/on-this-day-meta';
import { TAYLOR_BIRTH } from '@/lib/longlive/your-day';
import {
  NeighbourLinks,
  Qualifier,
  SiteHeader,
  SkipLink,
  eyebrow,
  navLink,
  textLink,
} from './shared';
import { NewsletterInvite } from './NewsletterSignup';
import { YourDayPanel } from './YourDayPanel';

// A server-rendered date page (`/on-this-day/<month>-<day>`,
// docs/specs/2026-12-23-on-this-day.md). Plain HTML in the theme of the era
// with the most moments on the date, so it reads the same with JavaScript off.
// The one client island is the birthday panel.

const kicker = 'text-xs font-semibold uppercase tracking-widest text-[color:var(--era-ink-soft)]';
const sourceLink = `text-xs text-[color:var(--era-ink-soft)] ${textLink}`;

/** "Taylor was 19", or "Taylor turned 20" on her birthday. Nothing before she was born. */
function herAge(year: number, day: DayRef): string | undefined {
  const birthday = day.month === TAYLOR_BIRTH.month && day.day === TAYLOR_BIRTH.day;
  const before =
    day.month < TAYLOR_BIRTH.month || (day.month === TAYLOR_BIRTH.month && day.day < TAYLOR_BIRTH.day);
  const age = year - TAYLOR_BIRTH.year - (before ? 1 : 0);
  if (age < 1) return undefined;
  return birthday ? `Taylor turned ${age}` : `Taylor was ${age}`;
}

function YearSection({ row, day }: { row: DayYear; day: DayRef }) {
  const age = herAge(row.year, day);
  return (
    <section aria-labelledby={`y${row.year}`} className="mt-10 scroll-mt-6">
      <h2 id={`y${row.year}`} className="flex items-baseline gap-3">
        <span className="font-era text-3xl font-semibold tracking-tight sm:text-4xl">{row.year}</span>
        {age ? <span className="text-sm text-[color:var(--era-ink-soft)]">{age}</span> : null}
      </h2>
      <ul className="mt-4 list-none space-y-3 p-0">
        {row.releases.map((release) => (
          <li key={`r-${release.title}`} className="era-card rounded-2xl border p-5">
            <p className={kicker}>Released · {releaseKindLabel(release.kind)}</p>
            <p className="mt-1 font-era text-xl font-semibold leading-snug">{release.title}</p>
            <a href={release.source.url} rel="noopener noreferrer" className={sourceLink}>
              Source: {release.source.name}
            </a>
          </li>
        ))}
        {row.moments.map((moment) => (
          <li
            key={moment.key}
            className="era-card rounded-2xl border border-l-4 p-5"
            style={{ borderLeftColor: moment.era.theme.accent }}
          >
            <p className={kicker}>
              <Link href={eraPath(moment.era.id)} prefetch={false} className={textLink}>
                {eraPhrase(moment.era)}
              </Link>
              {moment.qualifier ? <Qualifier label={moment.qualifier} /> : null}
            </p>
            <h3 className="mt-1 font-era text-xl font-semibold leading-snug">
              <Link href={storyPath(moment.key)} prefetch={false} className={textLink}>
                {moment.title}
              </Link>
            </h3>
            {moment.summary ? (
              <p className="mt-2 text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
                {moment.summary}
              </p>
            ) : null}
          </li>
        ))}
        {row.nights.map((night) => (
          <li
            key={`n-${night.tour}-${night.city}-${night.venue}`}
            className="rounded-2xl border border-dashed border-[color:var(--era-line)] px-5 py-4"
          >
            <p className={kicker}>Tour night · {night.tour}</p>
            <p className="mt-1 text-base leading-snug">
              {night.city}, {night.venue}
              {night.country ? ` · ${night.country}` : ''}
            </p>
            <a href={night.source.url} rel="noopener noreferrer" className={sourceLink}>
              Tour dates: {night.source.name}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function NearestDay({ found, label }: { found?: DayCount; label: string }) {
  if (!found) return null;
  return (
    <li>
      <span className={kicker}>{label}</span>{' '}
      <Link href={onThisDayPath(found.day.slug)} prefetch={false} className={textLink}>
        {found.day.label}
      </Link>{' '}
      <span className="text-sm text-[color:var(--era-ink-soft)]">
        ({found.entries} {found.entries === 1 ? 'entry' : 'entries'})
      </span>
    </li>
  );
}

export function OnThisDayPage({ model }: { model: DayPageModel }) {
  const { day } = model;
  const holds = dayHolds(model);
  return (
    <div className="era-shell font-sans" style={eraStyle(model.theme)}>
      <SkipLink />
      <SiteHeader>
        <Link href={ON_THIS_DAY_PATH} prefetch={false} className={navLink}>
          On this day
        </Link>
      </SiteHeader>

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <article className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:pt-16">
          <nav aria-label="Breadcrumb" className="mb-8 text-xs text-[color:var(--era-ink-soft)]">
            <ol className="flex list-none items-center gap-2 p-0">
              <li>
                <Link href="/" prefetch={false} className={textLink}>
                  Long Live
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href={ON_THIS_DAY_PATH} prefetch={false} className={textLink}>
                  On this day
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page">{day.label}</li>
            </ol>
          </nav>

          <p className={eyebrow}>On this day · fan-made</p>
          <h1 className="mt-4 font-era text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            {day.label} in Taylor Swift history
          </h1>
          <p className="mt-6 text-pretty text-base leading-relaxed sm:text-lg">
            {holds
              ? `The Long Live vault holds ${holds}. Every moment links to its sources.`
              : `Nothing in the Long Live vault happened on ${day.label} yet. The vault only places a moment on a date when the day itself is on record.`}
          </p>

          <YourDayPanel
            day={day}
            eras={ERA_WINDOWS}
            years={model.years.map((row) => row.year)}
          />

          {model.years.map((row) => (
            <YearSection key={row.year} row={row} day={day} />
          ))}

          {model.entryCount === 0 && (
            <section aria-labelledby="nearest-heading" className="mt-10">
              <h2 id="nearest-heading" className="font-era text-2xl font-semibold">
                The closest dates in the vault
              </h2>
              <ul className="mt-4 list-none space-y-2 p-0">
                <NearestDay found={model.nearest.before} label="Before" />
                <NearestDay found={model.nearest.after} label="After" />
              </ul>
            </section>
          )}

          <NewsletterInvite className="mt-12" />
        </article>
      </main>

      <NeighbourLinks
        label="Neighbouring dates"
        before="The day before"
        after="The day after"
        previous={{
          href: onThisDayPath(model.previous.slug),
          title: model.previous.label,
          detail: 'in Taylor Swift history',
        }}
        next={{
          href: onThisDayPath(model.next.slug),
          title: model.next.label,
          detail: 'in Taylor Swift history',
        }}
      />
      <SiteFooter />
    </div>
  );
}
