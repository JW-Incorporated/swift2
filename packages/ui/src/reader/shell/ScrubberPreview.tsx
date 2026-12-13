import { confidenceQualifier, truncate, type ContentItem } from '@swift2/experience';
import { Qualifier } from '../moment/ConfidenceBanner';

/**
 * What the timeline rail's hover card says about the moment nearest the pointer: its date, its
 * headline and the start of its summary. A sub-confirmed moment says so above its headline, as it
 * does everywhere else that headline is printed. The card's position belongs to TimelineScrubber.
 */
export function ScrubberPreview({
  item,
}: {
  item: Pick<ContentItem, 'title' | 'dateLabel' | 'summary' | 'confidence'>;
}) {
  const qualifier = confidenceQualifier(item.confidence);
  return (
    <>
      <div
        className="text-[10px] font-semibold uppercase tracking-wider"
        style={{ color: 'var(--era-accent)' }}
      >
        {item.dateLabel}
      </div>
      {/* Its own line: the card is too narrow for the date and the label side by side. */}
      {qualifier && (
        <div className="mt-1">
          {/* Words in ink: the accent is under 4.5:1 on a raised surface in four eras. */}
          <Qualifier label={qualifier} className="ml-0 text-[color:var(--era-ink)]" />
        </div>
      )}
      <div className="mt-0.5 text-[12px] font-medium leading-snug text-[color:var(--era-ink)]">
        {item.title}
      </div>
      {item.summary && (
        <p className="mt-1 text-[11px] leading-snug text-[color:var(--era-ink-soft)]">
          {truncate(item.summary, 140)}
        </p>
      )}
    </>
  );
}
