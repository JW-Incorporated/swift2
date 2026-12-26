import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { CURRENT_ERA_ID, getEra } from '@swift2/experience';

import { JsonLd } from '@/components/findable/JsonLd';
import { SongsHub } from '@/components/findable/SongsHub';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';
import { songsByAlbum, songsHubJsonLd, songsHubMeta } from '@/lib/longlive/song-meta';

// Every song of the track guide on one page, album by album
// (docs/specs/2026-12-24-growth.md §7): the way from the home page to each song page, for a
// reader and for a crawler. Server-rendered from baked data only, like the era pages.

export const viewport: Viewport = {
  themeColor: getEra(CURRENT_ERA_ID).theme.bg,
  colorScheme: 'dark',
};

export function generateMetadata(): Metadata {
  const meta = songsHubMeta();
  const images = [{ url: meta.ogImage.url, ...OG_IMAGE_SIZE, alt: meta.ogImage.alt }];
  // Next merges `openGraph`/`twitter` shallowly, so each is spelled out whole.
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.path },
    openGraph: {
      title: meta.title,
      description: meta.description,
      type: 'website',
      siteName: 'Long Live',
      url: meta.path,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.title,
      description: meta.description,
      images,
    },
  };
}

export default async function Page() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={songsHubJsonLd(songsHubMeta())} nonce={nonce} />
      <SongsHub albums={songsByAlbum()} />
    </>
  );
}
