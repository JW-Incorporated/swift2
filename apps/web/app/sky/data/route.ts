import { skyData } from '@/lib/longlive/sky';

// The Sky's stars (docs/specs/2026-12-23-the-sky.md), fetched by the canvas when it mounts. The
// same for every visitor and built from baked data only, so it is rendered once at build time
// and held by the CDN: no database, network or model call, and nothing per request.
export const dynamic = 'force-static';

export const SKY_DATA_CACHE_CONTROL =
  'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800';

export function GET(): Response {
  return Response.json(skyData(), { headers: { 'Cache-Control': SKY_DATA_CACHE_CONTROL } });
}
