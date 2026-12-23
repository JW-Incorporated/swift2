import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { OnThisDayHub } from '@/components/findable/OnThisDayHub';
import { ALL_DAYS, findDay, hubModel } from '@/lib/longlive/on-this-day';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  useRouter: () => ({ push: () => {} }),
}));

import Page, { generateMetadata } from './page';

const search = (query: Record<string, string>) => ({ searchParams: Promise.resolve(query) });
const hubHtml = (slug: string) =>
  renderToStaticMarkup(
    <TestHostProvider>
      <OnThisDayHub model={hubModel(findDay(slug)!)} />
    </TestHostProvider>,
  );

describe('/on-this-day', () => {
  it('has its own title, description, canonical and card', () => {
    const meta = generateMetadata();
    expect(meta.title).toBe('On this day in Taylor Swift history — Long Live');
    expect(meta.alternates?.canonical).toBe('/on-this-day');
    expect(String(meta.description)).toMatch(/\d+ sourced moments, \d+ tour nights and \d+ releases/);
    expect(String(meta.description).length).toBeLessThanOrEqual(156);
  });

  it('links all 366 date pages, so each is one click from the hub', () => {
    const html = hubHtml('december-13');
    for (const day of ALL_DAYS) expect(html).toContain(`href="/on-this-day/${day.slug}"`);
    expect(html).toContain('aria-label="February 29: ');
  });

  it('opens on the date it is given, with that date’s moments', () => {
    const model = hubModel(findDay('december-13')!);
    const html = hubHtml('december-13');
    expect(html).toContain('>December 13</h2>');
    expect(html).toContain('Open December 13');
    const lead = model.today.years.flatMap((row) => row.moments)[0];
    expect(html).toContain('href="/story/');
    expect(lead).toBeDefined();
  });

  it('offers the nearest dates when today holds nothing', () => {
    const empty = ALL_DAYS.map((day) => hubModel(day).today).find((today) => today.entryCount === 0)!;
    const html = hubHtml(empty.day.slug);
    expect(html).toContain('Nothing in the vault happened on this date yet.');
    expect(html).toContain('The closest dates that hold something:');
    expect(html).toContain(`href="/on-this-day/${empty.nearest.before!.day.slug}"`);
  });

  it('is a real form without scripts: month and day in the query, and no field for the year', () => {
    const html = hubHtml('december-13');
    const form = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
    expect(form).toMatch(/^<form[^>]*method="get"/);
    expect(form).toMatch(/^<form[^>]*action="\/on-this-day"/);
    expect(html).toContain('name="month"');
    expect(html).toContain('name="day"');
    // The birth year is never part of a request: the field only exists once scripts run, and has no name.
    expect(html).not.toContain('name="year"');
    expect(html).not.toContain('birth-year');
  });

  it('redirects the form’s query to the date page, and ignores a date that does not exist', async () => {
    await expect(Page(search({ month: '6', day: '14' }))).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/on-this-day\/june-14;307/),
    });
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(search({ month: '2', day: '30' }))}</TestHostProvider>,
    );
    expect(html).toContain('On this day in Taylor Swift history</h1>');
    expect(html).toContain('<script nonce="test-nonce" type="application/ld+json">');
  });
});
