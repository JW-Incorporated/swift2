import { test, expect, type Page } from '@playwright/test';

/**
 * Long Story Short, the daily game (docs/specs/2026-12-23-daily-game.md): the page a real
 * server sends must not hand out the day's answer.
 *
 * A unit test cannot see this. The page's markup never held the answer; the data Next writes
 * into the served HTML for the client component did (the `__next_f` script chunks), and
 * `renderToStaticMarkup` does not produce those. So this fetches the HTML as a browser would,
 * plays the day to the end in a real page to learn its five headlines, dates and story links,
 * and then looks for each of them in the HTML that was served before a single move.
 *
 * It runs wherever the other smoke tests run (BASE_URL, production by default), and against a
 * local build: `BASE_URL=http://localhost:3000 npx playwright test e2e/daily-game.spec.ts`.
 */
const STORAGE_KEY = 'longlive.daily.v1';

/** The longest run of plain letters, digits and spaces: it reads the same however HTML or JSON escape the rest. */
function plainRun(text: string): string {
  return (text.match(/[A-Za-z0-9 ]+/g) ?? [])
    .reduce((a, b) => (b.length > a.length ? b : a), '')
    .trim();
}

/** Use every try: swap two free cards until the board is an order not tried yet, then check it. */
async function playToTheEnd(page: Page) {
  const done = page.getByText('How it really went');
  for (let turn = 0; turn < 12 && !(await done.isVisible()); turn += 1) {
    const check = page.getByRole('button', { name: /Check the order/ });
    const free = page.locator('main ol button[aria-pressed]');
    for (let k = 1; (await check.isDisabled()) && k < 6; k += 1) {
      const count = await free.count();
      await free.nth(0).click();
      await free.nth(k % count || 1).click();
    }
    await check.click();
    await page.waitForTimeout(300);
  }
  await expect(done).toBeVisible();
}

test.describe('the daily game', () => {
  test('serves a page that holds no headline, date or story link of the day', async ({
    page,
    request,
  }) => {
    const response = await request.get('/daily');
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('Long Story Short');
    // The data for the board is in this HTML (so the search below is not looking at nothing):
    // one sealed board for each day that is today somewhere, three at the most...
    const boards = (html.match(/\\?"board\\?":/g) ?? []).length;
    expect(boards).toBeGreaterThanOrEqual(1);
    expect(boards).toBeLessThanOrEqual(3);
    expect(html).toMatch(/[A-Za-z0-9+/]{1000,}/);
    // ...and not one story address.
    expect(html).not.toMatch(/\/story\/[a-z0-9-]+/);

    await page.goto('/daily');
    const headlines = page.locator('main ol button[aria-pressed] .text-pretty');
    await expect(headlines).toHaveCount(5);
    const titles = await headlines.allTextContents();

    // While the day is in play, the device holds no date and no story link either.
    const heldEarly = await page.evaluate((key) => localStorage.getItem(key) ?? '', STORAGE_KEY);
    // (Compared by a run of plain characters: storage holds JSON, where a quote mark is escaped.)
    expect(heldEarly).toContain(plainRun(titles[0]!));
    expect(heldEarly).not.toMatch(/\/story\//);
    expect(page.locator('main a[href^="/story/"]')).toHaveCount(0);

    await playToTheEnd(page);
    const links = page.locator('main ol a[href^="/story/"]');
    await expect(links).toHaveCount(5);
    const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute('href') ?? ''));
    const dates = await links.evaluateAll((all) =>
      all.map((a) => a.querySelector('span span')?.textContent ?? ''),
    );
    expect(dates.every((date) => /\d{4}$/.test(date))).toBe(true);

    for (const href of hrefs) {
      expect(html, href).not.toContain(href);
      const name = href.replace('/story/', '');
      if (name.length >= 16) expect(html, name).not.toContain(name);
    }
    for (const date of dates) expect(html, date).not.toContain(date);
    for (const title of titles) {
      const run = plainRun(title);
      // Sixteen characters and up: long enough that the page's own words cannot hold it.
      if (run.length >= 16) expect(html, run).not.toContain(run);
    }
  });
});
