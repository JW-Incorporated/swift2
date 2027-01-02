import { confidenceQualifier } from '@swift2/experience';
import { describe, expect, it } from 'vitest';

import { QUOTED, dayPageModel } from './on-this-day';
import { stories, storyKey } from './story';
import {
  MAX_FRESH,
  MIN_ISSUE_MOMENTS,
  PER_DAY,
  parseWeek,
  weekStart,
  weeklyDigest,
  yearsAgoLabel,
} from './weekly-digest';
import { EMAIL_TAG, FAN_MADE_LINE, digestEmail, emailLink, md } from './weekly-digest-email';

// The weekly email (docs/specs/2026-12-24-audience.md §4). Every test names its own date: nothing
// here reads the clock.

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const DAY_MS = 86_400_000;
/** Every Monday of 2027: a full year of issues. */
const YEAR = Array.from({ length: 52 }, (_, i) => new Date(Date.UTC(2027, 0, 4) + i * 7 * DAY_MS));
const byKey = new Map(stories().map((item) => [storyKey(item), item]));

describe('weekStart / parseWeek', () => {
  it('is the Monday of the week, at UTC midnight, for every day of that week', () => {
    for (const day of ['2026-12-28', '2026-12-30', '2027-01-03']) {
      expect(weekStart(at(day)).toISOString()).toBe('2026-12-28T00:00:00.000Z');
    }
    expect(weekStart(at('2027-01-04')).toISOString()).toBe('2027-01-04T00:00:00.000Z');
  });

  it('takes only a real Monday', () => {
    expect(parseWeek('2026-12-28')?.toISOString()).toBe('2026-12-28T00:00:00.000Z');
    for (const bad of ['2026-12-29', '2026-02-30', '2026-12-28T00:00:00Z', '28-12-2026', '', undefined, 7]) {
      expect(parseWeek(bad)).toBeUndefined();
    }
  });
});

describe('weeklyDigest', () => {
  it('reads the same for every instant of one week, and names the week by its Monday', () => {
    const monday = weeklyDigest(at('2026-12-28'));
    expect(monday.week).toBe('2026-12-28');
    expect(monday.range).toBe('December 28 to January 3');
    expect(weeklyDigest(new Date('2027-01-03T23:59:59Z'))).toEqual(monday);
    expect(weeklyDigest(at('2027-03-08')).range).toBe('March 8 to 14');
  });

  it('lists only what the vault files under that date, with the right year arithmetic', () => {
    for (const monday of YEAR.slice(0, 8)) {
      const digest = weeklyDigest(monday);
      for (const day of digest.days) {
        const onPage = new Map(
          dayPageModel(day.day).years.flatMap((row) => row.moments).map((moment) => [moment.key, moment]),
        );
        expect(day.moments.length).toBeLessThanOrEqual(PER_DAY);
        for (const moment of day.moments) {
          const stored = onPage.get(moment.key);
          expect(stored, `${moment.key} is on ${day.day.slug}`).toBeDefined();
          expect(moment.title).toBe(stored!.title);
          expect(moment.yearsAgo).toBe(Number(day.date.slice(0, 4)) - moment.year);
        }
        expect(day.more).toBe(onPage.size - day.moments.length);
        expect(day.date.slice(5)).toBe(
          `${String(day.day.month).padStart(2, '0')}-${String(day.day.day).padStart(2, '0')}`,
        );
      }
    }
  });

  it('never prints a sub-confirmed moment or a headline that quotes anything, in a whole year', () => {
    let printed = 0;
    for (const monday of YEAR) {
      const digest = weeklyDigest(monday);
      const titles = [
        ...digest.days.flatMap((day) => day.moments),
        ...digest.fresh,
        ...(digest.lead ? [digest.lead] : []),
      ];
      for (const { key, title } of titles) {
        printed += 1;
        expect(QUOTED.test(title), title).toBe(false);
        expect(confidenceQualifier(byKey.get(key)!.confidence), key).toBeUndefined();
      }
      for (const moment of digest.days.flatMap((day) => day.moments)) {
        if (moment.summary) expect(QUOTED.test(moment.summary), moment.summary).toBe(false);
      }
    }
    expect(printed).toBeGreaterThan(200);
  });

  it('the vault does hold moments an email must leave out, so the rule above is doing work', () => {
    const all = stories();
    expect(all.some((item) => confidenceQualifier(item.confidence))).toBe(true);
    expect(all.some((item) => QUOTED.test(item.title))).toBe(true);
  });

  it('opens on the moment that mattered most, and it is one of the week’s own', () => {
    for (const monday of YEAR.slice(0, 12)) {
      const digest = weeklyDigest(monday);
      const all = digest.days.flatMap((day) => day.moments);
      if (all.length === 0) {
        expect(digest.lead).toBeUndefined();
        continue;
      }
      const rank = { defining: 2, notable: 1 } as const;
      const top = Math.max(...all.map((m) => (m.significance ? rank[m.significance] : 0)));
      expect(all.map((m) => m.key)).toContain(digest.lead!.key);
      expect(digest.lead!.significance ? rank[digest.lead!.significance] : 0).toBe(top);
    }
  });

  it('"New in the vault" is what went live in the seven days before the issue, newest first', () => {
    const digest = weeklyDigest(at('2026-12-28'));
    expect(digest.fresh.length).toBeLessThanOrEqual(MAX_FRESH);
    const days = digest.fresh.map((story) => byKey.get(story.key)!.publishedOn!);
    for (const day of days) {
      expect(day >= '2026-12-21' && day < '2026-12-28', day).toBe(true);
    }
    expect(days).toEqual([...days].sort().reverse());
    // A week nothing was published into has no such section.
    expect(weeklyDigest(at('2031-06-02')).fresh).toEqual([]);
  });

  it('a thin week is marked not sendable, and the vault carries nearly every week of a year', () => {
    const year = YEAR.map((monday) => weeklyDigest(monday));
    for (const digest of year) expect(digest.sendable).toBe(digest.momentCount >= MIN_ISSUE_MOMENTS);
    expect(year.filter((digest) => digest.sendable).length).toBeGreaterThanOrEqual(48);
  });

  it('the subject is the hooked one only when it fits whole', () => {
    for (const digest of YEAR.map((monday) => weeklyDigest(monday))) {
      expect(digest.subject.length).toBeLessThanOrEqual(78);
      expect(digest.subject.endsWith('…')).toBe(false);
      if (!digest.subject.startsWith('This week in Taylor Swift history: ')) {
        expect(digest.subject).toBe(`${yearsAgoLabel(digest.lead!.yearsAgo)} this week: ${digest.lead!.title}`);
      }
    }
    expect(yearsAgoLabel(1)).toBe('1 year ago');
    expect(yearsAgoLabel(10)).toBe('10 years ago');
    expect(yearsAgoLabel(0)).toBe('This year');
  });
});

describe('digestEmail', () => {
  const email = digestEmail(weeklyDigest(at('2026-12-28')));

  it('carries the week, the subject and a Markdown body that says it is fan-made', () => {
    expect(email.week).toBe('2026-12-28');
    expect(email.subject).not.toBe('');
    expect(email.body).toContain('# This week in Taylor Swift history');
    expect(email.body).toContain('**December 28 to January 3** · The Long Live Weekly · fan-made');
    expect(email.body).toContain(FAN_MADE_LINE);
  });

  it('every link is on our own site and tagged as coming from the email', () => {
    const links = [...email.body.matchAll(/\]\((\S+?)\)/g)].map((match) => match[1]);
    expect(links.length).toBeGreaterThan(4);
    for (const link of links) {
      expect(link.startsWith('https://www.longlivets.com/'), link).toBe(true);
      expect(link.endsWith(EMAIL_TAG), link).toBe(true);
    }
    expect(emailLink('/daily')).toBe(`https://www.longlivets.com/daily?${EMAIL_TAG}`);
    expect(emailLink('/?era=red')).toBe(`https://www.longlivets.com/?era=red&${EMAIL_TAG}`);
  });

  it('a headline cannot become markup, and no template code is left for the email service to run', () => {
    expect(md('A [bracket] *star* _line_ <tag> `tick`')).toBe(
      'A \\[bracket\\] \\*star\\* \\_line\\_ \\<tag\\> \\`tick\\`',
    );
    for (const monday of YEAR.slice(0, 12)) {
      const { body } = digestEmail(weeklyDigest(monday));
      expect(body).not.toMatch(/\{\{|\{%/);
      expect(body).not.toMatch(/<script|<img|<iframe/i);
    }
  });
});
