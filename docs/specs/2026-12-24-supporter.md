# The supporter page (`/supporters`), built and switched off

Owner instruction, 2026-12-24: "find a way to do something that might make us money in the
future". Lane: a way for fans to support the site, with the vault staying free. Decision record:
`docs/decisions.md` 2026-12-24.

## What it is

One page where a fan can leave a tip, through a payment service's own page. A tip jar: no perks,
no membership.

**It is off.** `/supporters` answers 404 and nothing links to it until two server variables are
set in Vercel:

| Variable | Value | Meaning |
|---|---|---|
| `SUPPORTER_ENABLED` | exactly `true` | The switch. Anything else, or unset, is off. |
| `SUPPORTER_URL` | an https address on a known payment host | Where the button goes. |

Known payment hosts (`PAYMENT_HOSTS`): `ko-fi.com`, `buymeacoffee.com`, `www.buymeacoffee.com`,
`buy.stripe.com`, `donate.stripe.com`. The match is on the exact host. A link that is not https,
names another host, carries a login or a port, or has no page after the host leaves the page
off: a typo must never put a strange link under a "leave a tip" button.

Neither variable is a secret. They are not `NEXT_PUBLIC_` (the page is server HTML and no client
code reads them). An agent sets them only on the owner's explicit instruction, never via
`scripts/ops/set-switch.mjs`: taking money is the owner's decision.

**Legal review is required before go-live** (`docs/decisions.md` 2026-07-08).

## What this change does not do

No account, no payment code, no webhook, no secret, no stored data, no email, no cookie. No
membership, no perk, no list of supporters. Nothing in `packages/ui`, so nothing in the apps.

## What the page says, when on

In the vault's colours, server HTML only, readable with JavaScript off.

1. **Fan-made · not official**, then the title "Keep Long Live free".
2. One paragraph: everything is free and stays free; a tip helps with the running costs.
3. One button: "Leave a tip on Ko-fi" (the service's name comes from the link's host). Under it:
   adults only.
4. **What a tip does:** made by fans; not run, endorsed or paid for by Taylor Swift or anyone who
   works with her; no money reaches her or her team; it goes towards hosting, the domain and the
   checking of stories.
5. **What stays true** (`PROMISES`):
   - Everything that is free today stays free. Nothing will be moved behind a payment.
   - A tip buys nothing extra.
   - We never sell her words, her pictures or the news.
   - We will not stop a page or a game to ask.
   - A tip is not a charitable donation and is not tax-deductible.
   - The payment happens on the service's page; we never see card details.
   - A tip made by mistake, or by someone under 18, is refunded on request.
6. A way out that is not a payment: play the daily game, or walk the eras.

The only other mention on the site is one line under the daily game's rules ("Long Live is free
and made by fans. How to help keep it that way."), shown only while the page is on.

## Rules the build holds to

1. **Off means absent.** With the switch off the route is a 404, no page prints its address, and
   the 404 carries no title, description, canonical or `og:url` of this page: its metadata is made
   per request (`generateMetadata`) and is empty while the page is off.
2. **Never found by search.** `noindex, follow`; not in `findableEntries()`; not in the sitemap.
3. **One link out.** The page's own words hold exactly one external link, the payment page, with
   `rel="noopener noreferrer nofollow"`.
4. **A tip, never a donation to give.** The word appears once, in "not a charitable donation".
5. **No lyric, no picture of her, never in her voice, always labelled fan-made.**
6. **No word that ranks fans or sells access:** no "premium", "exclusive", "VIP", "members only".
7. **Website only.** The shared reader and the apps are untouched.

## Acceptance criteria

- [x] With nothing set, `/supporters` is a 404 and the daily game prints no link to it
      (`app/supporters/page.test.tsx`).
- [x] The switch on with a bad link, or a good link with the switch off, is still a 404.
- [x] Switched off, the page's metadata is empty, and the HTML and flight data a real server
      sends for `/supporters` hold none of the page's title, description or address.
- [x] `supporterOffer` accepts each known host and refuses http, look-alike hosts, sub-domains,
      logins, ports, a bare host and a host that is not on the list
      (`lib/longlive/supporter.test.ts`).
- [x] Switched on, the page renders the button with the service's name, the fan-made and
      not-official wording, and every promise.
- [x] The page is `noindex` and is in neither the sitemap nor the findable list.
- [x] Every page route states its own address (`app/page-metadata.test.ts` lists `/supporters`,
      switched on).
- [x] Renders at 390 px and 1280 px, switched on; switched off it is the site's 404 page.

## Files

| File | What |
|---|---|
| `apps/web/lib/longlive/supporter.ts` (+ test) | The switch: `supporterOffer()`, `PAYMENT_HOSTS`, `SUPPORTER_PATH`. |
| `apps/web/app/supporters/page.tsx` (+ `page.test.tsx`) | The route: 404 and empty metadata when off. |
| `apps/web/components/supporter/SupporterPage.tsx` | The page body, `PROMISES`, and `SupporterInvite` (the one line under the daily game). |
| `apps/web/components/daily/DailyGamePage.tsx` | Mounts `SupporterInvite`. |
| `apps/web/app/page-metadata.test.ts` | The new route in the table of pages. |

## Going live

The owner decides whether and when. Before the switch is set:

1. **Legal review** of the page, recorded in `docs/decisions.md`, with any wording it asks for
   applied to `SupporterPage.tsx`.
2. **Privacy policy.** In `packages/ui/src/reader/legal/lib/legal-privacy-b.ts`, under "Third
   parties involved in running the site", add: "Tips. If you leave a tip, you pay on the payment
   service's own page, under its privacy policy. We never receive your card details. The service
   tells us that a tip arrived, with the details you entered there." Name the service, check the
   wording against what is true on the day, and run `npm run privacy:mobile-doc` if the data
   inventory changes.
3. **Terms.** One line in `legal-terms.ts`: tips are voluntary, buy nothing extra, and are
   refunded on request.
4. **The variables**, set on the owner's explicit instruction, then a redeploy.

## Later

Anything beyond a tip jar is its own spec and its own owner decision. The first promise above
limits it: nothing that is free then may become paid.
