import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';

import { JsonLd } from '@/components/findable/JsonLd';
import { OnThisDayPage } from '@/components/findable/OnThisDayPage';
import { ALL_DAYS, dayPageModel, findDay } from '@/lib/longlive/on-this-day';
import { dayPageJsonLd, dayPageMeta } from '@/lib/longlive/on-this-day-meta';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';

// One real, server-rendered page per date of the year
// (docs/specs/2026-12-23-on-this-day.md): everything in the vault that happened
// on that month and day, in any year. Rendered per request like every page here
// (the nonce CSP in proxy.ts rules out static HTML), from baked vault data only:
// no database, no network, no model call.
//
// `dynamicParams = false` makes any name outside the 366 dates a 404 at the
// router, before anything streams.
export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_DAYS.map((day) => ({ day: day.slug }));
}

type Params = { params: Promise<{ day: string }> };

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const day = findDay((await params).day);
  return day ? { themeColor: dayPageModel(day).theme.theme.bg, colorScheme: 'dark' } : {};
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const day = findDay((await params).day);
  if (!day) return {};
  const meta = dayPageMeta(dayPageModel(day));
  const images = [{ url: meta.ogImage.url, ...OG_IMAGE_SIZE, alt: meta.ogImage.alt }];
  // Next merges `openGraph`/`twitter` shallowly, so each is spelled out whole.
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.path },
    // A date the vault holds little for is a real page for the person whose birthday it is,
    // and not one to ask a search engine to rank (spec §6).
    ...(meta.indexable ? {} : { robots: { index: false, follow: true } }),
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
  const day = findDay((await params).day);
  if (!day) notFound();
  const model = dayPageModel(day);
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={dayPageJsonLd(model, dayPageMeta(model))} nonce={nonce} />
      <OnThisDayPage model={model} />
    </>
  );
}
