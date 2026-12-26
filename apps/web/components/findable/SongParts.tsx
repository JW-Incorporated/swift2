import type { ReactNode } from 'react';

import { sectionHeading } from './classes';

// The small pieces a song page is built from (docs/specs/2026-12-24-growth.md §2): a titled
// section, a run of paragraphs, and one tier of the meaning under its own label.

export const subHeading =
  'mt-8 text-sm font-bold uppercase tracking-wider text-[color:var(--era-ink-soft)]';
export const prose = 'mt-4 text-pretty leading-relaxed';
export const soft = 'text-[color:var(--era-ink-soft)]';

export function Paragraphs({ paragraphs }: { paragraphs: string[] }) {
  return paragraphs.map((paragraph, i) => (
    <p key={`${i}-${paragraph.slice(0, 24)}`} className={prose}>
      {paragraph}
    </p>
  ));
}

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="mt-14">
      <h2 id={`${id}-heading`} className={sectionHeading}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** One tier of the meaning, under the label the reader gives it. */
export function Tier({
  label,
  detail,
  paragraphs,
}: {
  label: string;
  detail: string;
  paragraphs: string[];
}) {
  if (paragraphs.length === 0) return null;
  return (
    <>
      <h3 className={subHeading}>
        {label} <span className="font-normal normal-case tracking-normal">· {detail}</span>
      </h3>
      <Paragraphs paragraphs={paragraphs} />
    </>
  );
}
