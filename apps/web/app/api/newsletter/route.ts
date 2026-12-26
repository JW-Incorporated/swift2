import { trustedClientIp } from '../../../lib/longlive/client-ip';
import {
  NEWSLETTER_KEY,
  NEWSLETTER_PATH,
  cleanEmail,
  newsletterOn,
  subscribe,
  type SignupState,
} from '../../../lib/longlive/newsletter';
import { isHoneypotTripped, makeRateLimiter } from '../../../lib/longlive/rate-limit';

// The email sign-up form posts here (docs/specs/2026-12-24-audience.md §5). A
// plain HTML form on our own origin, so it works with JavaScript off and the
// site's `form-action 'self'` rule stays as it is. The address is handed to
// Buttondown and dropped: nothing is stored here and it is never logged.
//
// Off (404) unless `newsletterOn()`. Every answer to a form post is a 303 back
// to the sign-up page with one of five states in the query, never the address.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Best-effort, per instance (see `rate-limit.ts`): three tries a minute from one address is a
// person correcting a typo; more is a script. Buttondown's own firewall is the real floor.
const limiter = makeRateLimiter({ windowMs: 60_000, max: 3, sweepIntervalMs: 5 * 60_000 });

const back = (req: Request, state: SignupState) =>
  new Response(null, {
    status: 303,
    headers: { Location: new URL(`${NEWSLETTER_PATH}?signup=${state}#signup`, req.url).toString() },
  });

/** A form on another site must not be able to sign people up through ours. */
function crossSite(req: Request): boolean {
  if (req.headers.get('sec-fetch-site') === 'cross-site') return true;
  const origin = req.headers.get('origin');
  return origin !== null && origin !== new URL(req.url).origin;
}

export async function POST(req: Request): Promise<Response> {
  if (!newsletterOn()) return new Response('Not found', { status: 404 });
  if (crossSite(req)) return new Response('Forbidden', { status: 403 });

  const form = await req.formData().catch(() => null);
  if (!form) return back(req, 'invalid');

  // Honeypot: a hidden field only a script fills. Answer as if it worked, send nothing.
  if (isHoneypotTripped(form.get('website'))) return back(req, 'sent');

  const email = cleanEmail(form.get('email'));
  if (!email) return back(req, 'invalid');

  const ip = trustedClientIp(req);
  if (limiter.isLimited(ip)) return back(req, 'busy');

  const outcome = await subscribe(email, { apiKey: process.env[NEWSLETTER_KEY] as string, ip });
  // Every answer from the email service that is not a 2xx is logged, including the ones the
  // visitor is shown as `sent`: status and the service's code only, never the address.
  if (!outcome.accepted) {
    console.warn(`newsletter: sign-up ${outcome.state} (status ${outcome.status ?? 'none'}, code ${outcome.code ?? 'none'})`);
  }
  return back(req, outcome.state);
}
