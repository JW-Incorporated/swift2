// The email sign-up's switch and its one call to the email service
// (docs/specs/2026-12-24-audience.md §3, §5). Off unless the site's
// environment says otherwise: with the switch unset, `/newsletter`,
// `/newsletter/issue` and `POST /api/newsletter` all answer 404 and no page
// links to them.
//
// The list itself lives at Buttondown (docs/decisions.md 2026-12-20), which
// sends the confirmation email, keeps the unsubscribe link working and stores
// the address. This site stores nothing: an address is read from the form,
// handed on, and dropped. It is never written to a log.

type Env = Record<string, string | undefined>;

export const NEWSLETTER_NAME = 'The Long Live Weekly';
export const NEWSLETTER_PATH = '/newsletter';

/** Vercel environment variable. Anything but the exact string `true` is off. */
export const NEWSLETTER_SWITCH = 'NEWSLETTER_ENABLED';
/** The Buttondown API key. Server-side only; without it the sign-up stays off even with the switch on. */
export const NEWSLETTER_KEY = 'BUTTONDOWN_API_KEY';

/** On only with the switch AND the key: a sign-up page whose form cannot work is worse than none. */
export function newsletterOn(env: Env = process.env): boolean {
  return env[NEWSLETTER_SWITCH] === 'true' && Boolean(env[NEWSLETTER_KEY]?.trim());
}

/** The states the sign-up page can show after a form post (`?signup=`). */
export const SIGNUP_STATES = ['sent', 'invalid', 'busy', 'closed', 'error'] as const;
export type SignupState = (typeof SIGNUP_STATES)[number];

export function signupState(raw: unknown): SignupState | undefined {
  return (SIGNUP_STATES as readonly unknown[]).includes(raw) ? (raw as SignupState) : undefined;
}

export const SIGNUP_MESSAGES: Record<SignupState, string> = {
  sent: 'Check your inbox. We sent a link to confirm it is you; the weekly email starts once you click it.',
  invalid: 'That does not look like an email address. Please check it and try again.',
  busy: 'That was a few tries in a row. Please wait a minute and try again.',
  closed: 'The list is full for the moment. Please try again in a few days.',
  error: 'We could not sign you up just now. Nothing was saved. Please try again in a little while.',
};

const MAX_EMAIL = 254;
// One @, something on both sides, a dot in the domain, no spaces. The email service has the last
// word; this only stops an obvious typo from costing it a request.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The address, trimmed, or undefined when it cannot be one. */
export function cleanEmail(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const email = raw.trim();
  return email.length <= MAX_EMAIL && EMAIL_SHAPE.test(email) ? email : undefined;
}

export const BUTTONDOWN_SUBSCRIBERS_URL = 'https://api.buttondown.com/v1/subscribers';
// Buttondown's own error codes for this call (`SubscriberInputValidationErrorCode` in its API
// description, read 2026-12-24). Only the ones named here get an answer of their own; any other
// refusal, with or without a code, is an error the visitor sees and the server logs.
/** The list cannot take anyone (over the plan's size, or under review). */
const CLOSED_CODE = 'newsletter_not_accepting_subscribers';
/** The address is already on the list, or once unsubscribed. The visitor is told nothing different. */
const ALREADY_KNOWN_CODES: ReadonlySet<string> = new Set([
  'email_already_exists',
  'subscriber_already_exists',
  'subscriber_suppressed',
]);
const INVALID_CODES: ReadonlySet<string> = new Set(['email_invalid', 'email_empty']);
const TIMEOUT_MS = 5000;

export interface SubscribeOptions {
  apiKey: string;
  /** The visitor's IP as the edge saw it. Handed on so the email service can screen out automated sign-ups. */
  ip?: string;
  fetchImpl?: typeof fetch;
}

export interface SubscribeOutcome {
  state: Exclude<SignupState, 'busy'>;
  /** True only for a 2xx from the email service. Anything else belongs in the server log, whatever the visitor is told. */
  accepted: boolean;
  /** For the server log: the HTTP status and the service's own error code. Never the address. */
  status?: number;
  code?: string;
}

/**
 * Asks Buttondown to add an address. The service sends its own confirmation email (double opt-in is
 * its default), so `sent` means "a confirmation is on its way", never "subscribed".
 *
 * An address that is already on the list, or that once unsubscribed, also answers `sent`: the page
 * must not tell a stranger whether someone else's address is subscribed. That holds for the codes
 * the service names for those two cases and for nothing else: an unexplained refusal is an `error`,
 * so a broken sign-up cannot look like a working one.
 */
export async function subscribe(email: string, { apiKey, ip, fetchImpl = fetch }: SubscribeOptions): Promise<SubscribeOutcome> {
  let response: Response;
  try {
    response = await fetchImpl(BUTTONDOWN_SUBSCRIBERS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Token ${apiKey}`,
        'content-type': 'application/json',
        // An address already on the list is left as it is, not overwritten and not an error.
        'X-Buttondown-Collision-Behavior': 'add',
      },
      body: JSON.stringify({ email_address: email, ...(ip && ip !== 'unknown' ? { ip_address: ip } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { state: 'error', accepted: false };
  }
  if (response.ok) return { state: 'sent', accepted: true, status: response.status };
  const code = await response
    .json()
    .then((body: unknown) => (body && typeof body === 'object' && 'code' in body ? String(body.code) : undefined))
    .catch(() => undefined);
  const refused = (state: SubscribeOutcome['state']): SubscribeOutcome => ({
    state,
    accepted: false,
    status: response.status,
    ...(code === undefined ? {} : { code }),
  });
  if (code === CLOSED_CODE) return refused('closed');
  if (code !== undefined && INVALID_CODES.has(code)) return refused('invalid');
  if (code !== undefined && ALREADY_KNOWN_CODES.has(code)) return refused('sent');
  return refused('error');
}
