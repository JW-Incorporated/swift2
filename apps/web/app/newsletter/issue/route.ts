import { newsletterOn } from '@/lib/longlive/newsletter';
import { parseWeek, weeklyDigest } from '@/lib/longlive/weekly-digest';
import { digestEmail } from '@/lib/longlive/weekly-digest-email';

// One issue of the weekly email, as data: `{ week, subject, body, sendable }`,
// the body in Markdown (docs/specs/2026-12-24-audience.md §4). The weekly
// sender (§7 of the spec, not built yet) reads this and hands it to the email
// service, so the email and the sign-up page's preview are written from one
// model. `?week=YYYY-MM-DD` names the issue's Monday; without it, the week
// the server's clock is in. Public vault data only; off (404) with the
// newsletter.
export const dynamic = 'force-dynamic';

export function GET(req: Request): Response {
  if (!newsletterOn()) return new Response('Not found', { status: 404 });
  const asked = new URL(req.url).searchParams.get('week');
  const monday = asked === null ? new Date() : parseWeek(asked);
  if (!monday) return Response.json({ error: 'week must be the YYYY-MM-DD of a Monday' }, { status: 400 });
  return Response.json(digestEmail(weeklyDigest(monday)), {
    headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' },
  });
}
