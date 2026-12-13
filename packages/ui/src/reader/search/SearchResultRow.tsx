import { memo, useState } from 'react';
import {
  Clapperboard,
  Compass,
  CornerDownLeft,
  Layers,
  Lightbulb,
  Music2,
  Radio,
  Search,
  Sparkles,
  Waypoints,
} from 'lucide-react';
import {
  confidenceQualifier,
  getEra,
  hasDisplayablePhoto,
  primaryImageRef,
  type SearchDocType,
  type SearchResult,
  type SearchTarget,
} from '@swift2/experience';
import { useHost } from '../../host/context';
import { useReader } from '../../snapshot/context';
import { cn } from '../lib/utils';
import { Qualifier, QualifierFor } from '../moment/ConfidenceBanner';

const TYPE_ICON: Record<SearchDocType, typeof Search> = {
  era: Compass,
  thread: Layers,
  moment: Sparkles,
  egg: Waypoints,
  theory: Lightbulb,
  track: Music2,
  video: Clapperboard,
  news: Radio,
};

export function optionId(key: string): string {
  // Doc keys contain spaces/quotes (track titles); ids must be CSS-safe.
  return `ll-search-opt-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
}

export const ResultRow = memo(function ResultRow({
  result,
  isActive,
  index,
  onHover,
  onSelect,
}: {
  result: SearchResult;
  isActive: boolean;
  index: number;
  onHover: (index: number) => void;
  onSelect: (target: SearchTarget) => void;
}) {
  const { doc } = result;
  const { Image } = useHost();
  const [thumbFailed, setThumbFailed] = useState(false);
  const q = useReader();
  const Icon = TYPE_ICON[doc.type];
  const item = doc.target.kind === 'moment' ? q.getContentItem(doc.target.itemId) : undefined;
  const thumb =
    item && !thumbFailed && hasDisplayablePhoto(item) ? primaryImageRef(item) : undefined;
  const qualified = confidenceQualifier(item?.confidence) !== undefined;
  const meta = [doc.eraId ? getEra(doc.eraId).shortName : null, item?.dateLabel]
    .filter(Boolean)
    .join(' · ');
  return (
    <button
      type="button"
      id={optionId(doc.key)}
      role="option"
      aria-selected={isActive}
      onClick={() => onSelect(doc.target)}
      onMouseMove={() => onHover(index)}
      className={cn(
        'flex w-full items-start gap-3 px-4 py-2.5 text-left transition-colors',
        isActive && 'bg-[color:var(--era-surface-2)]',
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 h-4 w-4 shrink-0 text-[color:var(--era-accent)]',
          doc.statusLabel && 'max-[20em]:hidden',
        )}
        aria-hidden
      />
      <span className="min-w-0 flex-1">
        {/* A live item's label is a phrase, so it has its own line and the title keeps both of its. */}
        {doc.statusLabel && (
          <span className="mb-0.5 block leading-tight">
            <Qualifier
              label={doc.statusLabel}
              className="ml-0 text-[color:var(--era-ink)] wrap-anywhere"
            />{' '}
          </span>
        )}
        {/* The qualifier leads, so the clamp can never cut it off; a row that has one gets a
            third line, so a narrow or zoomed row still shows the headline after it. Its words
            are in ink: the accent falls below 4.5:1 on the highlighted row in four eras. */}
        <span className={cn('text-sm font-medium', qualified ? 'line-clamp-3' : 'line-clamp-2')}>
          <QualifierFor
            confidence={item?.confidence}
            className="ml-0 mr-2 align-[1px] text-[color:var(--era-ink)]"
          />
          {doc.title}
        </span>
        {meta && (
          <span className="block truncate text-[11px] font-medium uppercase tracking-wider text-[color:var(--era-ink-soft)]">
            {meta}
          </span>
        )}
        <span className="block truncate text-xs text-[color:var(--era-ink-soft)]">
          {doc.snippet}
        </span>
      </span>
      {thumb && (
        // Below 20em (a phone at 200% zoom) the picture goes, so the words keep the row.
        <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[color:var(--era-surface-2)] max-[20em]:hidden">
          <Image
            src={thumb.url}
            alt=""
            fill
            sizes="48px"
            unoptimized={/^https?:\/\//.test(thumb.url)}
            className="object-cover"
            loading="lazy"
            decoding="async"
            onError={() => setThumbFailed(true)}
          />
        </span>
      )}
      {isActive && (
        <CornerDownLeft
          className="mt-1 hidden h-3.5 w-3.5 shrink-0 text-[color:var(--era-ink-soft)] sm:block"
          aria-hidden
        />
      )}
    </button>
  );
});
