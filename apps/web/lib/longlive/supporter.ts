// The supporter page's switch (`/supporters`; docs/specs/2026-12-24-supporter.md, decision
// 2026-12-24). The page is off unless BOTH server variables are right:
//
//   SUPPORTER_ENABLED  exactly `true`
//   SUPPORTER_URL      an https address on one of PAYMENT_HOSTS
//
// Neither is a secret, and neither is `NEXT_PUBLIC_`: the page is server HTML, so no client code
// needs them. They are Vercel variables, set only on the owner's explicit instruction and never
// through `scripts/ops/set-switch.mjs`: taking money is the owner's decision, and legal review is
// required before go-live.
// The list is short on purpose: a host is added by a reviewed change, not by a variable.

export const SUPPORTER_PATH = '/supporters';

/** Where a tip may be sent, and what the button calls the place. Exact hosts, never a suffix. */
export const PAYMENT_HOSTS: Readonly<Record<string, string>> = Object.freeze({
  'ko-fi.com': 'Ko-fi',
  'buymeacoffee.com': 'Buy Me a Coffee',
  'www.buymeacoffee.com': 'Buy Me a Coffee',
  'buy.stripe.com': 'Stripe',
  'donate.stripe.com': 'Stripe',
});

export interface SupporterOffer {
  /** The payment page, normalised. */
  url: string;
  /** The service's name, for the button and the privacy line. */
  provider: string;
}

type Env = Record<string, string | undefined>;

/**
 * The offer to show, or `null` when the page is off. Anything short of a clean https link to a
 * known payment host is off: a typo in the variable must never put a strange link under a
 * "leave a tip" button.
 */
export function supporterOffer(env: Env = process.env): SupporterOffer | null {
  if (env.SUPPORTER_ENABLED !== 'true') return null;
  const raw = env.SUPPORTER_URL?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const provider = Object.hasOwn(PAYMENT_HOSTS, url.hostname) ? PAYMENT_HOSTS[url.hostname] : null;
  // A bare host is the service's own front page, not ours.
  if (!provider || url.pathname === '/') return null;
  return { url: url.toString(), provider };
}
