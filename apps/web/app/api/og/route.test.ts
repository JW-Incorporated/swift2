import { describe, expect, it, vi } from 'vitest';
import { getEra, setTracksRawProvider, trackKey } from '@swift2/experience';

const item = {
  id: 'interrupted-speech',
  slug: 'interrupted-speech-slug',
  eraId: 'fearless',
  title: 'The interrupted speech',
  dateLabel: 'September 2009',
  summary: 'A defining public turning point.',
};
const track = { title: 'Fearless', note: 'A rushing first-love anthem.', trackNumber: 1 };

vi.mock('../../../lib/longlive/vault-wiring', () => ({}));
vi.mock('@/lib/longlive/content', () => ({
  getContentItemByIdOrSlug: (id: string) => (id === item.id || id === item.slug ? item : undefined),
  // The On This Day card reads the vault by date: two day-dated stories on one date.
  CONTENT: [
    { id: 'a', slug: 'dress-rehearsal', eraId: 'fearless', date: '2009-06-14', dateLabel: 'June 14, 2009', title: 'A', summary: '', body: [] },
    { id: 'b', slug: 'second-night', eraId: 'red', date: '2013-06-14', dateLabel: 'June 14, 2013', title: 'B', summary: '', body: [] },
  ],
}));

import { DEFAULT_OG_COPY } from '@/lib/longlive/og-card';
import { GET, ogCopyForRequest } from './route';

const request = (query: string) => new URL(`https://www.longlivets.com/api/og?${query}`);

setTracksRawProvider({ fearless: [track] });

describe('GET /api/og', () => {
  function get(qs: string): Response {
    return GET(new Request(`http://localhost/api/og${qs}`) as never);
  }

  it('renders a PNG for a recognized lens id', async () => {
    const res = await get('?lens=hidden-clues');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
  });

  it('uses the same copy for a stable content slug as for its legacy id', () => {
    expect(ogCopyForRequest(request(`item=${item.slug}`))).toMatchObject({ title: item.title });
  });

  it('renders a PNG for each of the six thread lenses', async () => {
    for (const id of ['the-proposal', 'love-story', 'fashion', 'taylors-version', 'easter-eggs', 'hidden-clues']) {
      expect(get(`?lens=${id}`).status).toBe(200);
    }
  });

  it('renders a PNG for the mood and clownbot feature modes', async () => {
    for (const mode of ['mood', 'clownbot']) {
      expect(get(`?mode=${mode}`).status).toBe(200);
    }
  });

  it('falls back to the generic card for inherited-property mode names, never 500s', async () => {
    for (const mode of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(get(`?mode=${mode}`).status).toBe(200);
    }
  });
});

describe('ogCopyForRequest', () => {
  it('uses moment-specific metadata', () => {
    expect(ogCopyForRequest(request('item=interrupted-speech'))).toMatchObject({
      title: 'The interrupted speech',
      subtitle: 'A defining public turning point.',
    });
  });

  it('uses era-specific metadata', () => {
    const era = getEra('fearless');
    expect(ogCopyForRequest(request('era=fearless'))).toMatchObject({ title: era.name, subtitle: era.tagline });
  });

  it('uses song-specific metadata', () => {
    expect(ogCopyForRequest(request(`song=${encodeURIComponent(trackKey('fearless', track))}`))).toMatchObject({
      title: 'Fearless',
      subtitle: 'A rushing first-love anthem.',
    });
  });

  it('uses guide and theories metadata', () => {
    const era = getEra('fearless');
    expect(ogCopyForRequest(request('guide=fearless'))).toMatchObject({ title: era.album });
    expect(ogCopyForRequest(request('theories=fearless'))).toMatchObject({ title: `${era.shortName} decoded` });
  });

  it('prints an On This Day date large, with what the vault holds for it', () => {
    const copy = ogCopyForRequest(request('day=june-14'));
    expect(copy.kicker).toBe('On this day in Taylor Swift history');
    expect(copy.title).toBe('June 14');
    expect(copy.subtitle).toMatch(/^2 sourced moments.* · fan-made$/);
  });

  it('gives any other day value the On This Day hub card, never an error', () => {
    for (const value of ['today', 'june-31', '', '__proto__']) {
      expect(ogCopyForRequest(request(`day=${value}`)).title).toBe('On This Day');
    }
  });

  it('falls back to the generic card for an invalid target', () => {
    expect(ogCopyForRequest(request('era=not-an-era'))).toEqual(DEFAULT_OG_COPY);
  });
});

describe('GET /api/og rate limit', () => {
  it('returns 429 once a single IP exceeds the per-minute limit', () => {
    const hit = () =>
      GET(new Request('http://localhost/api/og?lens=hidden-clues', { headers: { 'x-real-ip': '203.0.113.7' } }) as never);
    for (let i = 0; i < 120; i++) expect(hit().status).toBe(200);
    const limited = hit();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('60');
  });
});
