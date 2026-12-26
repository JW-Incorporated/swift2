import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { JsonLd } from '@/components/findable/JsonLd';
import { SongPage } from '@/components/findable/SongPage';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';
import { findSong, songPageModel, songs } from '@/lib/longlive/song';
import { songPageJsonLd, songPageMeta } from '@/lib/longlive/song-meta';

// One real, server-rendered page per song of the track guide
// (docs/specs/2026-12-24-growth.md). The reader's song view at `/?song=` stays the
// experience; this is the address a search engine can index and a person can
// share. Rendered per request like every page here (the nonce CSP in proxy.ts
// rules out static HTML), from the baked track guide and vault only: no
// database, no network, no model call.
//
// `dynamicParams = false` makes any name outside the track guide a 404 at the
// router, before anything streams.
export const dynamicParams = false;

export function generateStaticParams() {
  return songs().map((song) => ({ slug: song.slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const song = findSong((await params).slug);
  return song ? { themeColor: song.era.theme.bg, colorScheme: 'dark' } : {};
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const song = findSong((await params).slug);
  if (!song) return {};
  const meta = songPageMeta(songPageModel(song));
  const images = [{ url: meta.ogImage.url, ...OG_IMAGE_SIZE, alt: meta.ogImage.alt }];
  // Next merges `openGraph`/`twitter` shallowly, so each is spelled out whole.
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.path },
    // A song the guide holds only a line or two for is a real page for the fan who follows a
    // link to it, and not one to ask a search engine to rank (spec §6).
    ...(meta.indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: meta.title,
      description: meta.description,
      type: 'article',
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

export default async function Page({ params }: Params) {
  const song = findSong((await params).slug);
  if (!song) notFound();
  const model = songPageModel(song);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={songPageJsonLd(model, songPageMeta(model))} nonce={nonce} />
      <SongPage model={model} />
    </>
  );
}
