import type { NextRequest } from 'next/server';

import { DEFAULT_OG_COPY, renderOgCard, type OgCardCopy } from '@/lib/longlive/og-card';
import { dayPageModel, findDay } from '@/lib/longlive/on-this-day';
import { HUB_OG_COPY, dayOgCopy } from '@/lib/longlive/on-this-day-meta';
import { resolveShareTarget, type ShareParams } from '@/lib/longlive/share-target';
import { trustedClientIp } from '@/lib/longlive/client-ip';
import { makeRateLimiter } from '@/lib/longlive/rate-limit';
import '../../../lib/longlive/vault-wiring';

// The "cool feature only" fix (social-strategy.md §2, PR #3922 2026-09-06):
// `apps/web/app/opengraph-image.tsx` was a single static card shared by
// every URL on the site, including lens/feature deep links
// (`/?lens=hidden-clues`, `/?mode=mood`, `/?mode=clownbot`) — so a shared
// link to "The Decode" unfurled as the generic brand card, never the
// feature it actually points to. `app/page.tsx`'s `generateMetadata`
// points a lens/mode deep link's `openGraph.images` / `twitter.images`
// here instead of the static file; this route reads the same query params
// `deepLinkTarget` (packages/experience/src/deepLink.ts) already resolves
// nav from, so the card matches whatever the page itself would open.
//
// Threads gallery, Community, and Merch have no comparably distinctive
// single visual (a list/grid, not one feature in use) — they fall through
// to the same generic card the homepage keeps, same as any unrecognized
// `?lens=`/`?mode=` value.
export const runtime = 'nodejs';
export const revalidate = 86_400;

// Image rendering is CPU-bound; generous per-IP cap (best-effort, per instance).
const RENDER_LIMIT_PER_MIN = 120;
const limiter = makeRateLimiter({ windowMs: 60_000, max: RENDER_LIMIT_PER_MIN, sweepIntervalMs: 60_000 });

// The route reads req.url, so it is dynamic and `revalidate` alone never
// reaches the CDN (production served `max-age=0, must-revalidate`). Cards only
// change on deploy, so let browsers hold them an hour and the edge a day.
export const OG_CACHE_CONTROL = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';

export function ogCopyForRequest(url: URL): OgCardCopy {
  // An On This Day page's card (docs/specs/2026-12-23-on-this-day.md): the date, large. Any other
  // `day` value is the hub's card, never an error.
  const dayParam = url.searchParams.get('day');
  if (dayParam !== null) {
    const day = findDay(dayParam);
    return day ? dayOgCopy(dayPageModel(day)) : HUB_OG_COPY;
  }
  const get = (key: keyof ShareParams) => url.searchParams.get(key) ?? undefined;
  const target = resolveShareTarget({
    item: get('item'),
    song: get('song'),
    guide: get('guide'),
    theories: get('theories'),
    lens: get('lens'),
    mode: get('mode'),
    era: get('era'),
  });
  return target ? target.card : DEFAULT_OG_COPY;
}

export function GET(req: NextRequest): Response {
  if (limiter.isLimited(trustedClientIp(req))) {
    return new Response('Too many requests', { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } });
  }
  const copy = ogCopyForRequest(new URL(req.url));
  return renderOgCard(copy, { 'Cache-Control': OG_CACHE_CONTROL });
}
