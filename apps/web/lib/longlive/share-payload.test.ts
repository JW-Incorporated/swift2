import { describe, expect, it } from 'vitest';
import { getEra, resolveTrackKey, setTracksRawProvider, trackKey } from '@swift2/experience';

const item = {
  id: 'interrupted-speech',
  eraId: 'fearless',
  title: 'The interrupted speech',
  dateLabel: 'September 2009',
  summary: 'A defining public turning point.',
};
const track = { title: 'Fearless', note: 'A rushing first-love anthem.', trackNumber: 1 };

import { sharePayloadForTarget } from './share-payload';

const baseUrl = 'https://www.longlivets.com/';
const data = {
  getContentItem: (id: string) => (id === item.id ? (item as never) : undefined),
  resolveTrackKey,
};

setTracksRawProvider({ fearless: [track] });

describe('sharePayloadForTarget', () => {
  it('keeps a moment share target specific and canonical', () => {
    expect(sharePayloadForTarget({ kind: 'item', itemId: item.id }, baseUrl, data)).toEqual({
      title: 'The interrupted speech — Fearless · Long Live',
      text: 'The interrupted speech (Fearless, September 2009) — A defining public turning point.',
      url: 'https://www.longlivets.com?item=interrupted-speech',
    });
  });

  it('shares a moment that has a slug by its story page, with the same words', () => {
    const slugged = { ...item, id: 'vault-fearless-the-interrupted-speech', slug: 'the-interrupted-speech' };
    const withSlug = { ...data, getContentItem: (id: string) => (id === slugged.id ? (slugged as never) : undefined) };
    expect(sharePayloadForTarget({ kind: 'item', itemId: slugged.id }, baseUrl, withSlug)).toEqual({
      title: 'The interrupted speech — Fearless · Long Live',
      text: 'The interrupted speech (Fearless, September 2009) — A defining public turning point.',
      url: 'https://www.longlivets.com/story/the-interrupted-speech',
    });
    // From a page that is not the front door, the link is still the story's own address.
    expect(sharePayloadForTarget({ kind: 'item', itemId: slugged.id }, 'https://www.longlivets.com/privacy', withSlug).url).toBe(
      'https://www.longlivets.com/story/the-interrupted-speech',
    );
  });

  it('keeps an era share target specific and canonical', () => {
    const era = getEra('fearless');

    expect(sharePayloadForTarget({ kind: 'era', eraId: era.id }, baseUrl, data)).toEqual({
      title: `${era.name} — Long Live`,
      text: `${era.name} (${era.yearLabel}) — ${era.tagline} Explore it on Long Live.`,
      url: 'https://www.longlivets.com?era=fearless',
    });
  });

  it('keeps a track share target specific and canonical', () => {
    const key = trackKey('fearless', track);

    expect(sharePayloadForTarget({ kind: 'track', eraId: 'fearless', trackKey: key }, baseUrl, data)).toEqual({
      title: 'Fearless — Fearless · Long Live',
      text: 'Fearless (Fearless) — A rushing first-love anthem.',
      url: `https://www.longlivets.com?song=${encodeURIComponent(key)}`,
    });
  });
});
