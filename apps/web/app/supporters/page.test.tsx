import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import sitemap from '@/app/sitemap';
import { DailyGamePage } from '@/components/daily/DailyGamePage';
import { PROMISES, SupporterInvite, SupporterPage } from '@/components/supporter/SupporterPage';
import { findablePaths } from '@/lib/longlive/findable';
import { SUPPORTER_PATH } from '@/lib/longlive/supporter';
import { TestHostProvider } from '@/lib/test-host';

import Page, { generateMetadata } from './page';

// The supporter page: off unless the owner switches it on, and when it is on it says what it
// must (docs/specs/2026-12-24-supporter.md).

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

const html = (node: React.ReactNode) =>
  renderToStaticMarkup(<TestHostProvider>{node}</TestHostProvider>);
const KOFI = 'https://ko-fi.com/longlivets';
const switchOn = (url = KOFI) => {
  vi.stubEnv('SUPPORTER_ENABLED', 'true');
  vi.stubEnv('SUPPORTER_URL', url);
};

afterEach(() => vi.unstubAllEnvs());

describe('switched off (the default)', () => {
  it('the page is a 404', () => {
    expect(() => Page()).toThrow('NEXT_NOT_FOUND');
  });

  it('is a 404 with the switch on and a link that is not a payment page', () => {
    switchOn('https://example.org/pay');
    expect(() => Page()).toThrow('NEXT_NOT_FOUND');
  });

  it('is a 404 with a good link and the switch not on', () => {
    vi.stubEnv('SUPPORTER_URL', KOFI);
    expect(() => Page()).toThrow('NEXT_NOT_FOUND');
  });

  // A static `metadata` export was sent with the 404: the page's title, description, canonical
  // and og:url were in the HTML and flight data of a page meant to be absent (review round 1).
  it('sends no title, description or address of its own with the 404', () => {
    expect(generateMetadata()).toEqual({});
    switchOn('https://example.org/pay');
    expect(generateMetadata()).toEqual({});
    vi.unstubAllEnvs();
    vi.stubEnv('SUPPORTER_URL', KOFI);
    const off = JSON.stringify(generateMetadata());
    for (const leak of ['Keep Long Live free', 'tip', SUPPORTER_PATH, 'canonical', 'description']) {
      expect(off).not.toContain(leak);
    }
  });

  it('no page links to it: the daily game prints no invite', () => {
    expect(html(<SupporterInvite />)).toBe('');
    expect(html(<DailyGamePage days={[]} />)).not.toContain(SUPPORTER_PATH);
  });
});

describe('never found by search, on or off', () => {
  it('is not indexed and is in neither the sitemap nor the list of findable pages', () => {
    switchOn();
    const metadata = generateMetadata();
    expect(metadata.title).toBe('Keep Long Live free — Long Live');
    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(metadata.alternates?.canonical).toBe(SUPPORTER_PATH);
    expect(metadata.openGraph).toMatchObject({ url: SUPPORTER_PATH });
    expect(findablePaths()).not.toContain(SUPPORTER_PATH);
    expect(sitemap().some((entry) => entry.url.includes(SUPPORTER_PATH))).toBe(false);
  });
});

describe('switched on', () => {
  it('renders one link out, to the payment page, that passes nothing along', () => {
    switchOn();
    const page = html(Page());
    expect(page).toContain('<h1');
    expect(page).toContain('Keep Long Live free');
    // The page's own words: the shared footer under it links to the site's social accounts.
    const main = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
    const external = [...main.matchAll(/<a [^>]*href="(https?:[^"]+)"[^>]*>/g)];
    expect(external.map(([, href]) => href)).toEqual([KOFI]);
    expect(external[0][0]).toContain('rel="noopener noreferrer nofollow"');
    expect(page).toContain('Leave a tip on Ko-fi');
  });

  it('names the service the link goes to', () => {
    switchOn('https://buy.stripe.com/abc123');
    const page = html(Page());
    expect(page).toContain('Leave a tip on Stripe');
    expect(page).toContain('You pay on Stripe’s own page');
    expect(page).not.toContain('{provider}');
  });

  it('says fan-made, not official, and that no money reaches her', () => {
    const page = html(<SupporterPage offer={{ url: KOFI, provider: 'Ko-fi' }} />);
    expect(page).toContain('Fan-made · not official');
    expect(page).toContain('It is not run, endorsed or paid for by Taylor Swift');
    expect(page).toContain('no money given here reaches her or her team');
    expect(page).toContain('Not affiliated with');
  });

  it('makes every promise', () => {
    const page = html(<SupporterPage offer={{ url: KOFI, provider: 'Ko-fi' }} />);
    expect(PROMISES).toHaveLength(6);
    for (const promise of PROMISES) {
      expect(page).toContain(promise.replaceAll('{provider}', 'Ko-fi'));
    }
    expect(page).toContain('Everything that is free today stays free');
    expect(page).toContain('A tip buys nothing extra');
    expect(page).toContain('18 or over');
    expect(page).toContain('it is refunded');
  });

  it('never calls a tip a donation to give, never speaks as her, and sells no lyric', () => {
    const page = html(<SupporterPage offer={{ url: KOFI, provider: 'Ko-fi' }} />).toLowerCase();
    expect(page.match(/donat/g)).toHaveLength(1);
    expect(page).toContain('not a charitable donation');
    expect(page).not.toContain('lyric');
    for (const word of ['official supporter', 'exclusive', 'premium', 'members only', 'vip']) {
      expect(page).not.toContain(word);
    }
  });

  it('the daily game then carries one quiet line to it', () => {
    switchOn();
    const game = html(<DailyGamePage days={[]} />);
    expect(game.split(`href="${SUPPORTER_PATH}"`)).toHaveLength(2);
    expect(game).toContain('How to help keep it that way');
  });
});
