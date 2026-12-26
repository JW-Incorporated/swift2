import Link from 'next/link';
import { SIGNUP_MESSAGES, newsletterOn, type SignupState } from '@/lib/longlive/newsletter';
import { NEWSLETTER_NAME, NEWSLETTER_PATH } from '@/lib/longlive/weekly-digest';
import { buttonLink, eyebrow, focusRing, textLink } from './classes';

// The email sign-up (docs/specs/2026-12-24-audience.md §5). Server components
// only and no script: a plain form that posts to our own `/api/newsletter`,
// which answers with a redirect back here. Nothing on this site renders either
// piece unless `newsletterOn()`.

// `flex-none` on a phone: in the stacked (column) form a `flex-1` field has no height of its own.
const field = `h-12 min-w-0 flex-none sm:flex-1 rounded-full border border-[color:var(--era-line)] bg-[color:var(--era-bg)] px-5 text-base text-[color:var(--era-ink)] ${focusRing}`;

/** The form itself, and under it what happens to the address. */
export function NewsletterSignup({ state }: { state?: SignupState }) {
  return (
    <div id="signup">
      {state ? (
        <p
          role="status"
          className="era-card mb-4 rounded-2xl border p-4 text-base leading-relaxed"
          data-signup-state={state}
        >
          {SIGNUP_MESSAGES[state]}
        </p>
      ) : null}
      {state === 'sent' ? null : (
        <form method="post" action="/api/newsletter" className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="newsletter-email" className="sr-only">
            Your email address
          </label>
          <input
            id="newsletter-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.com"
            className={field}
          />
          {/* Honeypot: hidden from people and from screen readers; only a script fills it. */}
          <input
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="absolute left-[-9999px] h-px w-px opacity-0"
          />
          <button type="submit" className={buttonLink}>
            Send it to me
          </button>
        </form>
      )}
      <p className="mt-3 text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
        One email a week, free. Your address goes to Buttondown, the service that sends it, and is
        used for nothing else. We do not keep it on this site. Every email has a one-click
        unsubscribe link.{' '}
        <Link href="/privacy#newsletter" prefetch={false} className={textLink}>
          How it works, in the privacy policy
        </Link>
        .
      </p>
    </div>
  );
}

/**
 * The way to the sign-up from a date page or a story: one card, plain server HTML, in the colours
 * of the page it sits on. Renders nothing while the newsletter is off.
 */
export function NewsletterInvite({ className = '' }: { className?: string }) {
  if (!newsletterOn()) return null;
  return (
    <aside aria-label="Weekly email" className={className}>
      <Link
        href={NEWSLETTER_PATH}
        prefetch={false}
        className={`era-card block rounded-2xl border p-5 ${focusRing}`}
      >
        <span className={`block ${eyebrow}`}>Once a week · free · fan-made</span>
        <span className="mt-2 block font-era text-2xl font-semibold leading-tight">
          {NEWSLETTER_NAME} <span aria-hidden>&rarr;</span>
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
          This week in Taylor Swift history, by email every Monday: what happened on each date, and
          what is new in the vault.
        </span>
      </Link>
    </aside>
  );
}
