import type { ReactNode } from 'react';
import Link from 'next/link';

// Pieces the era and story pages share (docs/specs/2026-12-12-findable-pages.md).
// Plain HTML styled with the era's theme tokens, so each page reads the same
// with JavaScript off. No link prefetches: every route is rendered per request
// (nonce CSP), so a prefetch is a function call spent on a visitor who may
// never click.

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';
export const textLink = `rounded-sm underline decoration-[color:var(--era-line)] underline-offset-4 transition-colors hover:decoration-[color:var(--era-accent)] ${focusRing}`;
export const eyebrow =
  'text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]';
export const sectionHeading =
  'font-era text-3xl font-semibold leading-tight tracking-tight sm:text-4xl';
export const navLink = `rounded-sm py-2 transition-colors hover:text-[color:var(--era-ink)] ${focusRing}`;
export const buttonLink = `inline-flex min-h-12 items-center justify-center rounded-full bg-[color:var(--era-accent)] px-7 py-3 text-base font-semibold text-[color:var(--era-accent-fg)] transition-opacity hover:opacity-90 ${focusRing}`;

/**
 * "Unconfirmed" / "Debunked" beside a sub-confirmed moment (docs/decisions.md 2026-07-19). It goes
 * wherever such a headline is printed away from its own page: a list row, a card, a related link.
 * `data-qualifier` is what `labels.test.tsx` looks for beside every one of them.
 */
export function Qualifier({ label }: { label: string }) {
  return (
    <span
      data-qualifier={label}
      className="ml-3 inline-flex rounded-full border border-dashed border-[color:var(--era-accent-text)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-[color:var(--era-accent-text)]"
    >
      {label}
    </span>
  );
}

export function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-md focus:bg-[color:var(--era-ink)] focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-[color:var(--era-bg)]"
    >
      Skip to content
    </a>
  );
}

/** The bar across the top: the site's name, then the page's own links (`children`), then the way home. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="relative z-10 border-b border-[color:var(--era-line)]">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link
          href="/"
          prefetch={false}
          className={`rounded-md font-era text-lg font-semibold tracking-tight transition-opacity hover:opacity-70 md:text-xl ${focusRing}`}
        >
          Long Live
        </Link>
        <nav
          aria-label="Site"
          className="flex items-center gap-5 text-sm text-[color:var(--era-ink-soft)]"
        >
          {children}
          <Link href="/" prefetch={false} className={navLink}>
            The time machine
          </Link>
        </nav>
      </div>
    </header>
  );
}

export interface Neighbour {
  href: string;
  title: string;
  detail: string;
  /** "Unconfirmed" / "Debunked", for a sub-confirmed story. */
  qualifier?: string;
}

/** The page before and the page after, as two cards. */
export function NeighbourLinks({
  label,
  before,
  after,
  previous,
  next,
}: {
  label: string;
  /** The words over each card: "The era before", "The era after". */
  before: string;
  after: string;
  previous?: Neighbour;
  next?: Neighbour;
}) {
  if (!previous && !next) return null;
  const kicker = 'block text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]';
  return (
    <nav aria-label={label} className="border-t border-[color:var(--era-line)]">
      <div className="mx-auto grid max-w-5xl gap-3 px-4 py-8 sm:grid-cols-2">
        {previous ? (
          <Link
            href={previous.href}
            prefetch={false}
            className={`era-card rounded-2xl border p-5 ${focusRing}`}
          >
            <span className={kicker}>
              &larr; {before}
              {previous.qualifier ? <Qualifier label={previous.qualifier} /> : null}
            </span>
            <span className="mt-1 block font-era text-xl font-semibold">{previous.title}</span>
            <span className="block text-sm text-[color:var(--era-ink-soft)]">
              {previous.detail}
            </span>
          </Link>
        ) : (
          <span className="hidden sm:block" />
        )}
        {next ? (
          <Link
            href={next.href}
            prefetch={false}
            className={`era-card rounded-2xl border p-5 sm:text-right ${focusRing}`}
          >
            <span className={kicker}>
              {next.qualifier ? <Qualifier label={next.qualifier} /> : null} {after} &rarr;
            </span>
            <span className="mt-1 block font-era text-xl font-semibold">{next.title}</span>
            <span className="block text-sm text-[color:var(--era-ink-soft)]">{next.detail}</span>
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
