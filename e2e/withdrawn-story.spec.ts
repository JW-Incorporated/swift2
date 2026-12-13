import { test, expect } from '@playwright/test';

/**
 * A withdrawn story's address must answer 410 with the site's own notice
 * (docs/specs/2026-12-12-findable-pages.md §4.3).
 *
 * This runs against the live site because no local run can show the fault it
 * guards: in December 2026 the status was right and the page was the host's
 * own "410: GONE" error text, while `next start` served ours. So it asserts
 * on the words, not only the status.
 *
 * The name is one the story ledger withdrew (supabase/seed/story-ledger.mjs);
 * the ledger never drops an entry, so it stays valid.
 */
const WITHDRAWN = '/story/watch-hill-bachelorette-weekend';
const OUR_WORDS = 'This story is no longer on Long Live';

test.describe('a withdrawn story', () => {
  test('answers 410 with our own page, not the host’s error page', async ({ request }) => {
    const response = await request.get(WITHDRAWN, { maxRedirects: 0 });
    expect(response.status()).toBe(410);
    const headers = response.headers();
    expect(headers['content-type']).toContain('text/html');
    expect(headers['x-vercel-error']).toBeUndefined();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['x-robots-tag']).toContain('noindex');

    const html = await response.text();
    expect(html).toContain(OUR_WORDS);
    expect(html).toContain('We took it down on');
    expect(html).toContain('href="/era/');

    const head = await request.head(WITHDRAWN, { maxRedirects: 0 });
    expect(head.status()).toBe(410);
    expect(head.headers()['x-vercel-error']).toBeUndefined();
  });

  test('shows the notice in a browser, styled, with nothing blocked', async ({ page }) => {
    const blocked: string[] = [];
    page.on('console', (message) => {
      if (/Content Security Policy/i.test(message.text())) blocked.push(message.text());
    });
    const response = await page.goto(WITHDRAWN);
    expect(response?.status()).toBe(410);
    await expect(page.getByRole('heading', { level: 1, name: OUR_WORDS })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Every story of the / })).toBeVisible();
    // The page's one stylesheet is inline and passes only with this response's nonce.
    const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(background).not.toBe('rgba(0, 0, 0, 0)');
    expect(blocked).toEqual([]);
  });
});
