import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { notFound, permanentRedirect } from 'next/navigation';

import { JsonLd } from '@/components/findable/JsonLd';
import { StoryPage } from '@/components/findable/StoryPage';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';
import {
  findStory,
  storyNames,
  storyPageJsonLd,
  storyPageMeta,
  storyPageModel,
} from '@/lib/longlive/story';
import { storyShopEnabled, storyShopSlots } from '@/lib/longlive/story-shop';

// One real, server-rendered page per curated moment (#6306; spec:
// docs/specs/2026-12-12-findable-pages.md). Rendered per request from baked
// vault data only, like the era pages: no database, no network, no model call.
//
// `/story/<name>` has four answers, and none is a silent 404 (§3.3, §4.3, §4.4):
//   the story's slug               the page
//   an old id or a ledger alias    308 to the slug
//   a moment another story covers  308 to that story, at the moment's own section
//   a name the ledger withdrew     a 410 and its own notice, answered by proxy.ts
//                                  before this route is reached (story-gone-page.ts)
// `dynamicParams = false` makes every other name a 404 at the router, before
// anything streams, so it is a real 404 status and not a soft one.
export const dynamicParams = false;

export function generateStaticParams() {
  return storyNames().map((slug) => ({ slug }));
}

type Params = { params: Promise<{ slug: string }> };

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const found = findStory((await params).slug);
  if (found?.kind !== 'story') return {};
  return { themeColor: storyPageModel(found.item).era.theme.bg, colorScheme: 'dark' };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const found = findStory((await params).slug);
  if (found?.kind !== 'story') return {};
  const meta = storyPageMeta(found.item);
  const { url, alt, card } = meta.ogImage;
  const images = [card ? { url, ...OG_IMAGE_SIZE, alt } : { url, alt }];
  // Next merges `openGraph`/`twitter` shallowly, so each is spelled out whole.
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.path },
    // Below the §4.1 floor the page still works and its links still count.
    ...(meta.indexable ? {} : { robots: { index: false, follow: true } }),
    openGraph: {
      title: meta.headline,
      description: meta.description,
      type: 'article',
      siteName: 'Long Live',
      url: meta.path,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.headline,
      description: meta.description,
      images,
    },
  };
}

export default async function Page({ params }: Params) {
  const found = findStory((await params).slug);
  if (!found) notFound();
  if (found.kind === 'moved') permanentRedirect(found.to);
  const model = storyPageModel(found.item);
  // Off by default. The catalogue is only loaded when the switch is on, so an off page costs nothing.
  const shop = storyShopEnabled()
    ? storyShopSlots(found.item, {
        official: (await import('@/lib/longlive/merch')).MERCH_CATALOGUE.officialStore,
      })
    : [];
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={storyPageJsonLd(model, storyPageMeta(found.item))} nonce={nonce} />
      <StoryPage model={model} shop={shop} />
    </>
  );
}
