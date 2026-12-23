// Class strings the findable pages share (docs/specs/2026-12-12-findable-pages.md). No imports on
// purpose: client islands use these and must not pull the server pages' components into a bundle.

export const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--era-ink)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--era-bg)]';
export const textLink = `rounded-sm underline decoration-[color:var(--era-line)] underline-offset-4 transition-colors hover:decoration-[color:var(--era-accent)] ${focusRing}`;
export const eyebrow =
  'text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--era-accent-text)]';
export const sectionHeading =
  'font-era text-3xl font-semibold leading-tight tracking-tight sm:text-4xl';
export const navLink = `rounded-sm py-2 transition-colors hover:text-[color:var(--era-ink)] ${focusRing}`;
export const buttonLink = `inline-flex min-h-12 items-center justify-center rounded-full bg-[color:var(--era-accent)] px-7 py-3 text-base font-semibold text-[color:var(--era-accent-fg)] transition-opacity hover:opacity-90 ${focusRing}`;
