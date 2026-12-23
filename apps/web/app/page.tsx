import type { Metadata, ResolvingMetadata } from 'next';

import { LongLive } from '@/components/longlive/LongLive';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';
import { resolveShareTargetWithLive } from '@/lib/longlive/live-share';
import type { ShareParams } from '@/lib/longlive/share-target';

// The "cool feature only" fix (social-strategy.md §2, PR #3922 2026-09-06):
// a shared deep link must unfurl showing that target, not the generic brand
// card. `resolveShareTarget` is the one resolver shared with `app/api/og`, so
// the card text here and the picture it points at cannot disagree. A param
// that does not resolve keeps the layout's generic metadata.
//
// Next merges `openGraph`/`twitter` shallowly, so setting either replaces the
// layout's whole object; the unchanged layout fields are carried over from
// `parent`. Home's og:title/twitter:title follow the document title.
type PageSearchParams = ShareParams;

// The home page's own address. It is stated here and not in the root layout,
// where every other page would inherit it (`app/layout.tsx`). Every deep link
// serves the same shell, so the canonical is `/` for all of them.
const HOME_PATH = '/';

export async function generateMetadata(
  { searchParams }: { searchParams: Promise<PageSearchParams> },
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const params = await searchParams;
  const resolved = await parent;
  const siteTitle = typeof resolved.title === 'string' ? resolved.title : resolved.title?.absolute;
  const target = await resolveShareTargetWithLive(params);

  const alternates = { canonical: HOME_PATH };
  if (!target) {
    const title = siteTitle ? { title: siteTitle } : {};
    return {
      alternates,
      openGraph: { ...resolved.openGraph, ...title, url: HOME_PATH } as Metadata['openGraph'],
      twitter: { ...resolved.twitter, ...title } as Metadata['twitter'],
    };
  }

  // og:url is the shared target itself, so Facebook/LinkedIn do not fold a
  // moment share into the home card. The canonical stays `/`: every deep
  // link serves the same shell, so a per-query canonical would read as
  // duplicate pages.
  const images = target.imageUrl
    ? [{ url: target.imageUrl, alt: target.imageAlt }]
    : [{ url: `/api/og?${target.param}`, ...OG_IMAGE_SIZE, alt: target.imageAlt }];
  const title = `${target.title} — Long Live`;
  return {
    title,
    description: target.description,
    alternates,
    openGraph: { ...resolved.openGraph, title, description: target.description, url: target.path, images } as Metadata['openGraph'],
    twitter: { ...resolved.twitter, title, description: target.description, images } as Metadata['twitter'],
  };
}

export default function Page() {
  return <LongLive />;
}
