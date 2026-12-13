import type { MetadataRoute } from 'next';
import { CURRENT_ERA_ID, contentGeneratedAt } from '@swift2/experience';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { eraPath, findablePaths } from '@/lib/longlive/findable';
import { legalSitemapEntries } from '@/lib/longlive/legal';
import '@/lib/longlive/vault-wiring';

// Closes the #653 gap (Nils, 2026-07-15): sitemap.xml was a 404 in production.
//
// Lists every real, server-rendered, uniquely-titled URL and nothing else
// (docs/specs/2026-12-12-findable-pages.md):
//
// - `/`, the experience.
// - `/era/<id>` for each era (#7225), from `findablePaths()`: the same list
//   the route itself is generated from, so the sitemap and the routes cannot
//   drift apart.
// - `/desk`, `/support`, and the legal pages once counsel has approved them
//   (#800). While they are drafts they render `noindex`, and listing a
//   `noindex` URL here would be a contradictory signal.
//
// Query-param deep links (`?item=`, `?lens=`, `?era=`) are never listed: Next
// serves the same shell HTML for all of them, with `/` as the canonical.
//
// `lastModified` is only stated where it is true. `/` carries the content
// build stamp (`CONTENT_GENERATED_AT`, written once by prebuild), because the
// experience really does change with every content build; with no stamp (dev,
// tests) it is omitted rather than guessed. Era pages and the static pages
// carry none: the stamp is the deploy time, not the time that page last
// changed, and a `lastmod` that moves on every deploy teaches a crawler to
// ignore the field. The spec has the plan for real per-page dates.
export default function sitemap(): MetadataRoute.Sitemap {
  const stamp = contentGeneratedAt();
  return [
    {
      url: `${CANONICAL_ORIGIN}/`,
      lastModified: stamp ? new Date(stamp) : undefined,
      changeFrequency: 'daily',
      priority: 1,
    },
    ...findablePaths().map((path) => ({
      url: `${CANONICAL_ORIGIN}${path}`,
      changeFrequency: path === eraPath(CURRENT_ERA_ID) ? ('daily' as const) : ('monthly' as const),
      priority: 0.8,
    })),
    ...['desk', 'support'].map((path) => ({
      url: `${CANONICAL_ORIGIN}/${path}`,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
    ...legalSitemapEntries().map((entry) => ({
      url: entry.url,
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ];
}
