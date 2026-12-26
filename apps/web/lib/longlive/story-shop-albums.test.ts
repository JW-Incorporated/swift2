import { describe, expect, it } from 'vitest';
import type { ContentItem } from '@swift2/experience';
import type { MerchItem } from '@swift2/content-enrichment';

import { MERCH_CATALOGUE } from './merch';
import { createShopLinkBuilder } from './shop';
import { stories } from './story';
import { albumEraOf, storyShopSlots } from './story-shop';
import { FROZEN_NOW, FROZEN_SHELF } from './story-shop.fixture';

const story = (extra: Partial<ContentItem> = {}): ContentItem =>
  ({
    id: 'midnights-arrives',
    eraId: 'midnights',
    date: '2022-10-21',
    dateLabel: 'October 21, 2022',
    title: 'Midnights arrives',
    summary: 'Thirteen songs written in the middle of the night.',
    body: ['It sold more in a week than any album in years.'],
    tags: ['Music'],
    images: [],
    ...extra,
  }) as ContentItem;

describe('albumEraOf', () => {
  it('is the story’s own era when the headline names the album as a record', () => {
    expect(albumEraOf(story())).toBe('midnights');
    expect(albumEraOf(story({ title: 'The Midnights title track, written last' }))).toBe('midnights');
    expect(albumEraOf(story({ title: 'Midnightsish is not the album' }))).toBeUndefined();
  });

  it('does not read the summary or the body for the album', () => {
    const inSummary = story({ title: 'A song arrives', summary: 'The last song written for Midnights.' });
    expect(albumEraOf(inSummary)).toBeUndefined();
    const inBody = story({ title: 'A song arrives', body: ['Midnights sold a million copies.'] });
    expect(albumEraOf(inBody)).toBeUndefined();
  });

  it('is nothing when the album is named as a period, a tour or a point in time', () => {
    for (const title of [
      'The Midnights era opens in sequins',
      'A Midnights-era deep cut returns',
      'The Midnights World Tour that never was',
      'Her first No. 1 since Midnights',
      'A rival passes "Midnights" on the chart',
    ]) {
      expect(albumEraOf(story({ title })), title).toBeUndefined();
    }
  });

  it('is nothing when the headline or the summary names another album', () => {
    expect(albumEraOf(story({ title: 'Midnights and folklore share a producer' }))).toBeUndefined();
    expect(albumEraOf(story({ summary: 'Her biggest week since 1989.' }))).toBeUndefined();
    expect(albumEraOf(story({ summary: 'A song first written in the Red era.' }))).toBeUndefined();
    expect(albumEraOf(story({ title: 'Lover turns three', eraId: 'midnights' }))).toBeUndefined();
    const early = { eraId: 'fearless', date: '2008-11-11', title: 'Fearless arrives' } as const;
    expect(albumEraOf(story(early))).toBe('fearless');
    expect(albumEraOf(story({ ...early, summary: 'One song was later held for Midnights.' }))).toBeUndefined();
  });

  it('is nothing for a film, a soundtrack, another act’s project or one edition of the album', () => {
    for (const summary of [
      'Written for the soundtrack of a thriller.',
      'Her first feature film as a director.',
      'A guest vocal for Big Red Machine.',
      'Seven more songs on the 3am Edition.',
    ]) {
      expect(albumEraOf(story({ summary })), summary).toBeUndefined();
    }
    // The expanded edition is read for in the body too: its songs are not on the standard pressing.
    expect(albumEraOf(story({ body: ['A new song from The Encore went to No. 1.'] }))).toBeUndefined();
  });

  it('follows a headline that names one re-recording, whichever era the story is filed in', () => {
    const announced = story({ title: 'Speak Now (Taylor’s Version) announced onstage in Nashville' });
    expect(albumEraOf(announced)).toBe('speak-now');
    const two = story({ title: 'Speak Now (Taylor’s Version) outsells Midnights' });
    expect(albumEraOf(two)).toBeUndefined();
  });

  it('is nothing for a re-recorded song whose headline does not name its album', () => {
    const song = story({ title: 'This Love (Taylor’s Version) arrives early' });
    expect(albumEraOf(song)).toBeUndefined();
    const aside = story({ summary: 'Fearless (Taylor’s Version) climbed the chart again.' });
    expect(albumEraOf(aside)).toBeUndefined();
  });

  it('is nothing for a story dated after its era closed', () => {
    expect(albumEraOf(story({ date: '2024-04-19' }))).toBeUndefined();
    expect(albumEraOf(story({ date: '2022-10-01' }))).toBe('midnights');
  });

  it('never offers the debut or reputation, even with a record on the shelf', () => {
    const debut = story({ eraId: 'debut', date: '2006-10-24', title: 'Taylor Swift arrives' });
    expect(albumEraOf(debut)).toBeUndefined();
    const reputation = story({ eraId: 'reputation', date: '2017-11-10', title: 'reputation arrives' });
    expect(FROZEN_SHELF.map((item) => item.item)).toContain('reputation Vinyl');
    expect(storyShopSlots(reputation, { official: FROZEN_SHELF, now: FROZEN_NOW })).toEqual([]);
  });
});

describe('albumEraOf over the real vault', () => {
  const links = createShopLinkBuilder({});
  const all = stories();
  const byId = (prefix: string) => {
    const found = all.find((item) => item.id.startsWith(prefix));
    if (!found) throw new Error(`the vault has no story with an id starting ${prefix} to test with`);
    return found;
  };
  // The frozen shelf holds every album in stock, so a missing record is the rule's doing, not the store's.
  const recordRows = (item: ContentItem, official = FROZEN_SHELF) =>
    storyShopSlots(item, { official, links, now: FROZEN_NOW }).find((slot) => slot.kind === 'record')?.rows;

  // Each of these once got a record, and the wrong one.
  it.each([
    ['vault-evermore-meet-me-at-midnight-', 'announces the next album, filed in the evermore era'],
    ['vault-red-a-yahoo-livestream-announces-1989-', 'announces 1989, filed in the Red era'],
    ['vault-evermore-a-third-album-of-the-year', 'folklore’s award, filed in the evermore era'],
    ['vault-evermore-renegade-', 'another act’s song'],
    ['vault-lover-cats-arrives-', 'a film'],
    ['vault-tloas-showgirl-reaches-15-weeks-at-no-1-as-patient-zero-', 'a song from the expanded edition'],
  ])('gives no record to %s (%s)', (prefix) => {
    const item = byId(prefix);
    expect(albumEraOf(item)).toBeUndefined();
    expect(recordRows(item)).toBeUndefined();
  });

  it('gives no record to a single filed after its era closed', () => {
    const misfiled = byId('vault-1989-new-years-day-closes-reputation');
    expect(misfiled.eraId).toBe('1989');
    expect(recordRows(misfiled)).toBeUndefined();
  });

  it('offers a re-recording on its own announcement', () => {
    const rerecording = byId('vault-midnights-speak-now-taylors-version-announced-');
    expect(rerecording.eraId).not.toBe('speak-now');
    expect(albumEraOf(rerecording)).toBe('speak-now');
    expect(recordRows(rerecording)!.map((row) => row.name)).toEqual([
      'Speak Now (Taylor’s Version) 3LP Orchid Marbled Vinyl',
    ]);
  });

  const opening: Record<string, RegExp> = {
    fearless: /^Fearless \(Taylor.s Version\)/i,
    'speak-now': /^Speak Now \(Taylor.s Version\)/i,
    red: /^Red \(Taylor.s Version\)/i,
    '1989': /^1989 \(Taylor.s Version\)/i,
    lover: /^Lover\b/,
    folklore: /^folklore\b/,
    evermore: /^evermore\b/i,
    midnights: /^Midnights\b/,
    ttpd: /^The Tortured Poets Department\b/,
    tloas: /^The Life of a Showgirl\b/,
  };
  const headline: Record<string, RegExp> = {
    fearless: /Fearless/,
    'speak-now': /Speak Now/,
    red: /Red/,
    '1989': /1989/,
    lover: /Lover/,
    folklore: /folklore/i,
    evermore: /evermore/i,
    midnights: /Midnights/,
    ttpd: /Tortured Poets|TTPD/,
    tloas: /Showgirl/,
  };
  /** Every record offered on a real story is the album its headline names. Returns how many stories got one. */
  const checkEveryOffer = (official: readonly MerchItem[]) => {
    let offered = 0;
    for (const item of all) {
      const rows = recordRows(item, [...official]);
      if (!rows) continue;
      offered += 1;
      const album = albumEraOf(item)!;
      expect(item.title, item.id).toMatch(headline[album]);
      expect(`${item.title} ${item.summary}`, item.id).not.toMatch(/soundtrack|\bfilm\b|\bedition\b/i);
      expect(item.body.join(' '), item.id).not.toMatch(/\bencore\b/i);
      for (const row of rows) expect(row.name, item.id).toMatch(opening[album]);
    }
    return offered;
  };

  it('only ever offers a record whose name opens with the album the headline names', () => {
    expect(checkEveryOffer(FROZEN_SHELF)).toBeGreaterThan(0);
  });

  it('holds for whatever the live catalogue has in stock today, which may be nothing', () => {
    checkEveryOffer(MERCH_CATALOGUE.officialStore);
  });

  it('names the album on a pressing the store sells under its edition’s name alone', () => {
    const live = byId('vault-folklore-folklores-first-live-moment-');
    expect(recordRows(live)!.map((row) => row.name)).toEqual(['folklore — the “in the trees” Edition Deluxe Vinyl']);
  });
});
