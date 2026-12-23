'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  BIRTHDAY_STORAGE_KEY,
  parseBirthday,
  serializeBirthday,
  type Birthday,
  type Ymd,
} from '@/lib/longlive/your-day';

// The saved birthday (docs/specs/2026-12-23-on-this-day.md §5): kept in this
// browser's localStorage and nowhere else. Read through useSyncExternalStore so
// the server render and the first client render agree (no birthday), and every
// island on the page follows a save or a forget at once.

const CHANGED = 'longlive:birthday';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(BIRTHDAY_STORAGE_KEY);
  } catch {
    return null;
  }
}

const never = () => () => {};

/** The visitor's own calendar date, as a stable string for the store snapshot. */
function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

export interface BirthdayStore {
  /** False on the server and during hydration: render nothing that needs the browser. */
  ready: boolean;
  birthday?: Birthday;
  /** The visitor's date today. Undefined until `ready`. */
  today?: Ymd;
  save: (birthday: Birthday) => void;
  forget: () => void;
}

export function useBirthday(): BirthdayStore {
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  const todayKey = useSyncExternalStore(never, localToday, () => '');

  const birthday = useMemo(() => parseBirthday(raw), [raw]);
  const today = useMemo(() => {
    if (!todayKey) return undefined;
    const [year, month, day] = todayKey.split('-').map(Number);
    return { year, month, day };
  }, [todayKey]);

  const save = useCallback((next: Birthday) => {
    try {
      window.localStorage.setItem(BIRTHDAY_STORAGE_KEY, serializeBirthday(next));
    } catch {
      // Storage is blocked (private mode, a full quota): the page still works, unsaved.
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  const forget = useCallback(() => {
    try {
      window.localStorage.removeItem(BIRTHDAY_STORAGE_KEY);
    } catch {
      // Nothing was stored if storage is blocked.
    }
    window.dispatchEvent(new Event(CHANGED));
  }, []);

  return { ready, birthday, today, save, forget };
}

/** A typed birth year, or undefined for an empty or impossible one. */
export function readYear(value: FormDataEntryValue | null, thisYear: number): number | undefined {
  const year = Number(typeof value === 'string' ? value.trim() : '');
  return Number.isInteger(year) && year >= 1900 && year <= thisYear ? year : undefined;
}
