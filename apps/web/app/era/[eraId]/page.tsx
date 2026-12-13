import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ERAS } from '@swift2/experience';

import { EraPage } from '@/components/findable/EraPage';
import { JsonLd } from '@/components/findable/JsonLd';
import { eraPageJsonLd, eraPageMeta, eraPageModel, findEra } from '@/lib/longlive/findable';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';

// One real, server-rendered page per era (#7225; spec:
// docs/specs/2026-12-12-findable-pages.md). The reader at `/` stays the
// experience; this is the address a search engine can index and a person can
// share. Rendered per request like every page here (the nonce CSP in proxy.ts
// rules out static HTML), from baked era and vault data only: no database, no
// network, no model call.
//
// `dynamicParams = false` makes any id outside ERAS a 404 at the router, before
// anything streams, so an unknown era is a real 404 status and not a soft one.
export const dynamicParams = false;

export function generateStaticParams() {
  return ERAS.map((era) => ({ eraId: era.id }));
}

type Params = { params: Promise<{ eraId: string }> };

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const era = findEra((await params).eraId);
  return era ? { themeColor: era.theme.bg, colorScheme: 'dark' } : {};
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const era = findEra((await params).eraId);
  if (!era) return {};
  const meta = eraPageMeta(era);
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

export default async function Page({ params }: Params) {
  const era = findEra((await params).eraId);
  if (!era) notFound();
  const model = eraPageModel(era);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={eraPageJsonLd(model, eraPageMeta(era))} nonce={nonce} />
      <EraPage model={model} />
    </>
  );
}
