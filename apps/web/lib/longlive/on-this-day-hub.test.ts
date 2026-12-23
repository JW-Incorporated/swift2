import { describe, expect, it } from 'vitest';

import { ALL_DAYS, dayCount, dayPageModel, findDay, hubModel, momentDay } from './on-this-day';
import { DATED_RELEASES, TOUR_NIGHTS } from './on-this-day-ledger.generated';
import { hubMeta } from './on-this-day-meta';
import { stories } from './story';

const day = (slug: string) => findDay(slug)!;
const MODELS = ALL_DAYS.map(dayPageModel);

describe('the hub', () => {
  const hub = hubModel(day('december-13'));

  it('opens on the date it is given and links all 366', () => {
    expect(hub.today.day.slug).toBe('december-13');
    expect(hub.months).toHaveLength(12);
    expect(hub.months.flatMap((month) => month.days)).toHaveLength(366);
    expect(hub.months[1].days).toHaveLength(29);
    expect(hub.months[11].days[12]).toEqual(dayCount(day('december-13')));
  });

  it('counts the whole vault once', () => {
    expect(hub.totals.nights).toBe(TOUR_NIGHTS.length);
    expect(hub.totals.releases).toBe(DATED_RELEASES.length);
    expect(hub.totals.moments).toBe(stories().filter((item) => momentDay(item)).length);
    expect(hub.totals.daysWithEntries).toBe(MODELS.filter((m) => m.entryCount > 0).length);
    const meta = hubMeta(hub);
    expect(meta.path).toBe('/on-this-day');
    expect(meta.description).toContain(`${hub.totals.moments} sourced moments`);
  });
});
