import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { SongsHub } from '@/components/findable/SongsHub';
import { songs } from '@/lib/longlive/song';
import { songsByAlbum } from '@/lib/longlive/song-meta';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import Page, { generateMetadata } from './page';

const html = renderToStaticMarkup(
  <TestHostProvider>
    <SongsHub albums={songsByAlbum()} />
  </TestHostProvider>,
);

describe('/songs', () => {
  it('has its own title, description and canonical', () => {
    const meta = generateMetadata();
    expect(meta.title).toBe('Every Taylor Swift Song, Album by Album — Long Live');
    expect(meta.alternates?.canonical).toBe('/songs');
    expect(String(meta.description)).toContain('Fan-made');
  });

  it('links every song page, so each is one click from the list', () => {
    for (const song of songs()) expect(html).toContain(`href="/song/${song.slug}"`);
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('fan-made');
  });

  it('links each album to its era page', () => {
    for (const album of songsByAlbum()) expect(html).toContain(`href="/era/${album.era.id}"`);
  });

  it('renders the JSON-LD with the request nonce', async () => {
    const page = renderToStaticMarkup(<TestHostProvider>{await Page()}</TestHostProvider>);
    expect(page).toContain('<script nonce="test-nonce" type="application/ld+json">');
    expect(page).toContain('"@type":"CollectionPage"');
  });
});
