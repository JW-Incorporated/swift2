'use client';

import { useHost } from '@swift2/ui';
import { useResolveUrl } from '../../host/context';
import { ArrowRight, Compass } from 'lucide-react';
import { Qualifier } from '../moment/ConfidenceBanner';
import { useAppActions } from '../store';
import { confidenceQualifier, getEra } from '@swift2/experience';
import { autoFocalPoint, focalPointOf, primaryImageRef, type ContentItem } from '@swift2/experience';

// Hotlinked photo URLs bypass Next's image optimizer (whose remotePatterns
// allowlist covers only YouTube posters) — same pattern as MomentDetail.
const isRemoteUrl = (url: string) => /^https?:\/\//.test(url);

/**
 * The Thread -> Eras cross-link (issue #436). One shared, reusable card —
 * not a bespoke one per thread — that takes an already-resolved list of era
 * ContentItems (see `contentForThreadInRange`/`contentForThreadInEra` in
 * lib/longlive/threads.ts) and renders them as real, working links back into
 * the era they belong to via `openItem` (same navigation MomentDetail and
 * search already use, so this adds zero new navigation surface). Renders
 * nothing when `items` is empty — resolution is best-effort, so a thread
 * entry with no overlapping era content simply shows no section, never a
 * dead or empty-looking one.
 */
export function FromTheEras({
  items,
  heading = 'From the Eras',
  limit = 8,
}: {
  items: ContentItem[];
  heading?: string;
  limit?: number;
}) {
  const { Image } = useHost();
  const resolveUrl = useResolveUrl();
  const { openItem } = useAppActions();
  if (items.length === 0) return null;
  const shown = items.slice(0, limit);

  return (
    <section>
      <h3
        className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em]"
        style={{ color: 'var(--era-ink-soft)' }}
      >
        <Compass size={13} />
        {heading}
      </h3>
      <div className="flex flex-col gap-1.5">
        {shown.map((item) => {
          const era = getEra(item.eraId);
          const img = primaryImageRef(item);
          const imgUrl = img?.url ?? '/placeholder.svg';
          const qualifier = confidenceQualifier(item.confidence);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => openItem(item.id)}
              className="era-card-2 flex items-center gap-3 p-2 text-left transition hover:border-[color:var(--era-accent)]"
            >
              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                <Image
                  src={resolveUrl(imgUrl)}
                  alt=""
                  fill
                  unoptimized={isRemoteUrl(imgUrl)}
                  className="object-cover"
                  style={{ objectPosition: focalPointOf(img) }}
                  onLoad={autoFocalPoint(img)}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium" style={{ color: 'var(--era-ink)' }}>
                  {item.title}
                </span>
                <span className="block truncate text-xs" style={{ color: 'var(--era-ink-soft)' }}>
                  {era.shortName} · {item.dateLabel}
                </span>
                {/* Both lines above truncate, and on a phone there is no room beside the date: its own line. */}
                {qualifier && (
                  <span className="mt-1 block">
                    <Qualifier label={qualifier} className="ml-0" />
                  </span>
                )}
              </span>
              <ArrowRight className="h-4 w-4 shrink-0" style={{ color: 'var(--era-ink-soft)' }} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
