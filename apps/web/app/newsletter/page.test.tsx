import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NewsletterPage } from '@/components/findable/NewsletterPage';
import { NewsletterInvite } from '@/components/findable/NewsletterSignup';
import { OnThisDayHub } from '@/components/findable/OnThisDayHub';
import { findablePaths } from '@/lib/longlive/findable';
import { findDay, hubModel } from '@/lib/longlive/on-this-day';
import { weeklyDigest } from '@/lib/longlive/weekly-digest';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ push: () => {} }),
}));

import Page, { generateMetadata } from './page';
import { GET } from './issue/route';

// The sign-up page and the issue feed (docs/specs/2026-12-24-audience.md §4, §5), and the one
// promise the switch makes: off, the site is exactly as it was.

const WEEK = new Date('2026-12-28T12:00:00Z');
const render = (node: React.ReactNode) => renderToStaticMarkup(<TestHostProvider>{node}</TestHostProvider>);
const search = (query: Record<string, string> = {}) => ({ searchParams: Promise.resolve(query) });
const hub = () => render(<OnThisDayHub model={hubModel(findDay('december-13')!)} />);

function switchOn() {
  vi.stubEnv('NEWSLETTER_ENABLED', 'true');
  vi.stubEnv('BUTTONDOWN_API_KEY', 'secret-key');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('switched off (the default)', () => {
  it('the page is a 404', async () => {
    await expect(Page(search())).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it('the page says nothing about itself: no title, description or address reaches the 404', () => {
    expect(generateMetadata()).toEqual({});
    vi.stubEnv('NEWSLETTER_ENABLED', 'true');
    expect(generateMetadata()).toEqual({});
  });

  it('the issue feed is a 404', () => {
    expect(GET(new Request('https://www.longlivets.com/newsletter/issue')).status).toBe(404);
  });

  it('no page links to it and the sitemap does not list it', () => {
    expect(render(<NewsletterInvite />)).toBe('');
    expect(hub()).not.toContain('/newsletter');
    expect(findablePaths()).not.toContain('/newsletter');
  });
});

describe('switched on', () => {
  it('the page renders, the invite appears and the sitemap lists it', async () => {
    switchOn();
    const html = render(await Page(search()));
    expect(html).toContain('This week in Taylor Swift history, by email');
    expect(render(<NewsletterInvite />)).toContain('href="/newsletter"');
    expect(hub()).toContain('href="/newsletter"');
    expect(findablePaths()).toContain('/newsletter');
  });

  it('has its own address and says it is fan-made', () => {
    switchOn();
    const metadata = generateMetadata();
    expect(metadata.alternates?.canonical).toBe('/newsletter');
    expect(String(metadata.description)).toMatch(/Fan-made, unofficial/);
    expect(String(metadata.description).length).toBeLessThanOrEqual(200);
  });
});

describe('NewsletterPage', () => {
  const digest = weeklyDigest(WEEK);

  it('is a real form on our own origin that works without scripts', () => {
    const html = render(<NewsletterPage digest={digest} />);
    const form = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
    const tags = form.match(/<(form|input)[^>]*>/g) ?? [];
    const tag = (mark: string) => tags.find((found) => found.includes(mark)) ?? '';
    expect(tags[0]).toContain('method="post"');
    expect(tags[0]).toContain('action="/api/newsletter"');
    expect(tag('name="email"')).toContain('type="email"');
    expect(tag('name="email"')).toContain('required');
    // The honeypot is out of the tab order and hidden from assistive technology.
    expect(tag('name="website"')).toContain('tabindex="-1"');
    expect(tag('name="website"')).toContain('aria-hidden="true"');
    expect(html).not.toContain('<script');
  });

  it('says where the address goes, next to the form', () => {
    const html = render(<NewsletterPage digest={digest} />);
    expect(html).toContain('Your address goes to Buttondown');
    expect(html).toContain('We do not keep it on this site');
    expect(html).toContain('href="/privacy#newsletter"');
    expect(html).toContain('not by Taylor Swift or her team');
  });

  it('prints this week’s issue from the same model the email is written from', () => {
    const html = render(<NewsletterPage digest={digest} />);
    expect(html).toContain('>December 28 to January 3</h2>');
    expect(digest.days.length).toBeGreaterThan(0);
    for (const day of digest.days) {
      expect(html).toContain(`${day.weekday}, ${day.day.label}`);
      expect(html).toContain(`href="/on-this-day/${day.day.slug}"`);
      for (const moment of day.moments) expect(html).toContain(`href="/story/${moment.key}"`);
    }
  });

  it('shows the state a form post came back with, and after success no second form', () => {
    const sent = render(<NewsletterPage digest={digest} state="sent" />);
    expect(sent).toMatch(/role="status"[^>]*data-signup-state="sent"/);
    expect(sent).toContain('Check your inbox');
    expect(sent).not.toContain('<form');
    const invalid = render(<NewsletterPage digest={digest} state="invalid" />);
    expect(invalid).toContain('does not look like an email address');
    expect(invalid).toContain('<form');
  });
});

describe('GET /newsletter/issue', () => {
  const get = (query = '') => GET(new Request(`https://www.longlivets.com/newsletter/issue${query}`));

  it('gives one issue as data, for the week asked', async () => {
    switchOn();
    const res = get('?week=2026-12-28');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
    const issue = await res.json();
    expect(issue).toMatchObject({ week: '2026-12-28', sendable: true });
    expect(issue.subject).not.toBe('');
    expect(issue.body).toContain('**December 28 to January 3**');
  });

  it('defaults to the current week and refuses a date that is not a Monday', async () => {
    switchOn();
    expect((await get().json()).week).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(get('?week=2026-12-29').status).toBe(400);
    expect(get('?week=next').status).toBe(400);
  });
});
