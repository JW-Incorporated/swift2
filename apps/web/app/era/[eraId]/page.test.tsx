import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ERAS } from '@swift2/experience';

import { EraPage } from '@/components/findable/EraPage';
import { eraPageModel, findEra } from '@/lib/longlive/findable';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
  generateViewport,
} from './page';

const params = (eraId: string) => ({ params: Promise.resolve({ eraId }) });

/** The whole page as the server sends it: static markup, no client runtime. */
function pageHtml(eraId: string): string {
  return renderToStaticMarkup(
    <TestHostProvider>
      <EraPage model={eraPageModel(findEra(eraId)!)} />
    </TestHostProvider>,
  );
}

describe('/era/[eraId] routing', () => {
  it('generates exactly the twelve era ids and 404s everything else at the router', () => {
    expect(generateStaticParams()).toEqual(ERAS.map((era) => ({ eraId: era.id })));
    expect(generateStaticParams()).toHaveLength(12);
    expect(dynamicParams).toBe(false);
  });

  it('throws the not-found signal for an unknown id rather than rendering a blank page', async () => {
    await expect(Page(params('nope'))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it('renders the JSON-LD with the request nonce, then the page', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('lover'))}</TestHostProvider>,
    );
    const open = '<script nonce="test-nonce" type="application/ld+json">';
    expect(html).toContain(open);
    const json = JSON.parse(
      html.slice(html.indexOf(open) + open.length, html.indexOf('</script>')),
    );
    expect(json['@graph'][0].url).toBe('https://www.longlivets.com/era/lover');
    expect(html).toContain('<h1');
  });
});

describe('/era/[eraId] metadata', () => {
  it('differs between two eras and names each era and its years', async () => {
    const debut = await generateMetadata(params('debut'));
    const red = await generateMetadata(params('red'));
    expect(debut.title).not.toBe(red.title);
    expect(debut.description).not.toBe(red.description);
    expect(debut.title).toContain('2006–2008');
    expect(red.title).toContain('Red era');
    expect(red.title).toContain('2012–2014');
  });

  it('sets a self-referencing canonical, og:url and the era share card', async () => {
    const meta = await generateMetadata(params('speak-now'));
    expect(meta.alternates?.canonical).toBe('/era/speak-now');
    expect(meta.openGraph).toMatchObject({
      url: '/era/speak-now',
      siteName: 'Long Live',
      title: meta.title,
    });
    expect(meta.openGraph?.images).toMatchObject([
      { url: '/api/og?era=speak-now', width: 1200, height: 630 },
    ]);
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image', title: meta.title });
  });

  it('never asks for a page to be kept out of the index', async () => {
    for (const era of ERAS) expect((await generateMetadata(params(era.id))).robots).toBeUndefined();
  });

  it('returns no metadata for an unknown id, so the 404 page’s own applies', async () => {
    expect(await generateMetadata(params('nope'))).toEqual({});
  });

  it('colours the browser chrome with the era', async () => {
    expect(await generateViewport(params('red'))).toMatchObject({
      themeColor: findEra('red')!.theme.bg,
    });
  });
});

describe('era page markup (what a crawler or a no-JavaScript browser gets)', () => {
  it.each(ERAS.map((era) => era.id))(
    '%s: one h1, the intro, and a link into the same era of the experience',
    (eraId) => {
      const era = findEra(eraId)!;
      const html = pageHtml(eraId);
      expect(html.match(/<h1/g)).toHaveLength(1);
      expect(html).toContain(renderToStaticMarkup(<>{era.intro}</>));
      expect(html).toContain(renderToStaticMarkup(<>{era.tagline}</>));
      expect(html).toContain(`href="/?era=${eraId}"`);
      expect(html).toContain('href="#main-content"');
      expect(html).toContain('id="main-content"');
    },
  );

  it('links to every other era, to its neighbours and home, as plain anchors', () => {
    const html = pageHtml('red');
    for (const era of ERAS) expect(html).toContain(`href="/era/${era.id}"`);
    expect(html).toContain('The era before');
    expect(html).toContain('The era after');
    expect(html).toMatch(
      /<a [^>]*aria-current="page"[^>]*href="\/era\/red"|<a [^>]*href="\/era\/red"[^>]*aria-current="page"/,
    );
    expect(html).toMatch(/<a [^>]*href="\/"/);
  });

  it('links to every story of the era, oldest first, each by its own page', () => {
    for (const era of ERAS) {
      const { stories } = eraPageModel(era);
      const html = pageHtml(era.id);
      const list = html.slice(
        html.indexOf('id="stories-heading"'),
        html.indexOf('Neighbouring eras'),
      );
      expect(list, era.id).toContain(`All ${stories.length} stories of the`);
      expect([...list.matchAll(/href="\/story\/([^"]+)"/g)].map((m) => m[1])).toEqual(
        stories.map((s) => s.key),
      );
      expect(list.match(/<time dateTime="\d{4}-\d{2}-\d{2}">/g)).toHaveLength(stories.length);
    }
  });

  it('has no neighbour link past either end of her career', () => {
    expect(pageHtml(ERAS[0]!.id)).not.toContain('The era before');
    expect(pageHtml(ERAS[ERAS.length - 1]!.id)).not.toContain('The era after');
  });

  it('links every song of the track guide to its own page (docs/specs/2026-12-24-growth.md §8)', () => {
    const html = pageHtml('red');
    const model = eraPageModel(findEra('red')!);
    expect(model.tracks.length).toBeGreaterThan(0);
    for (const track of model.tracks) expect(html).toContain(`href="/song/${track.slug}"`);
  });

  it('shows the defining moments with machine-readable dates and the track guide', () => {
    const model = eraPageModel(findEra('fearless')!);
    const html = pageHtml('fearless');
    for (const moment of model.moments) {
      expect(html).toContain(`<time dateTime="${moment.date}">`);
      expect(html).toContain(`href="/story/${moment.key}"`);
    }
    expect(html).not.toContain('href="/?item=');
    expect(html).toContain(renderToStaticMarkup(<>{model.tracks[0]!.note}</>));
    expect(html).toContain('href="/?guide=fearless"');
  });

  it('keeps headings in order and carries the fan-site disclaimer', () => {
    const html = pageHtml('1989');
    const levels = [...html.matchAll(/<h([1-6])/g)].map((m) => Number(m[1]));
    expect(levels[0]).toBe(1);
    levels.reduce((prev, level) => {
      expect(level - prev).toBeLessThanOrEqual(1);
      return level;
    });
    expect(html).toContain('Not affiliated with');
  });

  it('prints no damaged characters on any era page', () => {
    for (const era of ERAS) {
      expect(pageHtml(era.id), era.id).not.toMatch(/\uFFFD|\u00E2\u20AC|\u00C3[\u0080-\u00BF]/);
    }
  });

  it('reads its counts as a person would say them', () => {
    expect(pageHtml('lover')).toContain('an 18-song track guide');
    expect(pageHtml('debut')).toContain('a 14-song track guide');
  });

  it('explains a gap in the album numbering instead of leaving the count looking wrong', () => {
    const red = pageHtml('red');
    expect(red).toContain('a 29-song track guide');
    expect(red).toMatch(/Track numbers match the album\. Track 20 isn’t covered here\./);
    expect(pageHtml('fearless')).toMatch(/Track 16 isn’t covered here/);
    expect(pageHtml('lover')).not.toContain('Track numbers match the album');
  });

  it('never prints the era lyric', () => {
    for (const era of ERAS) {
      if (era.lyric)
        expect(pageHtml(era.id)).not.toContain(renderToStaticMarkup(<>{era.lyric.line}</>));
    }
  });
});
