'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  MONTH_NAMES,
  ON_THIS_DAY_PATH,
  dayRef,
  onThisDayPath,
  type DayRef,
} from '@/lib/longlive/on-this-day-paths';
import { buttonLink, focusRing, textLink } from './classes';
import { readYear, useBirthday } from './use-birthday';

// The hub's two client islands (docs/specs/2026-12-23-on-this-day.md §4).
//
// BirthdayPicker is a real GET form: with JavaScript off it submits month and
// day to `/on-this-day`, which redirects to the date page. With JavaScript on it
// also remembers the birthday in this browser. The birth-year field has no
// `name`, so the year is never part of any request.

const field = `h-12 rounded-full border border-[color:var(--era-line)] bg-[color:var(--era-bg)] px-4 text-base text-[color:var(--era-ink)] ${focusRing}`;
const label = 'flex flex-col gap-1 text-xs text-[color:var(--era-ink-soft)]';
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function BirthdayPicker() {
  const router = useRouter();
  const { ready, birthday, today, save } = useBirthday();
  const [error, setError] = useState<string | null>(null);
  const saved = birthday ? dayRef(birthday.month, birthday.day) : undefined;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const month = Number(data.get('month'));
    const picked = dayRef(month, Number(data.get('day')));
    if (!picked) {
      setError(`${MONTH_NAMES[month - 1] ?? 'That month'} does not have that many days.`);
      return;
    }
    setError(null);
    const yearInput = form.elements.namedItem('birth-year');
    const typed = yearInput instanceof HTMLInputElement ? yearInput.value : null;
    const year = readYear(typed, today?.year ?? new Date().getFullYear());
    save({ month: picked.month, day: picked.day, ...(year ? { year } : {}) });
    router.push(onThisDayPath(picked.slug));
  };

  return (
    <div>
      {/* Remounted when the saved birthday arrives, so the fields open on it. */}
      <form
        key={saved?.slug ?? 'none'}
        method="get"
        action={ON_THIS_DAY_PATH}
        onSubmit={submit}
        className="flex flex-wrap items-end gap-3"
      >
        <label className={label}>
          Month
          <select name="month" defaultValue={saved?.month ?? 12} className={field}>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Day
          <select name="day" defaultValue={saved?.day ?? 13} className={field}>
            {DAYS.map((day) => (
              <option key={day} value={day}>
                {day}
              </option>
            ))}
          </select>
        </label>
        {ready ? (
          <label className={label}>
            Birth year (optional)
            <input
              id="birth-year"
              type="text"
              inputMode="numeric"
              maxLength={4}
              placeholder="1994"
              defaultValue={birthday?.year ?? ''}
              className={`${field} w-28`}
            />
          </label>
        ) : null}
        <button type="submit" className={buttonLink}>
          Show my Taylor day
        </button>
      </form>
      <p aria-live="polite" className="mt-3 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
        {error ??
          (saved ? (
            <>
              Your saved day:{' '}
              <Link href={onThisDayPath(saved.slug)} prefetch={false} className={textLink}>
                {saved.label}
              </Link>
              . Saved in this browser only, never sent to us.
            </>
          ) : (
            'Your birthday is saved in this browser only, never sent to us. The year is optional: it adds the era you were born in, and where Taylor was at your age.'
          ))}
      </p>
    </div>
  );
}

/**
 * The server prints the UTC date as "today". When the visitor's own date is a different one
 * (evening in the Americas, morning in Asia), this adds a line with theirs.
 */
export function LocalToday({ serverDay }: { serverDay: DayRef }) {
  const { ready, today } = useBirthday();
  if (!ready || !today) return null;
  const local = dayRef(today.month, today.day);
  if (!local || local.slug === serverDay.slug) return null;
  return (
    <p className="mt-3 text-sm text-[color:var(--era-ink-soft)]">
      It is {local.label} where you are.{' '}
      <Link href={onThisDayPath(local.slug)} prefetch={false} className={textLink}>
        See {local.label} in Taylor Swift history
      </Link>
    </p>
  );
}
