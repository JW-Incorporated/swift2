import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { JsonLd } from '@/components/findable/JsonLd';
import { OnThisDayHub } from '@/components/findable/OnThisDayHub';
import { dayOfDate, hubModel, onThisDayPath, pickedDay } from '@/lib/longlive/on-this-day';
import { hubJsonLd, hubMeta } from '@/lib/longlive/on-this-day-meta';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';

// The On This Day hub (docs/specs/2026-12-23-on-this-day.md §4). "Today" is the
// UTC date of the request; a client island adds the visitor's own date when it
// differs. Baked vault data only.

export const viewport: Viewport = { colorScheme: 'dark' };

type Search = { searchParams: Promise<{ month?: string | string[]; day?: string | string[] }> };

export function generateMetadata(): Metadata {
  const meta = hubMeta(hubModel(dayOfDate(new Date())));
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

export default async function Page({ searchParams }: Search) {
  const { month, day } = await searchParams;
  const picked = pickedDay(month, day);
  if (picked) redirect(onThisDayPath(picked.slug));
  const model = hubModel(dayOfDate(new Date()));
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={hubJsonLd(hubMeta(model))} nonce={nonce} />
      <OnThisDayHub model={model} />
    </>
  );
}
