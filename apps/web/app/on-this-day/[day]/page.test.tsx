import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { OnThisDayPage } from '@/components/findable/OnThisDayPage';
import { ALL_DAYS, dayPageModel, findDay } from '@/lib/longlive/on-this-day';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, { dynamicParams, generateMetadata, generateStaticParams, generateViewport } from './page';

const params = (day: string) => ({ params: Promise.resolve({ day }) });
const MODELS = ALL_DAYS.map(dayPageModel);

/** The whole page as the server sends it: static markup, no client runtime. */
function pageHtml(slug: string): string {
  return renderToStaticMarkup(
    <TestHostProvider>
      <OnThisDayPage model={dayPageModel(findDay(slug)!)} />
    </TestHostProvider>,
  );
}

describe('/on-this-day/[day] routing', () => {
  it('generates exactly the 366 dates and 404s everything else at the router', () => {
    expect(generateStaticParams()).toHaveLength(366);
    expect(generateStaticParams()).toContainEqual({ day: 'february-29' });
    expect(dynamicParams).toBe(false);
  });

  it('throws the not-found signal for a name that is not a date', async () => {
    for (const wrong of ['february-30', 'December-13', '12-13']) {
      await expect(Page(params(wrong))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
      expect(await generateMetadata(params(wrong))).toEqual({});
    }
  });

  it('renders the JSON-LD with the request nonce, then the page', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('december-13'))}</TestHostProvider>,
    );
    const open = '<script nonce="test-nonce" type="application/ld+json">';
    expect(html).toContain(open);
    const json = JSON.parse(html.slice(html.indexOf(open) + open.length, html.indexOf('</script>')));
    expect(json['@graph'][0].url).toBe('https://www.longlivets.com/on-this-day/december-13');
    expect(html).toContain('December 13 in Taylor Swift history</h1>');
  });
});

describe('/on-this-day/[day] metadata', () => {
  it('names the date, points at itself and carries its own card', async () => {
    const meta = await generateMetadata(params('december-13'));
    expect(meta.title).toBe('December 13 in Taylor Swift history — Long Live');
    expect(meta.alternates?.canonical).toBe('/on-this-day/december-13');
    expect(meta.openGraph?.images).toEqual([
      expect.objectContaining({ url: '/api/og?day=december-13', width: 1200, height: 630 }),
    ]);
  });

  it('keeps a thin date out of search and leaves an indexable one alone', async () => {
    const thin = MODELS.find((model) => !model.indexable)!;
    const full = MODELS.find((model) => model.indexable)!;
    expect((await generateMetadata(params(thin.day.slug))).robots).toEqual({ index: false, follow: true });
    expect((await generateMetadata(params(full.day.slug))).robots).toBeUndefined();
  });

  it('colours the browser chrome in the page’s era', async () => {
    const model = dayPageModel(findDay('december-13')!);
    expect(await generateViewport(params('december-13'))).toEqual({
      themeColor: model.theme.theme.bg,
      colorScheme: 'dark',
    });
  });
});

describe('a date page, as the server sends it', () => {
  it('prints every moment with a link to its story and its era, grouped under its year', () => {
    const model = dayPageModel(findDay('december-13')!);
    const html = pageHtml('december-13');
    expect(model.momentCount).toBeGreaterThan(0);
    for (const row of model.years) {
      expect(html).toContain(`<h2 id="y${row.year}"`);
      for (const moment of row.moments) {
        expect(html).toContain(`href="/story/${moment.key}"`);
        expect(html).toContain(`href="/era/${moment.era.id}"`);
      }
    }
    expect(html).toContain('Taylor turned 23');
    expect(html).toContain('fan-made');
  });

  it('prints tour nights and releases with the source each stands on', () => {
    const withNight = MODELS.find((model) => model.nightCount > 0 && model.releaseCount > 0)!;
    const html = pageHtml(withNight.day.slug);
    const night = withNight.years.flatMap((row) => row.nights)[0];
    const release = withNight.years.flatMap((row) => row.releases)[0];
    expect(html).toContain(`Tour night · ${night.tour}`.replace(/&/g, '&amp;'));
    expect(html).toContain(`href="${night.source.url}"`);
    expect(html).toContain(`href="${release.source.url.replace(/&/g, '&amp;')}"`);
    expect(html).toContain('Released · ');
  });

  it('labels a sub-confirmed moment wherever one is listed', () => {
    const model = MODELS.find((m) => m.years.some((row) => row.moments.some((x) => x.qualifier)));
    if (!model) return; // The corpus may hold none on a day-dated story; nothing to label then.
    const qualifier = model.years.flatMap((row) => row.moments).find((m) => m.qualifier)!.qualifier!;
    expect(pageHtml(model.day.slug)).toContain(qualifier);
  });

  it('says so on a date with nothing, and points to the nearest dates', () => {
    const empty = MODELS.find((model) => model.entryCount === 0)!;
    const html = pageHtml(empty.day.slug);
    expect(html).toContain(`Nothing in the Long Live vault happened on ${empty.day.label} yet.`);
    expect(html).toContain(`href="/on-this-day/${empty.nearest.before!.day.slug}"`);
    expect(html).toContain(`href="/on-this-day/${empty.nearest.after!.day.slug}"`);
  });

  it('links the day before, the day after and the hub', () => {
    const html = pageHtml('january-1');
    expect(html).toContain('href="/on-this-day/december-31"');
    expect(html).toContain('href="/on-this-day/january-2"');
    expect(html).toContain('href="/on-this-day"');
  });

  it('reads without scripts: the birthday panel is a link to the hub, with no dead buttons', () => {
    const html = pageHtml('december-13');
    const panel = html.slice(html.indexOf('id="your-day-heading"'), html.indexOf('<section aria-labelledby="y2'));
    expect(panel).toContain('Find your birthday in Taylor Swift history');
    expect(panel).not.toContain('<button');
    expect(panel).not.toContain('<form');
  });

  it('never repeats a year heading or a story on one page', () => {
    for (const model of MODELS) {
      const keys = model.years.flatMap((row) => row.moments.map((m) => m.key));
      expect(new Set(keys).size).toBe(keys.length);
      expect(new Set(model.years.map((row) => row.year)).size).toBe(model.years.length);
    }
  });
});
