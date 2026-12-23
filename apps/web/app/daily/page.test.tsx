import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import sitemap from '@/app/sitemap';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { DailyGameInvite } from '@/components/daily/DailyGameInvite';
import { DailyGamePage } from '@/components/daily/DailyGamePage';
import { dailyPuzzle, dailySealedWindow } from '@/lib/longlive/daily-game-pool';
import { TestHostProvider } from '@/lib/test-host';

import Page, { metadata } from './page';
import Image, { alt, size } from './opengraph-image';

// The page around the board. The clock is injected wherever a day matters; the one render of
// `Page()` itself only checks words that are the same on every day.

const days = dailySealedWindow(new Date('2027-03-10T12:00:00Z'));
const html = (node: React.ReactNode) =>
  renderToStaticMarkup(<TestHostProvider>{node}</TestHostProvider>);

describe('the daily game page', () => {
  it('has its own title, description and address, aimed at the search for a Taylor Swift daily game', () => {
    expect(metadata.title).toBe(
      'Long Story Short: the daily Taylor Swift timeline game — Long Live',
    );
    expect(String(metadata.description)).toMatch(
      /^Five moments from Taylor Swift’s life and career, out of order\./,
    );
    expect(String(metadata.description).length).toBeLessThanOrEqual(160);
    expect(metadata.alternates?.canonical).toBe('/daily');
    expect(metadata.openGraph).toMatchObject({ url: '/daily', siteName: 'Long Live' });
  });

  it('is in the sitemap once, as a page that changes daily', () => {
    const entries = sitemap().filter((entry) => entry.url === `${CANONICAL_ORIGIN}/daily`);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ changeFrequency: 'daily' });
  });

  it('says what it is in server HTML: the rules, fan-made, no account, and no lyric game', () => {
    const page = html(<DailyGamePage days={days} />);
    expect(page).toContain('<h1');
    expect(page).toContain('Long Story Short');
    expect(page).toContain('fan-made');
    expect(page).toContain('How it works');
    expect(page).toContain('You have 4 tries');
    expect(page).toContain('stay on this device');
    expect(page).toContain('Not affiliated with');
    expect(page.toLowerCase()).not.toContain('lyric');
  });

  it('prints no moment of any day it holds in the server HTML', () => {
    // The markup only. What Next adds to the served page are the client component's props:
    // lib/longlive/daily-game-sent.test.ts checks those, and e2e/daily-game.spec.ts checks the
    // HTML a real server sends, script data included.
    const page = html(<DailyGamePage days={days} />);
    for (const { day } of days) {
      for (const card of dailyPuzzle(day)!.cards) {
        expect(page).not.toContain(card.href);
        expect(page).not.toContain(card.dateLabel);
      }
    }
  });

  it('renders by the server’s clock without reading anything but the vault', () => {
    const page = html(Page());
    expect(page).toContain('Long Story Short');
    expect(page).toContain('href="/blank-spaces"');
  });

  it('has a share picture of its own that names the game and shows no moment', async () => {
    expect(size).toEqual({ width: 1200, height: 630 });
    expect(alt).toContain('Long Story Short');
    expect(alt).toContain('fan-made');
    const response = Image();
    expect(response.headers.get('content-type')).toBe('image/png');
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(2000);
  });
});

describe('the way in from other pages', () => {
  it('is one link to /daily that says it is a fan-made daily game', () => {
    const card = html(<DailyGameInvite />);
    expect(card.match(/href="\/daily"/g)).toHaveLength(1);
    expect(card).toContain('Long Story Short');
    expect(card).toContain('fan-made');
  });
});
