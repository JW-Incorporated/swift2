import type { MetadataRoute } from 'next';
import { CURRENT_ERA_ID, contentGeneratedAt } from '@swift2/experience';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { DAILY_GAME_PATH } from '@/lib/longlive/daily-game';
import { eraPath, findableEntries } from '@/lib/longlive/findable';
import { legalSitemapEntries } from '@/lib/longlive/legal';
import { ON_THIS_DAY_PATH } from '@/lib/longlive/on-this-day-paths';
import '@/lib/longlive/vault-wiring';

// Closes the #653 gap (Nils, 2026-07-15): sitemap.xml was a 404 in production.
//
// Lists every real, server-rendered, uniquely-titled URL and nothing else
// (docs/specs/2026-12-12-findable-pages.md):
//
// - `/`, the experience.
// - `/era/<id>` for each era (#7225) and `/story/<slug>` for each indexable
//   story (#6306), from `findableEntries()`: the same lists the routes are
//   generated from, so the sitemap and the routes cannot drift apart. A story
//   below the indexing floor, a covered one, an alias and a withdrawn name are
//   never listed.
// - `/daily`, the daily game (docs/specs/2026-12-23-daily-game.md), also from
//   `findableEntries()`.
// - `/songs` and `/song/<slug>` for each song page above its floor
//   (docs/specs/2026-12-24-growth.md §6), also from `findableEntries()`.
// - `/on-this-day` and each `/on-this-day/<month>-<day>` above its indexing
//   floor (docs/specs/2026-12-23-on-this-day.md §6), from the same list.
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
// tests) it is omitted rather than guessed. A story carries the day it went
// live (`publishedOn`) when that is on record, and an era the newest such day
// among its stories. The static pages carry none: the stamp is the deploy
// time, not the time that page last changed, and a `lastmod` that moves on
// every deploy teaches a crawler to ignore the field.
/**
 * The pages that are new every day: the current era gains stories, the daily
 * game (`/daily`) is a new puzzle, and the On This Day hub opens on a new date.
 */
const DAILY_PATHS = new Set([eraPath(CURRENT_ERA_ID), DAILY_GAME_PATH, ON_THIS_DAY_PATH]);

export default function sitemap(): MetadataRoute.Sitemap {
  const stamp = contentGeneratedAt();
  return [
    {
      url: `${CANONICAL_ORIGIN}/`,
      lastModified: stamp ? new Date(stamp) : undefined,
      changeFrequency: 'daily',
      priority: 1,
    },
    ...findableEntries().map(({ path, lastModified }) => ({
      url: `${CANONICAL_ORIGIN}${path}`,
      lastModified: lastModified ? new Date(`${lastModified}T00:00:00Z`) : undefined,
      changeFrequency: DAILY_PATHS.has(path) ? ('daily' as const) : ('monthly' as const),
      priority: path.startsWith('/era/') || path === DAILY_GAME_PATH ? 0.8 : 0.6,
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
