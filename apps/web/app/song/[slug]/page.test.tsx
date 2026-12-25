import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { SongPage } from '@/components/findable/SongPage';
import { isIndexableSong, findSong, songPageModel, songs } from '@/lib/longlive/song';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
  generateViewport,
} from './page';

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

/** The whole page as the server sends it: static markup, no client runtime. */
function pageHtml(slug: string): string {
  return renderToStaticMarkup(
    <TestHostProvider>
      <SongPage model={songPageModel(findSong(slug)!)} />
    </TestHostProvider>,
  );
}

describe('/song/[slug] routing', () => {
  it('generates exactly the songs of the track guide and 404s everything else at the router', () => {
    expect(generateStaticParams()).toEqual(songs().map((song) => ({ slug: song.slug })));
    expect(dynamicParams).toBe(false);
  });

  it('throws the not-found signal for an unknown name rather than rendering a blank page', async () => {
    await expect(Page(params('nope'))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });

  it('renders the JSON-LD with the request nonce, then the page', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('mean'))}</TestHostProvider>,
    );
    const open = '<script nonce="test-nonce" type="application/ld+json">';
    expect(html).toContain(open);
    const json = JSON.parse(
      html.slice(html.indexOf(open) + open.length, html.indexOf('</script>')),
    );
    expect(json['@graph'][0].url).toBe('https://www.longlivets.com/song/mean');
    expect(html).toContain('<h1');
  });
});

describe('/song/[slug] metadata', () => {
  it('sets a self-referencing canonical, og:url and the song’s card', async () => {
    const meta = await generateMetadata(params('all-too-well'));
    expect(meta.alternates?.canonical).toBe('/song/all-too-well');
    expect(meta.openGraph).toMatchObject({ url: '/song/all-too-well', siteName: 'Long Live' });
    expect(meta.title).toBe('All Too Well by Taylor Swift: Meaning, Writers and Release Date');
    expect(meta.robots).toBeUndefined();
  });

  it('asks a search engine not to index a song the guide holds too little for, and to follow its links', async () => {
    const thin = songs().find((song) => !isIndexableSong(songPageModel(song)))!;
    const meta = await generateMetadata(params(thin.slug));
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates?.canonical).toBe(`/song/${thin.slug}`);
  });

  it('takes the theme colour from the song’s era', async () => {
    const viewport = await generateViewport(params('all-too-well'));
    expect(viewport.themeColor).toBe(findSong('all-too-well')!.era.theme.bg);
    expect(await generateViewport(params('nope'))).toEqual({});
  });
});

describe('the song page', () => {
  const html = pageHtml('mean');

  it('prints the facts, each tier under its own label, and the sources', () => {
    expect(html).toContain('<h1');
    expect(html).toContain('Mean</h1>');
    expect(html).toContain('Written by');
    expect(html).toContain('Produced by');
    expect(html).toMatch(/Confirmed <span[^>]*>· said by Taylor, a collaborator or the record/);
    expect(html).toMatch(/Fan theory <span[^>]*>· unconfirmed/);
    expect(html).toContain('Sources</h2>');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('says it is fan-made, twice: under the title and in the footer', () => {
    expect(html).toContain('Fan-made notes, with sources.');
    expect(html).toMatch(/Not affiliated with/);
  });

  it('links the album’s era page, the release date’s page, the song list and the reader', () => {
    expect(html).toContain('href="/era/speak-now"');
    expect(html).toContain('href="/on-this-day/october-25"');
    expect(html).toContain('href="/songs"');
    expect(html).toContain(`href="/?song=${encodeURIComponent('speak-now::6::Mean')}"`);
    expect(html).toContain('href="/song/innocent"');
    expect(html).toMatch(/href="\/story\/[a-z0-9-]+"/);
  });

  it('says how many paragraphs it left out, on a page that left some out', () => {
    const held = songs()
      .map(songPageModel)
      .find((model) => model.heldBack > 1)!;
    const page = pageHtml(held.song.slug);
    expect(page).toContain('This page prints no lines from the song.');
    expect(page).toContain(`${held.heldBack} paragraphs of the guide quote one`);
  });

  it('renders every song without throwing, with one h1 and no script of its own', () => {
    for (const song of songs()) {
      const page = pageHtml(song.slug);
      expect(page.match(/<h1/g), song.slug).toHaveLength(1);
      expect(page, song.slug).not.toContain('<script');
    }
  });
});
