# Growth strategy changelog archive

Changelog lines rotated out of `docs/strategy/growth-strategy.md` once they are more than
8 weeks old. Written only by `rotateChangelog` in
`scripts/marjorie/lib/strategy-doc.mjs`, which `strategy-doc.mjs open-pr` runs on every
strategy rewrite — nobody edits this file by hand.

Append-only, exactly like the live section: a line that leaves the strategy file arrives
here unchanged and is never edited or removed. `validateStrategy` treats the two files as
one history and refuses a rewrite that loses a line from both (#6893).

- 2026-10-01 — First version, written from `docs/vision.md`, the growth plan, the social strategy, the plan for the week of 2026-10-05 ([#4674](https://github.com/JW-Incorporated/swift2/issues/4674)) and the owner's directions; why: the owner could not see the strategy or where to challenge it.
- 2026-10-01 — Weekly-review rewrite the same day: refreshed "where we are" with the owner's rejection data (6 of 10 verdicts, all photo re-use) and the resumed drafting ([#4704](https://github.com/JW-Incorporated/swift2/pull/4704)) — why: the morning version predated the restart.
- 2026-10-01 — Bet 1 now names its measurement gap: per-campaign site visits cannot be collected on the current Vercel plan (HTTP 402), no-spend fix filed as [#4719](https://github.com/JW-Incorporated/swift2/issues/4719) — why: a bet whose proof metric cannot be read can never be judged.
- 2026-10-01 — Photo work redirected from credits to volume, and "chasing real names for uncredited photos" added to What we stopped — why: the owner's 2026-10-01 ruling (guardrails row 2) made the credit chase obsolete.
- 2026-10-01 — Bet 2 reshaped around the awareness image-reply lane (10+ Reddit/Facebook threads a day with a site picture, no link) and its three metrics added — why: the owner's 2026-10-01 direction (a direct instruction, recorded here by Claude, not through Marjorie's chat path).
- 2026-10-01 — Instagram target kept at 150 by 2026-10-31 but flagged as a stretch from a base of 4, with a named decision point next Sunday — why: the prior 50-by-09-30 milestone was missed with the posting engine down; one week of the rebuilt engine decides whether the date moves.
- 2026-10-11 — Owner direction added; the sections it touches are rewritten by Fable the same day or at the next weekly review, and every later rewrite must honour it.
- 2026-10-11 — Content strategy and bet 4 rewritten for the 2026-10-11 owner direction: an official Taylor video drop gets a videos entry and the moment embed the same day it lands, topping the newest-first feed; photo-only coverage of a drop is now a logged miss, added to What we stopped; on Instagram/X the drop still ships image-plus-text per guardrail 5 — why: same-day steer rewrite (direction recorded by [#5509](https://github.com/JW-Incorporated/swift2/pull/5509)).
- 2026-10-11 — Bet 1 and the hard-limits bullet updated to guardrail 1 as amended 2026-10-09 (Tree clears his own IG/X drafts with a signed tree-auto stamp; the owner's ✅ is a fallback, not required) — why: the file misstated the guardrail document that outranks it.
- 2026-10-11 — Weekly review rewrite: "where we are" refreshed (42 visitors vs 29, 2 posts shipped, the first 12 social-tagged pageviews ever measured); bet 1's "Now" moved from the approval rebuild to the live blocker — the weekly-plan routine dying on its turn ceiling ([#5470](https://github.com/JW-Incorporated/swift2/issues/5470)) with the calendar expired — and records the fixed dispatch token ([#5521](https://github.com/JW-Incorporated/swift2/pull/5521)) and the two stranded drafts — why: the week's evidence.
- 2026-10-11 — Instagram 150 target moved from 2026-10-31 to 2026-11-30; 500 by 2026-12-31 kept but flagged at risk — why: the base is 4 and the posting engine was live only days of October; the 10-31 date carried a named decision point for exactly this Sunday, and the decision is to move it.
- 2026-10-11 — Bet 2's lane metrics got their first measured week (5.6 delivered/day against the 10+ target, 0 of 39 owner-posted, "what is that?" replies unreported) — why: the lane's bottleneck is now the owner's posting hands, not Tree's delivery, and the file should say so plainly.
- 2026-10-11 — Tree's two strategy corrections kept by this review: one paired beat per thread window ([#5465](https://github.com/JW-Incorporated/swift2/pull/5465)) and one-beat-a-day with the no-parking rule plus three per-post quality gates ([#5168](https://github.com/JW-Incorporated/swift2/pull/5168)); the no-parking rule added to What we stopped — why: both are evidence-backed fixes to an over-subscribed plan and a staleness trap, not taste drift.
