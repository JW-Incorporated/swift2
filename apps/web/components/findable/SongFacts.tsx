import type { ReactNode } from 'react';
import Link from 'next/link';
import { eraPath } from '@/lib/longlive/findable-paths';
import { onThisDayPath } from '@/lib/longlive/on-this-day-paths';
import type { SongPageModel } from '@/lib/longlive/song';
import { textLink } from './shared';

// The facts of a song page (docs/specs/2026-12-24-growth.md §4): album, track number, release
// day, single, writers, producers and themes, as one definition list. A row the guide holds
// nothing for is not printed.

const listFormat = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5">
      <dt className="text-xs font-semibold uppercase tracking-widest text-[color:var(--era-ink-soft)]">
        {label}
      </dt>
      <dd className="m-0 leading-snug">{children}</dd>
    </div>
  );
}

export function SongFacts({ model }: { model: SongPageModel }) {
  const { song, album, released, single, writers, producers, themes } = model;
  const { era, track } = song;
  return (
    <dl className="era-card mt-8 divide-y divide-[color:var(--era-line)] rounded-2xl border px-5 py-2 text-sm">
      <Row label="Album">
        <Link href={eraPath(era.id)} prefetch={false} className={textLink}>
          {album}
        </Link>
        {album === era.album ? null : ` (the ${era.name} era)`}
      </Row>
      {track.trackNumber ? <Row label="Track">{track.trackNumber}</Row> : null}
      {released && (
        <Row label="Released">
          {released.day ? (
            <Link href={onThisDayPath(released.day.slug)} prefetch={false} className={textLink}>
              <time dateTime={released.iso}>{released.label}</time>
            </Link>
          ) : (
            <time dateTime={released.iso}>{released.label}</time>
          )}
        </Row>
      )}
      {single && (
        <Row label="Single">
          {single.iso && single.label ? (
            <>
              Yes, from <time dateTime={single.iso}>{single.label}</time>
            </>
          ) : (
            'Yes'
          )}
        </Row>
      )}
      {writers.length > 0 && <Row label="Written by">{listFormat.format(writers)}</Row>}
      {producers.length > 0 && <Row label="Produced by">{listFormat.format(producers)}</Row>}
      {themes.length > 0 && <Row label="Themes">{themes.join(' · ')}</Row>}
    </dl>
  );
}
