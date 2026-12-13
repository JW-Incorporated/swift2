import Image from 'next/image';
import Link from 'next/link';
import { ERAS, type EraId } from '@swift2/experience';
import { eraStyle } from '@swift2/ui/reader/lib/theme';
import { eraPath } from '@/lib/longlive/findable-paths';

/**
 * The twelve-era tile grid as real links, newest first: the same tile as the
 * reader's EraGrid (era art, accent bar, short name, years), each skinned by
 * its own era. EraGrid's tiles are buttons into the experience; these are
 * anchors a crawler and a no-JavaScript visitor can follow.
 */
export function EraIndex({ currentEraId }: { currentEraId?: EraId }) {
  return (
    <ul className="grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 lg:grid-cols-4">
      {[...ERAS].reverse().map((era) => {
        const here = era.id === currentEraId;
        return (
          <li key={era.id}>
            <Link
              href={eraPath(era.id)}
              prefetch={false}
              aria-current={here ? 'page' : undefined}
              style={eraStyle(era)}
              data-active={here}
              className="group relative block aspect-[3/4] overflow-hidden rounded-2xl border border-[color:var(--era-line)] bg-[color:var(--era-bg)] transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)] data-[active=true]:ring-2 data-[active=true]:ring-[color:var(--era-accent)]"
            >
              <Image
                src={era.image}
                alt=""
                fill
                sizes="(min-width: 1024px) 14rem, (min-width: 640px) 33vw, 50vw"
                className="object-cover opacity-70 transition duration-500 group-hover:scale-105 group-hover:opacity-90"
              />
              <span
                aria-hidden
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, var(--era-bg), color-mix(in srgb, var(--era-bg) 10%, transparent))',
                }}
              />
              <span className="absolute inset-x-0 bottom-0 block p-3">
                <span
                  aria-hidden
                  className="mb-1 block h-1 w-8 rounded-full bg-[color:var(--era-accent)]"
                />
                <span className="block font-[family-name:var(--era-font)] text-lg font-semibold leading-tight text-[color:var(--era-ink)]">
                  {era.shortName}
                </span>
                <span className="block text-[11px] uppercase tracking-wider text-[color:var(--era-ink-soft)]">
                  {era.yearLabel}
                </span>
              </span>
              {here ? (
                <span className="absolute right-2 top-2 rounded-full bg-[color:var(--era-accent)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--era-accent-fg)]">
                  Here
                </span>
              ) : era.isCurrent ? (
                <span className="absolute right-2 top-2 rounded-full border border-[color:var(--era-line)] bg-[color:var(--era-bg)]/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-[color:var(--era-ink-soft)]">
                  Now
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
