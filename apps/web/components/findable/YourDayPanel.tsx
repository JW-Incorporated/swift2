'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { eraPath } from '@/lib/longlive/findable-paths';
import {
  ON_THIS_DAY_PATH,
  dayRef,
  onThisDayPath,
  type DayRef,
} from '@/lib/longlive/on-this-day-paths';
import {
  atYourAgeFact,
  atYourAgeLine,
  birthDate,
  bornFact,
  bornLine,
  shareLine,
  sharesHerBirthday,
  type EraWindow,
} from '@/lib/longlive/your-day';
import { buttonLink, eyebrow, focusRing, textLink } from './classes';
import { readYear, useBirthday } from './use-birthday';

// "Your Taylor day": the birthday panel on a date page
// (docs/specs/2026-12-23-on-this-day.md §4). The birthday stays in this
// browser; the two facts are worked out here from the era windows. With
// JavaScript off, and until hydration, it is a plain link to the hub.

const panel = 'era-card mt-8 rounded-2xl border p-5';
const lead = 'mt-2 font-era text-2xl font-semibold leading-snug';
const soft = 'text-sm leading-relaxed text-[color:var(--era-ink-soft)]';
const quiet = `rounded-sm text-sm underline underline-offset-4 text-[color:var(--era-ink-soft)] hover:text-[color:var(--era-ink)] ${focusRing}`;
const field = `h-12 w-28 rounded-full border border-[color:var(--era-line)] bg-transparent px-4 text-base ${focusRing}`;

const YEAR_FIELD_ID = 'your-day-year';

function YearField({ id }: { id: string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-xs text-[color:var(--era-ink-soft)]">
      Birth year (optional)
      {/* No name: a form that falls back to a plain submit has no year to send. */}
      <input id={id} type="text" inputMode="numeric" maxLength={4} placeholder="1994" className={field} />
    </label>
  );
}

export function YourDayPanel({
  day,
  eras,
  years,
}: {
  day: DayRef;
  eras: EraWindow[];
  /** The years this page has entries for: a fan born on one gets a link to it. */
  years: number[];
}) {
  const { ready, birthday, today, save, forget } = useBirthday();
  const [shared, setShared] = useState<'copied' | 'failed' | null>(null);

  const heading = (
    <h2 id="your-day-heading" className={eyebrow}>
      Your Taylor day
    </h2>
  );

  if (!ready || !today) {
    return (
      <section aria-labelledby="your-day-heading" className={panel}>
        {heading}
        <p className={`mt-2 ${soft}`}>
          <Link href={ON_THIS_DAY_PATH} prefetch={false} className={textLink}>
            Find your birthday in Taylor Swift history
          </Link>
        </p>
      </section>
    );
  }

  const claim = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem(YEAR_FIELD_ID);
    const year = readYear(input instanceof HTMLInputElement ? input.value : null, today.year);
    save({ month: day.month, day: day.day, ...(year ? { year } : {}) });
  };

  if (!birthday) {
    return (
      <section aria-labelledby="your-day-heading" className={panel}>
        {heading}
        <p className={lead}>Is {day.label} your birthday?</p>
        <p className={`mt-2 ${soft}`}>
          Make it your Taylor day. Add your birth year to see which era you were born in, and where
          Taylor was at your age.
        </p>
        <form onSubmit={claim} className="mt-4 flex flex-wrap items-end gap-3">
          <YearField id={YEAR_FIELD_ID} />
          <button type="submit" className={buttonLink}>
            It’s my birthday
          </button>
        </form>
        <p className={`mt-3 ${soft}`}>
          Saved in this browser only, never sent to us.{' '}
          <Link href={ON_THIS_DAY_PATH} prefetch={false} className={textLink}>
            Find another date
          </Link>
        </p>
      </section>
    );
  }

  const mine = dayRef(birthday.month, birthday.day);
  if (!mine || mine.slug !== day.slug) {
    return (
      <section aria-labelledby="your-day-heading" className={panel}>
        {heading}
        <p className={`mt-2 ${soft}`}>
          {mine ? (
            <Link href={onThisDayPath(mine.slug)} prefetch={false} className={textLink}>
              Your Taylor day is {mine.label}
            </Link>
          ) : null}{' '}
          <button type="button" onClick={forget} className={quiet}>
            Forget my birthday
          </button>
        </p>
      </section>
    );
  }

  const birth = birthDate(birthday, today);
  const born = birth ? bornFact(birth, eras) : undefined;
  const atAge = birth ? atYourAgeFact(birth, today, eras) : undefined;
  const text = shareLine(day.label, atAge);

  const share = async () => {
    const url = `${window.location.origin}${onThisDayPath(day.slug)}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `${day.label} in Taylor Swift history`, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      setShared('copied');
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error)?.name !== 'AbortError') setShared('failed');
    }
  };

  return (
    <section aria-labelledby="your-day-heading" className={panel}>
      {heading}
      <p className={lead}>{day.label} is your Taylor day.</p>
      <ul className="mt-3 list-none space-y-2 p-0 text-base leading-relaxed">
        {sharesHerBirthday(birthday) ? <li>You share your birthday with Taylor.</li> : null}
        {born ? (
          <li>
            {bornLine(born)}{' '}
            {born.kind === 'era' ? (
              <Link href={eraPath(born.era.id)} prefetch={false} className={textLink}>
                See that era
              </Link>
            ) : null}
          </li>
        ) : null}
        {atAge ? (
          <li>
            {atYourAgeLine(atAge)}{' '}
            {atAge.kind === 'era' ? (
              <Link href={eraPath(atAge.era.id)} prefetch={false} className={textLink}>
                See what she was doing
              </Link>
            ) : null}
          </li>
        ) : null}
        {birth && years.includes(birth.year) ? (
          <li>
            The vault has something from the very day you were born.{' '}
            <a href={`#y${birth.year}`} className={textLink}>
              Jump to {birth.year}
            </a>
          </li>
        ) : null}
      </ul>

      {!birth && (
        <form onSubmit={claim} className="mt-4 flex flex-wrap items-end gap-3">
          <YearField id={YEAR_FIELD_ID} />
          <button type="submit" className={`${quiet} min-h-12`}>
            Add my birth year
          </button>
        </form>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" onClick={share} className={buttonLink}>
          Share my Taylor day
        </button>
        <button type="button" onClick={forget} className={quiet}>
          Forget my birthday
        </button>
      </div>
      <p aria-live="polite" className={`mt-3 ${soft}`}>
        {shared === 'copied'
          ? 'Link copied.'
          : shared === 'failed'
            ? 'Could not share from this browser. Copy the address instead.'
            : 'Saved in this browser only, never sent to us. The link you share carries the date, not your birth year.'}
      </p>
    </section>
  );
}
