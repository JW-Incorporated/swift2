// TEMPLATE for the CONTENT track (Joey). Copy this to `<era-slug>.mjs` (e.g.
// `lover.mjs`) and fill in real dated items for that era. Files starting with
// "_" are ignored by the seed runner, so this template is never seeded.
//
// Rules (enforced by DB CHECK constraints):
//   - snippet: a short preview, NOT a full article body (≤400 chars).
//   - moment.context: extended context, still not a rehosted body (≤2000).
//   - all image URLs are HOTLINKS to the source — never rehosted.
//   - category is one of: sighting | fashion | relationship | tour | business | music | release
//   - a `release` or `tour` story with a day must agree with the date ledger: the build stops when one sits a
//     day or two from the release or show it names (scripts/lib/on-this-day-guard.mjs). Fix the wrong date, or if
//     it really is another event, list it in supabase/seed/releases/_on-this-day-exceptions.mjs with the reason.
//
// Then run:  npm run db:seed:content
export default {
  eraSlug: 'lover',
  items: [
    {
      year: 2019,
      month: 8,
      // day (OPTIONAL, 1-31): add when the exact date is documented, for a
      // real "August 26, 2019" label instead of just "August 2019". Most
      // items are still month-only — omit rather than guess a day.
      // day: 26,
      // publishedOn: the day this goes live on the site (today, UTC), NOT the
      // event date. Drives the homepage's "Updated … · N new this week".
      // validate:content requires it for events from 2026-12-16 on.
      // publishedOn: '2026-12-16',
      // coveredBy (OPTIONAL): the slug of another moment that tells the same
      // story. This one then has no /story/ page of its own: its address goes
      // to that story's page, which prints it in full under "More from this
      // story". It stays its own card in the reader. An editor's call, for
      // two write-ups of one event; leave it out when in doubt.
      // coveredBy: 'the-other-moments-slug',
      category: 'fashion',
      // significance (OPTIONAL): 'defining' | 'notable' | omit (routine, the
      // default). An explicit judgment call, not inferred from how many
      // photos/sources you happen to have — see docs/content-ops/depth-
      // rubric.md "Significance" and docs/decisions.md 2026-07-18. 'defining'
      // always renders full-bleed hero and expects materially deeper content
      // (see the rubric); reserve it for genuinely life-defining events (a
      // wedding, an album release, a major breakup) — most items, including
      // most Active-tier ones, have no significance set at all.
      // significance: 'defining',
      // photosReviewed (OPTIONAL): a note only — it waives NOTHING. Every
      // published moment needs an authored photo, thumbnail, YouTube video, or
      // Instagram embed (validate:content fails otherwise, and so does
      // content.top-of-feed-photo). No verifiable image means do not ship the
      // item. Use the field only to record which safe connected visual you
      // chose when the obvious one raised a privacy problem.
      // slug: this story's permanent public name: its page address, and the key
      // other systems hold for it. Lower-case words joined by single dashes,
      // unique across every era. Once it is on main it never changes with the
      // headline; to rename a story, change the slug and run
      // `npm run stamp:moments`, which keeps the old name working. Leave it
      // out and the stamper writes one from the headline.
      slug: 'lover-butterfly-jumpsuit-vmas',
      title: 'Butterfly jumpsuit at the VMAs',
      snippet: 'One-line preview of the look — a hook, not the article.',
      // TODO: No verifiable source exists for this placeholder record as-is.
      // Replace with a real source URL before converting to production seed data.
      sourceUrl: 'https://www.taylorswift.com',
      thumbnailUrl: null, // hotlink only; null if none
      // confidence (OPTIONAL): one of the 8 shared levels (official |
      // confirmed_interview | reputable_reporting | strong_fan_consensus |
      // plausible | clowning | disproven | joke_meme). Omit for a confirmed
      // fact (the default — no label). Anything below the confirmed tier
      // renders an UNMISSABLE "Rumor — unconfirmed" / "Reported — not
      // confirmed" banner naming the first source's outlet — use it when a
      // whole item rests on reporting nobody official has confirmed.
      // On a sub-confirmed item, the FIRST moment.sources entry must be the
      // outlet that reported the claim (never an image-credit/license
      // source) — the banner attributes to it by position.
      // confidence: 'reputable_reporting',
      // Optional Tier 1 detail shown when a user taps into this item:
      moment: {
        context: 'A few sentences of editorial context — still metadata, not a copied article.',
        sources: [{ outlet: 'TBD', url: 'https://www.taylorswift.com' }],
        // A photo may carry `caption` and `kind`. `kind: 'reference'` marks a stand-in (an earlier
        // year, a file photo): the reader labels it "For reference" and it is never the moment's real
        // photo, also when the same picture is the row's `thumbnailUrl`.
        photos: [{ url: 'https://www.taylorswift.com', credit: 'Getty Images' }],
        // products (OPTIONAL, fashion moments): the exact garments worn, each
        // pointing at the retailer's own product-detail page. HARD RULES
        // (docs/decisions.md 2026-07-19): url is the DIRECT https product
        // page — never a search/category page, never guessed; verify it
        // resolves (HTTP 200) before committing. retailer is a bare lowercase
        // hostname (the future affiliate-routing key). Verified sold-out
        // items get inStock: false (rendered dimmed + labeled) — omit
        // inStock when purchasable. price is the display string, optional.
        // products: [
        //   {
        //     brand: 'Polo Ralph Lauren',
        //     item: 'Striped Silk-Blend Day Dress',
        //     retailer: 'ralphlauren.com',
        //     url: 'https://www.ralphlauren.com/...exact-product-page',
        //     price: '$319.99',
        //     inStock: false,
        // rumors (OPTIONAL): attributed, dated press claims about this moment
        // that are NOT confirmed — they render in a visually distinct
        // "What's rumored" section, never woven into the confirmed narrative.
        // Every field except `note` is REQUIRED (the generator drops an
        // unattributed/undated entry; the validator makes that a hard error).
        // status: unconfirmed | partially_confirmed | confirmed | debunked —
        // keep resolved rumors on record with an honest status instead of
        // deleting them. NEVER fabricate; label estimates as estimates.
        // HARD BAN (2026-07-04 brief, same as theories): NO speculation
        // about sexuality, family, or identity — ever. A rumor entry is an
        // outlet-reported claim about a PUBLIC event/topic, in our words,
        // never the app's own speculation about someone's private life.
        // rumors: [
        //   {
        //     claim: 'What was reported, in our words, framed as a report (<=400).',
        //     reportedBy: 'Example Mag',
        //     reportedOn: '2026-07-02',
        //     status: 'unconfirmed',
        //     url: 'https://www.taylorswift.com',
        //     note: 'Optional context — an estimate caveat, what debunked it (<=400).',
        //   },
        // ],
      },
    },
  ],
};
