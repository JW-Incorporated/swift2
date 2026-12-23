import { describe, expect, it } from 'vitest';
import { skyData } from '@/lib/longlive/sky';
import { SKY_DATA_PATH } from '@/lib/longlive/sky-data';
import { SKY_CARD } from '@/lib/longlive/sky-page';
import { SKY_CARD_KICKER, skyCardSubtitle } from '@/lib/longlive/sky-card';
import { GET, SKY_DATA_CACHE_CONTROL, dynamic } from './data/route';
import * as card from './opengraph-image';

// `/sky/data` and the link preview (docs/specs/2026-12-23-the-sky.md).

describe('/sky/data', () => {
  it('sends the whole sky, the same for everyone, for the CDN to hold', async () => {
    const response = GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe(SKY_DATA_CACHE_CONTROL);
    expect(SKY_DATA_CACHE_CONTROL).toContain('public');
    expect(dynamic).toBe('force-static');
    expect(await response.json()).toEqual(JSON.parse(JSON.stringify(skyData())));
    expect(SKY_DATA_PATH).toBe('/sky/data');
  });

  it('stays light enough for a phone: under 400 KB before compression', () => {
    expect(JSON.stringify(skyData()).length).toBeLessThan(400_000);
  });
});

describe('the link preview', () => {
  it('is the size and the words the page’s metadata promises, and says fan-made', () => {
    expect(card.size).toEqual({ width: SKY_CARD.width, height: SKY_CARD.height });
    expect(card.alt).toBe(SKY_CARD.alt);
    expect(card.contentType).toBe('image/png');
    expect(SKY_CARD_KICKER).toContain('Fan-made');
    expect(skyCardSubtitle()).toMatch(/\d+ stories, \d+ eras/);
  });

  it('renders a PNG', async () => {
    const response = card.default();
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect(response.headers.get('content-type')).toBe('image/png');
    expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
    expect(bytes.length).toBeGreaterThan(20_000);
    // A link preview over about 300 KB is slow to unfurl. The card grows with the vault: when
    // this trips, lower HAZE or HALO in `lib/longlive/sky-card.tsx`.
    expect(bytes.length).toBeLessThan(300_000);
  }, 30_000);
});
