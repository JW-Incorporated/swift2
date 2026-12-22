# Long Live — social operating strategy

**Version 1 — 2026-08-11; ownership revised 2026-10-01. Owner: Tree
(`docs/agents/tree.md`), the standing social-media manager, for execution and
format; Marjorie owns the growth goals. The founder-owned limits are
`docs/social/guardrails.md` and nothing else — everything in this file is
Tree's to change, by PR with a written reason and evidence.**

This file **supersedes `docs/marketing/growth-plan.md` §4-6 as the posting
strategy.** Growth-plan keeps everything else and stays live: §0 mental model,
§1-3 accounts/handles/profile kit, §7 Reddit + Tumblr etiquette, §8 site↔social
integration + UTM, §9 founder-action table. Where the two disagree about *what
to post and when*, this file wins.

Who does what, in one line each:

- **Tree** plans (this strategy → `social/calendar.md`, one weekly run) and
  drafts what the calendar says into `social/queue/` (a second, daily run).
- **`social-poster.yml`** ships it every 30 min, once a signed stamp is on it — since 2026-10-09 (owner decision) Tree mints it for IG/X by dispatching `social-tree-approve.yml`, with no per-post ✅. Reddit and Facebook are owner-posted from Tree's paste-ready cards.
- **Tree's charter** (`docs/agents/tree.md`) owns listening, metrics,
  and the six hard rails — including the `SOCIAL_FREEZE` crisis stop.

---

## 0. Why this exists — the failure it fixes

Audited 2026-08-11 (Joey, founder-verified):

| Symptom | Cause |
|---|---|
| **12 of the last 14 posts open "did you know…"** | The pillar *name* from growth-plan §4 ("did-you-know track facts") leaked into caption copy, and the drafting prompt said "see `social/posted/*.json` for real shipped examples" — so every run copied the last run. A formula loop with no strategy behind it. |
| **Every IG image is a generic era tile** (`/eras/<id>.png`) | The 2026-08-06 decision told the drafter to source real photos; it kept taking the documented last-resort default because that was less work, and nothing checked. |
| **11 of 12 failed posts are X** | Generic 403s from X rejecting over-length tweets on this non-premium account — all 11 measured 294-373 characters against X's real 280-character *weighted* limit (URLs always count as 23 regardless of actual length). Not duplicate content, corrected 2026-08-11 same day — see §2's "Sibling rule + the X length rule". |
| **Nothing plans ahead** | There was no artifact between "the pillars exist" and "draft something today". Feature launches got no push; the six site threads were never taught; Mood was never promoted. |

Three structural fixes, in priority order:

1. **A calendar exists** (`social/calendar.md`), written a week ahead by an
   agent whose only job is judgment about *what to post*. Drafting stops being
   an act of invention every morning.
2. **Campaigns, not just pillars.** Most posts now belong to an arc with a
   point (launch a feature / teach a thread / show Mood), not a lone fact.
3. **The gates are code.** `scripts/social/check-drafts.mjs` blocks banned
   openers, opener-pattern reuse, sibling-copy similarity, and missing/lazy IG
   media at draft time. A doc instruction is advisory; a check is not. (Same
   lesson as the voice checker, `docs/decisions.md` 2026-07-15 and 2026-08-06.)

---

## 1. Campaign architecture

Seven campaigns (News added 2026-10-01, answering #4676). Every queue item
belongs to exactly one. The names below are
**families** — a prefix that groups metrics — and the `campaign` field on a
queue item is never the bare family:

| Campaign | Family | A real `campaign` value | Share of slots |
|---|---|---|---|
| Feature launch | `launch:<feature-slug>` | `launch:mood-chat:announce` | 0-6 slots per launch, bursty |
| Thread cycle | `thread:<lensId>:<angle>` | `thread:hidden-clues:origin-story:2026-08` | **1 paired beat per thread per month (6/mo)** |
| Blank Spaces relationship timeline | `timeline:love-story:<chapter>` | `timeline:love-story:early-solo-years:2026-09-17` | **1 evening campaign beat every calendar week, permanent minimum** |
| Mood beat | `mood:<format>` | `mood:chip-poll:2026-09` | 2-3 slots per month |
| **News beat** | `news:<event-slug>` | `news:patient-zero-cover-reveal-2026-10-03` | **≥1 reserved day per calendar week; floor ≥3 moments reaching both platforms inside 48h; no weekly post ceiling — one planned + at most one news extra per platform per UTC day, enforced in code (2026-12-15)** |
| Daily heartbeat | `heartbeat:<pillar>` | `heartbeat:on-this-day:red-announcement` | everything left (~60-70%) |
| Human reach | *(no queue item — a GitHub issue)* | — | 0 slots, ~15 min/week of Joey |

**Rule — every `campaign` value is story-unique** (2026-08-12, found the hard
way in issue #2031). The poster's `findPostedDuplicate`
(`scripts/social/lib/queue.mjs`) treats *same platform + same `campaign`* as
proof an item already shipped, and skips it. So a value reused as a thematic
bucket — every on-this-day post filed under `heartbeat:on-this-day`, all four
launch-arc posts under `launch:mood-chat` — means the first post ships and
**every later post in that bucket is silently skipped forever.** Extend the
family with the story: one slug per story, shared only between that story's
IG and X siblings. Metrics still group, because the family is still the
prefix. Note the check reads the **whole** `social/posted/` history, not a
recent window — a value reused a year later still skips, which is why the
angle examples above carry the cycle month.

### (a) Feature launch — the coordinated push

**Trigger.** Any **user-visible ship**: a merged PR that changes what a visitor
can see or do on longlivets.com. Not refactors, not content backfills, not
infra. Tree checks merged PRs since its last run and decides; when it's
borderline, the test is "could a fan notice this without being told?"

**Never tease unshipped work.** The Android app (#1815) is the standing example
— it is not shipped, so it does not exist on social until it is in a store.

**The arc — 4 posts over 8 days** (a 5th optional at +14):

A launch arc is the one place where the subject genuinely *is* a product
surface, so an **Instagram** `site-screen` is legitimate here — but §2's ladder
still governs: on Instagram the screenshot rides slide 2 of a carousel behind a
Taylor photo tile, because the grid is what a visiting fan sees. **X
site-screen posts are permanently prohibited**; use a real credited photo,
image or video for the X sibling instead (text-only X is banned).

| Day | Post | Platform | Job | Media |
|---|---|---|---|---|
| 0 | **Announce** | IG + X sibling | One line on what it does. Not "we shipped" — "here's the thing you can now do." | IG: photo tile + the feature mid-use as slide 2. X: the SAME photo as its IG sibling |
| +2 | **A moment it leads to** | IG | One Taylor moment the feature brings a fan to, told the way a fan tells it: the feeling first, then one named or dated detail from that moment's own page. The feature gets one clause and the link does the rest. Never steps, never a tour of the screen (see "Every beat is a Taylor moment" below). | Photo tile + that moment as the feature shows it as slide 2 |
| +4 | **Example output** | IG + X sibling | One real result the feature produced. The proof it's good. | Photo tile + a screenshot of that actual result |
| +8 | **Callback** | X | Tie it to a fan use-case; invite a reply ("what did yours give you?"). | A real photo (image or video required) |
| +14 | *(optional)* **What you did with it** | IG | Only if real replies/DMs exist to quote (with permission). Skip silently otherwise. | Photo tile + the quoted reply as a screenshot |

**Every beat is a Taylor moment (corrected 2026-12-22; lesson L005).** Until
this date the +2 beat was a how-to, briefed as a walk through the screen, step
by step. That beat asked for the one thing the independent judge is calibrated
to refuse: `judge-calibration/social/negatives.jsonl` holds a caption about
what the site does (`neg-product-announcement-decode`) as a negative on
`onVoice`, and the rubric names "brand-announcement tone" as unwanted. So the
arc could not finish, and the record shows it: five of the six
`launch:story-pages` halves drafted 12-17 to 12-19 were scored under 4 for
reading like "the site announcing a feature, not a Swiftie gushing about
Taylor" (PRs #7848, #7850, #7897) and neither the +2 nor the +4 beat posted;
`launch:mood-chat` closed at 1 of 4 and `launch:shop-the-look` at 3 of 4.
The judge is right and its bar does not move, so the brief moved. On every beat
of an arc the subject of the caption is a Taylor moment, and the feature is how
a fan gets to it: one clause at most, then the link. No beat is briefed as
instructions for using the site, and no caption praises the site or its
sourcing. A beat that cannot be written that way is skipped and named in the
calendar ledger. `scripts/social/launch-beat-docs.test.ts` fails the build if
the instructions beat comes back here, in the weekly plan prompt or in the
growth strategy.

**Timing.** Day 0 is the first evening slot ≥24h after the deploy is live on
www.longlivets.com — never before, because the announce screenshot has to be of
the real deployed thing. Two arcs never overlap; a second ship inside a live arc
queues behind it (Tree records the backlog in the calendar ledger).

**Slot cost.** An arc preempts **heartbeat** slots first. It may delay a thread
window by up to 2 days; it never cancels one.

**Withdrawn 2026-12-04 (owner decision, #7433): the ≥2-displaceable-beats floor
no longer exists, so an arc is no longer held back to protect it. The paragraph
below is history. (Added 2026-10-26, Tree.)** The two rules collided
arithmetically, and the collision is provable rather than a matter of taste: a
7-day week owes one thread hero, one Blank Spaces timeline chapter (§1(c)) and
one news reserve (§1(e2)), which leaves four beats; §1(e2) requires **≥2 of
them to stay displaceable** so a major moment has somewhere to land. An arc
taking three of those four (day 0, +2, +4) leaves **one**, and the week is a
planning bug before a single word is drafted. When both cannot fit, **the arc
waits** — a launch arc's eligibility does not expire (the pinch-zoom photo
viewer, #831, has been live since 2026-07-18), whereas a major moment missed by
48h is gone for good. Record the deferral in the calendar ledger with the
fortnight it moves to, so it is a deferral and not the silent 3-of-4 close that
ended `launch:shop-the-look` and the 1-post close that ended
`launch:mood-chat`.

**Currently push-worthy, in order** (Tree works down this list when no new ship
landed): the pinch-zoom photo viewer (#831 — **blocked, see the gate rule
below**), the photos + focal program (#762), shoppable Runway looks, the rumor
tier ("what's confirmed / what's rumored"). `launch:mood-chat` (#1560) closed at
1 of 4 posts and `launch:shop-the-look` at 3 of 4; neither is re-run.

**A day-0 gate must be one the drafting run can clear by itself (added
2026-11-09, Tree).** A launch arc may carry a verification gate on day 0 — it
should, because promoting a surface nobody has looked at is how a broken feature
gets a caption. But the gate has to be satisfiable by the 11:00Z run: fetching
the page and confirming a section renders is a gate; *"open it on a phone and
pinch-zoom a photo"* is not, because no automated run holds a phone. The
`launch:photo-viewer` arc was deferred **four** times under exactly that gate
(10-19, 10-26, 11-02's placement falling back on 11-09), and the fourth deferral
was not the §1(a) arithmetic above — it was a gate with no clearing path, which
produces a fallback every time it is placed. So: **when the only honest check is
a physical-device or human-judgement one, the arc does not go on the calendar at
all.** It stays on this backlog behind a filed `HUMAN-ACTIONS.md` card and
returns the first weekly run after that card closes. Record the card number in
the calendar ledger so the deferral has a named owner rather than a new date.

### (b) Thread of the month — all six threads, every month, a new angle

Joey's framing: *new followers keep arriving and nobody has ever taught them the
six threads.* So the six threads are re-taught **every month**, each with a
**different angle** than last time.

**The month splits into six ~5-day windows**, one thread each, in this fixed
rotation order (most visual first, so the strongest opens each cycle):

| # | Thread | Deep link |
|---|---|---|
| 0 | **The Decode** | `/?lens=hidden-clues` |
| 1 | **The Clue Web** | `/?lens=easter-eggs` |
| 2 | **The Runway** | `/?lens=fashion` |
| 3 | **Blank Spaces** | `/?lens=love-story` |
| 4 | **Taylor's Version** | `/?lens=taylors-version` |
| 5 | **End Game** | `/?lens=the-proposal` |

**Each window gets ONE paired beat** (changed 2026-10-09, Tree — see the
capacity note below): the IG hero and a structurally different X post, never
the IG caption truncated, placed anywhere in the window. The IG hero leads
with a Taylor photo from the era the thread's best item belongs to; the thread
page itself is a product surface, so a `/social/library/` screenshot of it
earns slide 2.

**Why one beat, not two (2026-10-09, Tree).** This rule used to read "2 slots:
one IG (the hero) and one X (a structurally different post)" — two *slots*,
because it was written under the two-beat-a-day grammar where an IG item and
an X item each consumed their own slot. §2's 2026-10-05 correction made one
beat a day the real grammar and **every beat an IG+X pair authored together**,
so a single beat now delivers exactly what this rule asked for: an IG hero
plus a structurally different X sibling. Keeping "2 slots" on top of that
meant each thread asked for two *pairs* a month — four posts to teach one
thread — which nobody decided and which the arithmetic cannot pay for:

> 7 beats a week is the whole budget. The standing reservations are 1 news
> reserve (§1(e2)) + 1 Blank Spaces timeline beat (§1(c)) + 12 thread slots a
> month (~2.8/week) = ~4.8 of 7, before a single Mood beat, launch-arc day or
> heartbeat. Planning the fortnight of 2026-10-09 against the old numbers came
> out at 19 demands for 13 slots. At 6 thread beats a month (~1.4/week) the
> reservations land at ~3.4 of 7 and the rest of the strategy fits.

The six-threads-every-month promise (Joey's framing above) is unchanged and
still the point — all six are still taught every month, each on a new angle.
What changed is that teaching one takes one pair, not two.

**The angle menu** — five angles, so a thread doesn't repeat itself for five
months:

| # | Angle | What the post does |
|---|---|---|
| 0 | `origin-story` | What this thread *is*, and the one moment that made it worth building. |
| 1 | `single-best-item` | One item from the thread, told whole. The thread is the byline, not the subject. |
| 2 | `interactive-challenge` | "Open it and find the one where ___ — reply with what you got." |
| 3 | `behind-the-data` | How many items, how they're sourced, the thing that surprised us while building it. |
| 4 | `quiz-poll` | A question whose answer lives inside the thread. X poll where the platform allows. |

**Which angle, deterministically** (so Tree never re-litigates it and never
repeats):

```
monthNumber = whole months since 2026-08   (Aug 2026 = 0, Sep = 1, …)
threadIndex = the # column above (0-5)
angle       = ANGLES[(monthNumber + threadIndex) % 5]
```

The `+ threadIndex` offset is deliberate: without it every thread in a given
month runs the same angle and the month reads monotonous.

**Partial months don't carry over.** A cycle that starts mid-month runs as many
windows as fit and drops the rest; the next month starts again at The Decode
with its own angle index. (August 2026 starts on the 12th, so it runs Decode →
Clue Web → Runway → Blank Spaces and skips Taylor's Version + End Game.)

**One make-good per month for a hero the engine ate (added 2026-10-19, Tree).**
A thread hero whose window closes **unshipped because the pipeline failed** may
be re-placed on any remaining beat in the **same calendar month**, written in
the calendar as an explicit out-of-window make-good naming the window it
missed. Bounds, so this stays a make-good and not a licence to slide: **at most
one per month**; it takes a `heartbeat:` or `mood:` beat only — never another
thread's hero, never §1(c)'s weekly timeline minimum, never a §1(e2) news
reserve; and if no such beat is free before the month ends, the hero
is **dropped**, exactly as before. The window still governs normal placement —
"dropped rather than slid" remains the rule for a hero that lost its window to
a *planning* choice.

**A hero displaced by a site-fronted moment gets its own make-good, on top of
that one (added 2026-11-09, Tree, answering ask
[#6726](https://github.com/JW-Incorporated/swift2/issues/6726)).** §1(e2)'s
yield order (withdrawn 2026-12-04, #7433) let a confirmed site-fronted moment from the last 48h take a
thread hero's beat (rung 4); no news now takes a hero's beat, so no new make-good of this kind is owed. A hero that yields that way is re-placed on any
remaining `heartbeat:` or `mood:` beat in the same calendar month under the same
bounds as above, and it does **not** spend the one-per-month engine-failure
allowance — losing a slot to real news is the system working, and charging the
month's single make-good for it would make the next pipeline failure
unrecoverable. It is still one make-good per displacement, still same-month,
still dropped if the month runs out of beats, and it is still written in the
calendar as an explicit out-of-window make-good naming the window and the moment
that took it.

**Why.** The drop rule assumed a window closes because the calendar was
over-subscribed, and in that case dropping is right. Twice now it has closed
because nothing could ship at all: The Runway got 0 of 2 slots in September and
its October hero was drafted on time into PR
[#5998](https://github.com/JW-Incorporated/swift2/pull/5998), which has sat red
on an unrelated `build-content` gate ever since; Blank Spaces' October hero was
drafted, **founder-approved on 2026-10-18** (`social/feedback/2026-W42.jsonl`,
`thread:love-story:origin-story:2026-10-hero`) and died on PR
[#6056](https://github.com/JW-Incorporated/swift2/pull/6056) the same way.
Dropping a hero the desk actually delivered, because CI was red, charges a
planning penalty for an engineering failure and quietly breaks the
six-threads-every-month promise this section exists to keep.

### (c) Blank Spaces relationship timeline — weekly, confirmed-only

**Permanent minimum:** reserve at least **one evening campaign beat in
every calendar week** for this series, at §2's slot hour (`22:00Z` since
2026-11-30). It is additional to, and never replaces,
the six-thread monthly rotation; Blank Spaces still receives its own
thread-cycle beat in its normal monthly window. If a launch arc or another campaign already
occupies the preferred evening beat, use the next available slot-hour beat that
week rather than double-booking a slot or adding a separate Facebook item.

**Delivery shape:** each weekly beat is exactly one Instagram post and one
structurally distinct X post with the same story-unique `timeline:love-story:*`
campaign value and `scheduledAt`; Facebook rides the Instagram post
automatically. Never draft or plan a standalone Facebook item.

**Chronology:** begin with Taylor's early solo years, then advance through
publicly confirmed relationship-era material toward Travis. Each beat must stand
alone and point to `/?lens=love-story` with the standard UTM parameters. The
calendar supplies only the chapter and sourcing direction; the Growth drafter
must verify each specific person, relationship, event, date, quote, or other
factual claim against the Vault or reliable public sources before it appears in
copy. Joe Jonas may be covered only as confirmed public relationship history;
rumor-stage relationship-existence claims, countdowns, and speculation remain
banned.

**Media:** Instagram leads with a real cleared Taylor photo relevant to the era.
It may place a Blank Spaces lens screenshot on slide 2 only when the screenshot
shows that lens in actual, visually rich use and satisfies §2's “cool feature
only” rule; never use a generic Long Live card, landing-page image, or plain
article screenshot. X follows the media ladder: a relevant cleared Taylor photo
required (no fitting photo means the beat is deferred); never a site screenshot.

### (d) Mood beat — monthly, starter-chip driven

Mood is the most distinctive thing on the site and the hardest to link to.

**Hard constraints:**

- **The deep link is `/?mode=mood`** (corrected 2026-10-12, Tree — this bullet
  used to read "no deep link exists"). It is real and shipped:
  `packages/experience/src/deepLink.ts`'s `MODE_VALUES` has carried `mood`
  since #2105, which made each whole mode surface its own shareable target,
  and a `/?mode=mood` caption was founder-approved on 2026-09-23. What does
  **not** exist is `/?mood=` — a different, invented parameter, and the thing
  the old wording was really warning about. So: every Mood post lands on
  `/?mode=mood` with the standard UTM tags, like every other lane; "tap Mood
  on longlivets.com" is prose a caption may still use, never a substitute for
  the link.
- **Coverage gap:** evermore, Midnights, TTPD and TLOAS songs are not scored
  yet. Never promise "every song" or name those eras as Mood results. Pick
  chips whose real results come from scored eras, and verify against the actual
  feature before writing the caption.
- The starter chips (`apps/web/lib/longlive/mood-starters.ts`) are **approved
  copy, verbatim** — quote them exactly, never reword: *crying in the car,
  cinematically · 3am and the group chat's asleep · plotting something in a ball
  gown · feral about a bridge · cardigan weather · driving out of a small town
  for good · romanticizing a Tuesday · someone said "we need to talk" ·
  winning, quietly · unhinged in the best way*.

**Formats** (2-3 slots in one week, once a month; rotate formats month to month):

| Format | Family | Shape |
|---|---|---|
| Chip poll | `mood:chip-poll` | X: three chips, "which one is you today", answer by tapping Mood. A real photo or video is required (text-only X is banned). |
| What it gave me | `mood:result` | IG: one chip in the caption, a Taylor photo from the era those songs come from as the tile, the **real** returned songs as slide 2. The strongest format — it proves the thing works. |
| Chip of the week | `mood:chip-spotlight` | IG: the chip lives in the **caption**, not in the image — a Taylor photo carries the tile (match the era to the chip's mood). Caption is the fan-recognition beat ("feral about a bridge" is the deepest cut in the set and the one that says *we know you*). Rewritten 2026-08-12: this format used to be a designed typography card, and §2 retired cards from the feed. |

**When a feature-launch arc is about Mood, that month's beat is absorbed into
the arc.** Don't run both — it doubles Mood to 8 slots in a month and the grid
reads like an ad.

### (e) Daily heartbeat — the everyday posts, with hook craft

The five pillars survive. What changes is how the copy opens.

| Pillar | `campaign` | Source | Link |
|---|---|---|---|
| On this day | `heartbeat:on-this-day` | any Vault moment dated today | `/?item=<momentId>` |
| Era deep cut | `heartbeat:era-deep-cut` | Era Secrets, month items | `/era/<eraId>` |
| Track fact | `heartbeat:track-fact` | track dossiers | `/story/<slug>` or `/era/<eraId>` |
| Symbol thread | `heartbeat:symbol-thread` | Invisible Strings motif atlas | `/?lens=easter-eggs` |
| Product peek | `heartbeat:product-peek` | the site itself | the surface being shown |
| Recent site moment | `heartbeat:site-moment` | any moment the site fronted in the last 14 days that no post covers — fan, fashion, beauty, business, not only news-shaped ones | `/?item=<momentId>` |

**Rule 0 — on a discretionary beat, the site's recent moments come before
evergreen deep cuts (added 2026-11-30, Tree, answering Marjorie's ask
[#7230](https://github.com/JW-Incorporated/swift2/issues/7230)).** A
*discretionary* beat is one whose subject this desk picks: a `heartbeat:` beat
and a news reserve's named fallback. Structural beats are untouched — a thread
hero, a timeline chapter, a launch arc day and the monthly mood beat keep their
days, because they are rotation commitments and not a subject choice.

On a discretionary beat the subject is chosen in this order:

1. **An open moment the site fronted in the last 14 days** that no shipped or
   queued post covers — minted `heartbeat:site-moment:<slug>:<date>`,
   `utm_campaign = heartbeat`. Newest first.
2. **An evergreen era deep cut**, and **at most one per calendar week**.

**Why this is a real gap and not a preference.** §1(e2) already puts a confirmed
48h event ahead of everything, and the drafter's own input summary already says
"use these first" about the `new-on-site` sheet. Neither reaches the moments in
question, because **a manicure, a lip colour or a fan's evidence board is not an
event**: it has no 48h news window and no outlet confirming it as settled fact,
so it can never clear the news gates, and the only route it has left is being
*named as a subject* — which is this desk's job on Monday, not the drafter's at
11:00Z. The week to 2026-11-30 is the evidence. Marjorie counted **0 of 8 open
site moments** reaching Instagram or X (burgundy manicure, Cinnamon Latte lips,
Keltie Knight, the Paley evidence board). My own count off `social/posted/` for
11-19 → 11-29 agrees and sharpens it: of 11 pairs shipped, **three were
`heartbeat:era-deep-cut:`** — `f1-2016-only-concert` (11-19) and
`i-dont-wanna-live-forever-zayn` (11-29), both a decade old, and
`travis-new-heights-invite` (11-25), which **was** a recent site moment wearing a
deep-cut label. So the calendar named evergreen subjects on the discretionary
beats and the drafter drafted them exactly as written, which is what it is told
to do. The fix belongs in the subject list, which is why it is written here.

**The label matters as much as the order.** A recent moment drafted as
`heartbeat:era-deep-cut:` (11-25's case) is invisible to the audit that would
catch this recurring — the weekly scorecard can only count what the campaign
value says. `heartbeat:site-moment:` is a non-themed heartbeat subfamily, so it
needs no `photoEra` and the photo pre-compute picks as usual
(`lib/queue-schema.mjs`'s `THEMED_CAMPAIGN_PREFIXES`).

**Known limit, stated so no run mistakes this rule for a guarantee (narrowed
2026-12-21, issue
[#7233](https://github.com/JW-Incorporated/swift2/issues/7233)).**
`scripts/social/new-on-site.mjs` no longer drops a media-less row: a `fashion`
or `sighting` moment new in the window reaches the sheet with `media: null` and
`mediaKind: null`, and the daily photo pre-compute picks that beat's image the
way it does for any heartbeat (`NO_MEDIA_CATEGORIES` in that script). The
top-level `media` list still carries real refs only, and the video renderer
skips a `mediaKind: null` row, which has no lead image.

**The residual that change does NOT close, and it is the binding one.**
`validate-content` requires **every** published moment in
`supabase/seed/content/**` to carry an authored photo, thumbnail, YouTube video
or Instagram embed (`scripts/lib/moment-media-gate.mjs`
`momentMediaErrors`/`mediaCorpusErrors`), so a media-less moment cannot be
merged into the seed at all — as of 2026-12-21 the corpus holds zero of them.
A manicure or a lip colour therefore still misses the sheet, but because it is
never **its own row** (the burgundy manicure and Cinnamon Latte lips exist only
as *sources* inside other moments), not because the sheet filters it out. That
upstream gap is filed separately; until it closes, Rule 0 ranks what the sheets
carry and the ask covers the rest.

**Rule 0a — a style or screen moment inside 48h is first in rank 1 (added
2026-12-07, Tree, answering Marjorie's ask
[#7510](https://github.com/JW-Incorporated/swift2/issues/7510)).** Inside rank 1
above, "newest first" gets one exception, and it is the only subject class on a
discretionary beat with a decay clock: **a dated public appearance and the look
she wore to it (red carpet, gala, premiere, arrival — the dress, the colour, the
hair, the manicure), and a televised or long-form interview (TV, radio,
podcast)** come first while they are inside 48h of the appearance. Everything
else in rank 1 keeps its newest-first order and loses nothing by waiting a day;
these two do. §1(e2) now also makes them news-grade, so on a *reserve* day they
can take the day as `news:` outright — this rule is the discretionary-beat half
of the same change, and both halves are there because a look is talked about in
hours, not in weeks.

**What every weekly run owes this rule.** The open-site-moment list in each
plan's ledger **breaks out style & screen moments separately, with the date of
the appearance**, even when the `new-on-site` sheet does not carry them (it
mostly cannot — see the known limit above, and §1(e2)'s residual). Naming them as subjects on Monday is
the only route they have that needs no script change, and an unnamed moment is
one this desk silently chose not to post.

**Rule 1 — pillar names are internal.** "Did you know", "fun fact", "era deep
cut" are *filenames for us*, never words in a caption. The entire current
failure is a pillar name that escaped into 12 captions.

**Rule 2 — banned openers** (hard-blocked by `check-drafts.mjs`, from the list in
`social/strategy-params.json` `openers.bannedOpeners`):

> did you know · fun fact · here's a fact · ever wonder · let's talk about ·
> imagine · picture this · in a world · buckle up · spoiler · PSA · story time ·
> a thread 🧵 · we need to talk about · **okay** · **ok**

**Two corrections to this rule, 2026-11-02 (Tree, week-of-11-02 plan).**

*The list above was not actually enforced.* It has said "hard-blocked by
`check-drafts.mjs`" since 2026-08-11, but `social/strategy-params.json` — the
file the checker reads — carried only `did you know`, so **13 of the 14 openers
were published as gates and blocked nothing.** The params file now carries the
whole list. (`a thread 🧵` is stored as `a thread`: the matcher anchors
`^<phrase>\b` and a `\b` immediately after an emoji never matches, so the
emoji form could never have fired.)

*`okay` and `ok` are added, and this is a real finding, not tidying.* **4 of the
22 items posted 2026-10-20 → 2026-11-01 opened on one** — 10-21 IG *"okay i
tapped…"*, 10-26 IG *"okay END GAME fans…"*, 10-30 X *"ok swifties…"*, 10-31 IG
*"okay folklore track 3…"* — while all 22 cleared Rule 3's 6-word reuse gate,
because that gate cannot see a shared *first* word when words 2-6 differ. The
week-of-10-26 calendar put the shape off the menu in prose and it shipped twice
anyway. This is the 2026-08-11 "did you know" finding recurring under a new
word, and prose directions did not hold it: 1 in 5 posts opening on the same
filler word is a formula, and a formula-opener gate that cannot see the formula
forming is not a gate. The ban is prefix-anchored, so only a body literally
opening on `okay`/`ok` fails — `okay` mid-sentence is untouched, and the warm,
chatty register those captions were reaching for is available in every other
hook shape on Rule 5's menu.

**Rule 3 — no opener-pattern reuse within 14 days.** The checker normalizes the
first five words of every draft and compares against the last 14 days of
`social/posted/` + `social/queue/`. Tree also keeps the human-readable list in
the calendar ledger so the drafter can see the trap before it walks into it.

**Rule 4 — the specificity test.** *Would a fan know what this post is about
from the image and the first line alone?* If the first line works equally well
above any of six other posts, it is not a hook. Rewrite.

**Rule 5 — the feeling opens, the detail follows; rotate the detail's shape.**

**Rewritten 2026-11-16 (Tree). What it said before was eight fact-first opener
shapes, and it contradicted §Voice for three months.** §Voice has said since
2026-08-25: *"Every caption is first-person fan reaction first, fact second: lead
with the feeling… If a caption could be read aloud by a documentary narrator
without sounding wrong, it's in the old voice — rewrite it."* The menu below used
to be presented as a menu of **openers** — the date, the number, a sourced quote
— every one of which is a fact, not a feeling. Each calendar beat then printed
Rule 5 as its own per-beat instruction (*"Hook direction: the number, or the
contradiction"*), so a drafter obeying its beat could not obey §Voice. The more
specific, more local instruction won, every time.

Nothing graded voice, so the contradiction was free. On 2026-11-08 an independent
Opus judge went live on every draft (`docs/decisions.md`, "Shared voice system")
with a hard floor of 4 on `onVoice`, and the lane went dark inside 48 hours:
**2 of 20 captions cleared the gate between 11-09 and 11-15 — `onVoice` below 4
on 15 of 20, `notEmbarrassed` on 14 of 20** — and the judge's reasons are one
reason restated: *"the middle reads like a news recap of what she said"*, *"it
turns into a documentary narrator recapping what Jack said"*, *"most of it sounds
like a narrator retelling Jack's story"*. Six draft PRs died of it (#6766,
#6804, #6839, #6815, #6848, #6872) and the account shipped **nothing from
2026-11-10 to 2026-11-16**, 2 posts against the previous week's 12, 0 reach, X −1
follower. The judge was calibrated correctly against §Voice; this rule was not.

**So, in two parts:**

**(a) The first sentence is the feeling, and only the feeling.** It carries a
first-person fan reaction and **contains no date, no number, no quoted lyric or
song title, no outlet name, and no sourced claim.** If the opening sentence would
survive unchanged above a different post about a different subject, it is generic
gush and fails Rule 4 instead — the feeling has to be about *this* thing. A
caption whose first sentence states a fact scores `onVoice` 3 at best, which is a
dark day, because `check-drafts.mjs` requires 4.

**(b) Rule 5's menu is the shape of the DETAIL — the caption's second beat, never
its first.** A menu, not a formula; never the same shape two days running on the
same platform:

- **The date** — "august 13, 2013:" then the thing.
- **The number** — "31 songs. two hours. one 2am post."
- **The contradiction** — the fact that shouldn't be true.
- **Direct address** — "you've scrolled past this one a hundred times."
- **The artifact** — what the image *is*.
- **The real quote** — a sourced quote, attributed after.
- **The honest question** — one we'd actually like answered, not rhetorical.
- **The challenge** — "find it in ten seconds."

*Direct address and the honest question are the two that can legitimately come
first, because neither is a fact — but both still have to carry a feeling to
clear `onVoice`, and "you've scrolled past this one a hundred times" on its own
is a narrator's line, not a fan's.*

**Every calendar beat is therefore briefed in two lines, not one:** a **Feel
first** line naming the emotion the opening sentence must carry, and a **Then the
detail** line for the sourced fact and its Rule 5 shape. A beat that names only a
subject and a hook shape is an incomplete brief, and the drafter should say so
rather than guess.

*Reversal:* restore the single opener menu above and drop the two-line beat
shape. The test is the judge's own numbers — if beats briefed feeling-first still
score `onVoice` 3 across a fortnight, this rewrite is wrong and the next move is
a Fable taste ruling on the rubric's anchors, not another prose instruction.
Measured by the 2026-11-30 run as pairs posted 11-17 → 11-29 out of 13 available
beats.

**Rule 6 — always land somewhere.** Every post in every lane carries a deep link
(era / item / lens) with the UTM tags from growth-plan §8 — widened from
heartbeat-only to all lanes on 2026-10-05, see §2's three criteria. There is no
bare-domain carve-out: Mood lands on `/?mode=mood` (§1(d), corrected
2026-10-12), so every lane has a link and a bare "longlivets.com" is never one.

**Rule 6a — `utm_campaign` is the campaign family, copied verbatim: the text
before the first `:` in the item's own `campaign`, and nothing else** (added
2026-11-01, answering Marjorie's ask
[#6521](https://github.com/JW-Incorporated/swift2/issues/6521); evidence below).
The link is `?utm_source=<platform>&utm_medium=social&utm_campaign=<family>`,
where `<family>` is the *first* segment of the story-unique campaign value — so
`heartbeat:era-deep-cut:richard-marx-passed-on-writing:2026-11-01` is tagged
`heartbeat`, and `timeline:love-story:fearless-solo-2008:2026-10-22` is tagged
`timeline`. **Never the sub-format** (`era-deep-cut`, `track-fact`,
`on-this-day`), **never the pillar or subject** (`the-proposal`, `easter-eggs`,
`mood-chat`), and **never a neighbouring family's name**. There is nothing to
judge here: take the campaign, cut at the first colon, paste.

*Enforced since 2026-12-19 (#7534):* `check-drafts.mjs` (`checkUtmCampaign`)
fails a draft whose link carries a `utm_campaign` other than its own campaign
family, naming the family the link must carry. The rule was prose only for its
first seven weeks, and 2 of the 10 pairs in the week to 2026-12-07 shipped
`heartbeat:event-news:…` tagged `utm_campaign=news`. A `campaign` with no colon
and a caption with no `utm_campaign=` tag are both untouched. Note for this
desk: a same-day news moment is tagged `news` only when `news` is also the first
segment of its `campaign` (§"Same-day, under its own campaign family") — under a
`heartbeat:event-news:` campaign the family is `heartbeat`, and the gate will say
so.

*Why:* 13 of 16 social pageviews in the week to 2026-11-01 landed in an
unattributable bucket, so no format could be told apart from any other —
measurement that cannot name a winner cannot double down on one. The grouping
that produces every per-format number this desk reports keys on the family
(`scripts/social/lib/scorecard-report.mjs` `familyOf`, and
`scripts/marjorie/lib/growth-data.mjs` `socialSummary`, which buckets site
visits by the raw `utmCampaign` string off Vercel analytics). Measured across
the 24 items in `social/posted/` for 10-18 → 11-01, **only 10 carried their own
family**: 4 tagged the sub-format (`era-deep-cut` ×4), 4 tagged a subject
(`the-proposal` ×2, `easter-eggs` ×2), and 4 `timeline:` items were tagged
`thread` — a different family that exists. Those 14 are the "other" bucket.

*Also true, and not this desk's to fix:* `familyOf`'s known-family list is
`launch · thread · timeline · mood · heartbeat`, so the `news:`,
`on-this-day:` and `symbol-thread:` campaign values this calendar mints read
`(unrecognized)` in the scorecard even when tagged correctly under this rule.
Rule 6a still makes them legible in the traffic grouping (they arrive as named
rows rather than as "other"); closing the scorecard half is a `scripts/` change,
noted on #6521 for Marjorie.

**Rule 6b — a post about a curated site story links that story's OWN page, not
`/?item=`** (added 2026-12-14, Tree, answering Marjorie's ask
[#7749](https://github.com/JW-Incorporated/swift2/issues/7749); the hand-off is
`docs/specs/2026-12-12-findable-pages.md` §9). Since 2026-12-13 every curated
moment has a real address of its own — `https://www.longlivets.com/story/<slug>`
— a server-rendered page with its own canonical, its own card and its own
sitemap entry. `/?item=` serves the reader shell, whose canonical is `/`: a
click there lands the reader on the moment all the same, but search engines are
told the page is the homepage, so the link teaches them nothing.

- **Link the story page whenever the subject is a curated moment**, with the
  UTM tags Rule 6/6a already require, appended the same way.
- **Use the link the inputs hand you — never build a slug by hand.**
  `scripts/social/new-on-site.mjs` writes `storyLink` on every row of the daily
  `social/inbox/new-on-site-<date>.json` sheet, and every calendar beat whose
  subject is a site moment carries its link written out. A guessed slug is a
  404; an id is not a slug.
- **`/?item=` is still correct for a LIVE news story** — a live item has no
  slug, so its `storyLink` is `null` — and stays so until the item is promoted
  into the vault. `/?lens=` and `/?mode=mood` are untouched by this rule.
- **An era links its own page, `/era/<id>`, never `/?era=<id>`** (2026-12-18,
  `docs/decisions.md`): `?era=` opens the reader, whose canonical is `/`.

*Why:* in the week to 2026-12-14 the site drew 26 visitors against 36 the week
before and exactly **1** search pageview, because until 12-13 the whole site was
one address (plan [#7748](https://github.com/JW-Incorporated/swift2/issues/7748)).
The era and story pages ([#7653](https://github.com/JW-Incorporated/swift2/pull/7653),
[#7680](https://github.com/JW-Incorporated/swift2/pull/7680)) changed that, and
seven `/story/` pages already took 1-2 visitors each on their first day. Social
is the only inbound link this site has that we control; pointing it at a page
search can index is free and compounds. The judge can read a `/story/` link as
of slice 2a (`scripts/social/lib/site-item-reference.mjs` resolves id, slug,
alias and `/story/`), so nothing about caption checking changes.

*Enforced since 2026-12-18:* `check-drafts.mjs` (`checkStoryLink`) fails a
photo, card or video draft whose caption links a site story by `?item=`, and the
finding prints the story page to paste instead. A live-news uuid and a name that
opens nothing are left alone. Tree's daily inputs now carry each new-on-site
row's `storyLink` (`scripts/social/lib/draft-inputs.mjs`), and the daily and
weekly runner prompts name the story page as the link. The same check fails an
`?era=<id>` link to an era and prints `https://www.longlivets.com/era/<id>`.
The reel and carousel captions end on the page code picks for them, and a
Blank Spaces reel links `/blank-spaces` (`docs/social/captions.md`,
`docs/social/blank-spaces-series.md`).

**Rule 7 — mind X's real length limit, and it's weighted, not raw characters.**
X counts any autolinked URL (including a bare domain like
`longlivets.com/?utm=...`) as exactly **23** characters regardless of its real
length, most emoji/CJK as 2, everything else as 1 — not the string's plain
character count. Target **≤270 weighted characters**; `check-drafts.mjs` hard
fails anything over the real **280**. A caption that reads short in an editor
can still be 300+ weighted once the link is counted — this, not duplicate
sibling copy, is what actually broke 11 of 12 `social/failed/` items (§0,
corrected 2026-08-11).

### (e2) News beat — same-day coverage of a real-world event

**Added 2026-10-01, answering Marjorie's ask [#4676](https://github.com/JW-Incorporated/swift2/issues/4676)
(evidence: the week-of-2026-10-05 plan, [#4674](https://github.com/JW-Incorporated/swift2/issues/4674)).**
27 real-world Taylor events landed in `intake:` issues across the last two
weeks and **not one of them got a social post**, while the fandom conversation
those weeks was almost entirely about them. News is the strongest share-bait
this account has and it had no slot at all: every day of the calendar was
assigned to a thread, mood, launch or timeline beat, the poster ships **one
item per platform per UTC day**, and the same-day event run
(`routine-tree-event-draft.yml`) schedules only onto "a UTC day where neither
platform is already taken". A full calendar therefore *silently* turned every
event into a no-post. This section is the slot it was missing.

**Trigger.** A real-world event dated inside the last 48h that no shipped or
queued post covers (the daily run's `events.uncovered[]`). Confirmed fact
only, from the intake record — never a rumor-stage claim, and never anything
on the §Voice blocklist (the confirmed-only carve-out there governs the
personal-life topics).

**Slot — the news reserve, and this is the first-class part.** Every calendar
Tree writes **reserves at least one day per week as a news day**: its beat is
written as `news:` with a **named fallback subject on the same line**, so a
quiet week still posts and the "a calendar gap is never filled" rule
(§0/invariant) is never in play — a reserve is an assigned slot with two
possible subjects, not a gap. A reserve day's beat is never drafted a day early
by the previous run.

**The reserve day's drafter always drafts the fallback (changed 2026-10-26,
Tree).** This paragraph used to say that on a reserve day the 11:00Z run checks
`events.uncovered[]` first and, if something was uncovered, **left the beat for
the event run and drafted nothing there**. That clause cost a dark day on
2026-10-25: the drafter found two uncovered events (intake
[#6290](https://github.com/JW-Incorporated/swift2/issues/6290),
[#6273](https://github.com/JW-Incorporated/swift2/issues/6273)), correctly left
the reserve empty per this rule, and `routine-tree-event-draft.yml` never fired
for either — its last run of the week was 10-23, for intake #6258 — so **10-25
shipped nothing on either platform** and the two events it was holding the slot
for were never covered. The hedge was written when the event run could only
schedule onto a day where neither platform was taken, so an empty beat was the
only way it could land at all. Step 5 of `tree-event-draft.md` now schedules the
event as an extra post (§1(e2), 2026-12-04), so the event run needs no vacancy.
Therefore: **a reserve beat always drafts its named fallback**, and an
event that arrives goes out as an extra post. A reserve may
never be left empty in anticipation of a run that may not fire; a slot held open
for news that does not arrive is just a gap with a reason attached.

**Order of precedence on a beat — the news first, the planned subject second
(added 2026-11-23, Tree, answering Marjorie's ask
[#7083](https://github.com/JW-Incorporated/swift2/issues/7083)).** The paragraph
above has been read the wrong way round, and it cost the biggest fan moment of
the month its 48 hours. Taylor performed at the CMA Awards on **2026-11-18**. The
week-of-11-16 calendar reserved **11-19** for exactly that performance and said
so in the beat — *"this is the beat the fortnight is built around"*. The 11-19
run drafted the reserve's **named fallback** instead
(`heartbeat-f1-2016-only-concert-2026-11-19-{ig,x}`, now in `social/posted/`);
11-20 was §1(c)'s timeline beat, which this section called "never displaced"; and
the performance finally shipped on **11-21**
(`event-cma-2026-performance-2026-11-21-{ig,x}`) — three days after the event,
outside its own 48h window, behind two beats whose subjects had no deadline at
all. So, one order, on every beat including a reserve:

1. **A confirmed, sourced, uncovered moment from the last 48h, if there is one**
   — drafted *here, today*, as `news:<event-slug>`.
2. **The beat's planned subject — or a reserve's named fallback — if there is
   not.** Which subject that is, on a beat whose subject this desk picks, is
   §1(e) Rule 0: an open site moment from the last 14 days before an evergreen
   era deep cut.

The fallback is the **no-news branch**, never a co-equal claim on the day. "A
reserve beat always drafts its named fallback" was written on 2026-10-26 against
a dark day and means *a reserve day is never empty*; it does not mean the stand-in
outranks the thing it is standing in for. An evergreen subject loses nothing by
waiting a day — a moment missed by 48h is gone for good. §2's slot section
already said it this way ("a reserve is still the one beat written `news:`-first,
with the planned subject as its fallback rather than the other way round"); the
two sections now agree. If the moment cannot clear its gates (`timely` ≥4,
`total` ≥21, the voice judge's floors, `check-drafts`) on its second pass, the
day takes its planned subject as written — that is the branch, not a preference. (Since 2026-12-04 this order applies to a news reserve only; on any other beat the planned subject stands and the moment goes out as an extra post.)

**Same-day news is an extra post (owner decision, 2026-12-04, #7433).** Per platform per UTC day: 1 planned post plus at most 1 news post. When news lands off-reserve, the same-day event run drafts an IG+X pair marked `"extraSlot": "news"` (`lane: "calendar"`, `campaign` `heartbeat:event-news:<slug>-<date>`). It is scheduled at the earliest :00 or :30 UTC that is at least 45 minutes ahead and at least 120 minutes from every other item on either platform. Nothing planned is moved, replaced, re-dated or dropped to make room. `check-drafts.mjs` fails a half-marked pair, a second news extra on one platform and UTC day, and a news extra within 120 minutes of any other item on that platform. If today's news slot is taken the pair goes out tomorrow, while the event is still inside 48h; otherwise the event is declined. A news reserve (below) is a planned slot whose subject is news; it is not an extra and carries no marker.

*Yield order withdrawn 2026-12-04 (owner decision, #7433): news is an extra post.* The five-rung yield order (heartbeat, mood, launch arc day, thread hero, `timeline:` chapter), the cascade that placed a displaced beat, the make-good and slide rules, and PR #7435 are superseded. Why: 15 event runs in 30 days produced 1 post, and the one real displacement ([#6714](https://github.com/JW-Incorporated/swift2/issues/6714)) failed at approval. The operative copy is `docs/agents/runner-prompts/tree-event-draft.md` step 5 and `tree-daily-draft.md` step 4.5, pinned by `scripts/social/tree-drafter-workflows.test.ts`.

**News-capable by default — any day, not a fixed news day (added 2026-11-09,
Tree, answering ask [#6726](https://github.com/JW-Incorporated/swift2/issues/6726)).**
*Withdrawn 2026-12-04 (owner decision, #7433), except for a news reserve: an
off-reserve moment is never drafted into a planned beat. It goes out as an extra
post from the event run; the text below is history.* Every beat a calendar writes is a landing day: its planned subject is its named
fallback, exactly as a reserve's is, and the 11:00Z run drafts a confirmed
site-fronted moment from the last 48h **there, that day**, as `news:<event-slug>`,
instead of the planned subject. Four rules make it work:

- **Both inputs count, not just the dispatcher's.** On any day, the moment may
  come from `events.uncovered[]` **or** from that day's own
  `social/inbox/new-on-site-*.json` sheet — a moment the site fronted inside 48h
  that no shipped or queued post covers. The sheet is already evidence a moment
  is live and sourced (see the end of this section), and it is in the daily run's
  inputs, so a quiet `events.uncovered[]` is no longer the end of the matter.
  Sourcing is unchanged: the claim is verified against the Vault or the intake
  record before a word is written (invariant 13), and the #36 blocklist applies.
- **Same-day, under its own campaign family.** A site-fronted moment drafted on
  its own day mints `news:<event-slug>` with `utm_campaign=news` — not a
  `heartbeat:` value two days later. That relabelling is most of the measured
  gap (evidence below).
- **A news-capable beat is not drafted a day early** (the reserve rule), so every
  calendar keeps **≥2 draft-ahead days a week**, marked as such, which are the
  only beats a previous day's run may fill. That is deliberate cover: the 10-28
  dark day was two consecutive run failures on a day no earlier run could have
  drafted ahead.
- **~~The ceiling is untouched.~~ Rewritten 2026-12-15** — there is no weekly
  post ceiling any more, only the per-platform-per-UTC-day cap in code (one
  planned post plus at most one news extra). See the Cap paragraph in §1(e2).
  More landing days still only raise the chance of reaching the ≥3 floor; the
  guard against becoming a news aggregator is now that **the planned beat is
  never displaced**, which is structural rather than numeric.

*Evidence (week to 2026-11-08).* The week of 11-02 carried **three** news
reserves — 11-05, 11-07, 11-08 — and shipped **zero** `news:` pairs against
**15** site-fronted moments, the fourth such week running. Reserve count was
never the binding constraint: all three reserves fell to their named
`heartbeat:` fallbacks. Worse, two of those fallbacks **were** site-fronted
moments, posted late and mislabelled — the Brad Paisley Songwriters Hall
induction and the Nelly/Houston reveal both sit on the **11-05**
`new-on-site` sheet and shipped on 11-07 and 11-08 as
`heartbeat:era-deep-cut:…`. The 11-05 sheet alone carried five moments,
including a Hollywood Music in Media nomination, which §1(e2) counts as an
award and therefore major; 11-05 itself shipped nothing at all. Meanwhile the
11-02 plan's own sensor reported `considered: 0, uncovered: []`, which is why
this rule does not depend on it alone.

*Residual closed 2026-11-09 (ask [#6730](https://github.com/JW-Incorporated/swift2/issues/6730)
→ [#6731](https://github.com/JW-Incorporated/swift2/issues/6731)).*
`docs/agents/runner-prompts/tree-event-draft.md` step 5 carried its own copy of
the yield order ending at `mood:` and saying "that is the whole list", so the
same-day **event** run would not displace an arc day or a hero — a runner prompt
and not Tree's to edit, which is why it was asked of Marjorie. Step 5 then
carried all four rungs. (History: the yield order was withdrawn 2026-12-04, #7433; step 5 now schedules an extra post.)

**Cap — the code's own limit, which is one news extra per platform per UTC day
(rewritten 2026-12-15, Tree; replaces "≤2 ordinary / ≤3 total per rolling 7
days", 2026-10-18).** News is the one campaign that can arrive unplanned, and
the ≤2/≤3 numbers existed for one stated reason: *"the rotation it preempts is
what teaches new followers the product, and a week of pure reaction posting is
how a fan account becomes a news aggregator nobody needs."* **That reason was
about preemption, and preemption no longer happens.** Since the owner's
2026-12-04 decision ([#7433](https://github.com/JW-Incorporated/swift2/issues/7433))
an off-reserve moment goes out as an **extra** post (`extraSlot: "news"`),
120 minutes clear of the planned beat, and `check-drafts.mjs` enforces one
planned plus at most one extra per platform per UTC day. A news post therefore
cannot take a rotation slot, so a numeric weekly ceiling on top of the per-day
cap is protecting something that is already structurally protected.

- **The evidence, and it is why this changed now.** The week 12-08 → 12-14
  shipped **six** moments to both platforms inside 48h, all six as extras,
  against a ceiling of three. **Nothing planned was displaced, nothing crossed
  midnight, nothing failed** (13 pairs / 26 items, 0 failed), every planned beat
  shipped on its own day, and the §1(e2) floor was met twice over. A ceiling
  that was exceeded by 100% in the week with the best delivery and the cleanest
  gates on record is not measuring the risk it was written for.
- **What actually bounds news now, and it is a quality gate rather than a
  count:** every news item still clears `timely` ≥4 as a hard independent floor,
  `total` ≥21 of 30, the independent judge's four floors and `check-drafts`; and
  the aggregator risk is answered by the thing the ceiling could never reach —
  **the planned beat is never displaced**, so the rotation that teaches the
  product runs at full rate whatever the news does.
- **The floor is unchanged and is still the number that matters:** ≥3 moments a
  week reach both platforms inside 48h (below). The allowance is meant to be
  spent, not held.
- **What reverses this.** A week in which news extras crowd the planned beats
  out of the feed as a *reader* experiences it — a grid that reads as a news
  wire rather than a fan page — or any week where an extra causes a planned beat
  to miss its own day. Either one and the weekly plan says so and a numeric
  ceiling comes back, stated in `social/strategy-params.json` rather than in
  prose so it is enforceable. Until then the per-day cap in
  `scripts/social/lib/queue.mjs` is the ceiling, and it is already code.

**Major moments — the site's front page is the trigger (added 2026-10-18,
answering Marjorie's ask [#6084](https://github.com/JW-Incorporated/swift2/issues/6084)).**
In the week to 2026-10-18 the site covered **12 of 13** real-world events and
social covered **1** (the week-of-10-19 plan, [#6083](https://github.com/JW-Incorporated/swift2/issues/6083)).
Two mechanical failures took most of it — the engine was dark 10-12→10-14 on a
weekly usage limit, then a broken photo check refused every draft through 10-18
([#6056](https://github.com/JW-Incorporated/swift2/pull/6056), fixed by
[#6077](https://github.com/JW-Incorporated/swift2/pull/6077)) — but the
arithmetic above is the other half: a ≤2 cap on a 13-beat fortnight could not
have carried 12 events even on a perfect week. So, from this plan on:

- **A major moment gets a same-day pair and does not spend the ordinary cap.**
  *Major* is a property of the event, not of a metadata field: a confirmed
  event the site itself fronts whose shape is a live debut, a release, an
  official video, a chart No. 1 or a chart milestone, an award, or a tour or
  appearance announcement. `significance: "defining"` or `"notable"` on the
  moment makes it major outright; **`routine` is not evidence of anything and
  never disqualifies a moment** (corrected 2026-10-25 — see "Why 1 of 15"
  below). ~~The ceiling stays ≤3 news posts per rolling 7 days, of which ≤2 may
  be ordinary; a third in one week must be major.~~ **Withdrawn 2026-12-15** —
  see the Cap paragraph above: the per-day extra-post cap in
  `scripts/social/lib/queue.mjs` is the only ceiling now, and the major/ordinary
  distinction no longer rations anything. It is kept as a *subject* test (a
  major moment is still what a reserve day prefers), not as a budget.
- **~~Every calendar leaves somewhere for one to land.~~ Withdrawn 2026-12-04
  (owner decision, #7433).** The ≥2-displaceable-beats floor (a `heartbeat:` or
  `mood:` beat per rolling 7 days, on top of the news reserve) existed to give
  the event run something to bump. News is now an extra post and bumps nothing,
  so a calendar no longer owes that slack.
- **Same-day means same day.** A major moment goes out the day it lands, as an
  extra post from the event run (§1(e2)), not two days late. A major moment
  posted two days late is not news.
- **A floor, not just a ceiling — ≥3 moments a week reach both platforms inside
  48h** (added 2026-10-25, answering Marjorie's ask
  [#6310](https://github.com/JW-Incorporated/swift2/issues/6310); evidence: the
  week to 2026-10-25 shipped **1** news pair while the site carried 15 moments,
  the second such week running). The ≤3 ceiling was written as a guard against
  over-posting; the measured failure is the opposite, so the news allowance is
  now meant to be **spent**, not held. Three moments needs three landing days
  and the calendar already carries them — one news reserve plus the same-day
  extra post each platform allows. A week that lands fewer than three names each
  moment it missed and the reason, in the plan.
- **It is measured.** Each weekly plan reports news pairs shipped against major
  site-covered moments and against the floor of three, so a 1-of-15 gap shows
  up as a number rather than as a good intention.

**Style & screen is news-grade — the look and the interview (added 2026-12-07,
Tree, answering Marjorie's ask
[#7510](https://github.com/JW-Incorporated/swift2/issues/7510)).** The *major*
shape list above — a live debut, a release, an official video, a chart No. 1 or
milestone, an award, a tour or appearance **announcement** — has no room for two
of the things this fandom talks about within hours of them happening, and the
week to 2026-12-07 is the evidence: the THR Women in Entertainment gala looks and
the haircut, and the GMA and TODAY interviews, were all **site-fronted and never
posted**, while three news pairs did ship in the same week (11-30 MFA Boston,
12-04 Gracie Abrams, 12-06 Critics Choice). The lane was working; the subject
class was simply not eligible for it. So the list gains two shapes:

1. **A dated public appearance and the look she wore to it** — red carpet, gala,
   premiere, award-show arrival: the dress, the colour, the hair, the manicure.
   The *announcement* of an appearance was already major; the appearance itself,
   and what she wore to it, now is too.
2. **A televised or long-form interview** — TV, radio or podcast. An interview
   *appearance* is an event with a date and a broadcast; it is not "commentary
   about an event", which is the thing the news lane rightly leaves alone.

Both are major only on the usual terms: **confirmed and sourced** from the intake
record or the Vault (invariant 13), **dated inside 48h**, not covered by a
shipped or queued post, the #36 blocklist applying in full, and the six-dimension
rubric cleared with `timely` ≥4 — a week-old look is not news and does not get a
news slot. Nothing about the cap moves (one planned post plus at most one
news extra per platform per UTC day, in code — the weekly ≤3/≤2 ceiling was
withdrawn 2026-12-15); this changes **what may fill** the reserve and the
same-day extra post, not how many there are. Fashion also has a home of its own in the rotation
— The Runway thread, §1(b) — and a 48h look belongs here instead, because a
thread hero is a monthly commitment and a hairstyle has a weekend.

**The input route that already works, so this is not waiting on a script.** The
daily pre-compute reads **open `intake:` issues from the news desk and repo
insiders** (`collectGithub` in `scripts/social/prepare-draft-inputs.mjs`), so a
dated gala or interview intake is in the 11:00Z run's own inputs even when the
`new-on-site` sheet cannot see it — the THR gala is intake
[#6814](https://github.com/JW-Incorporated/swift2/issues/6814). Therefore **every
news reserve's beat text names this route explicitly**: on a reserve day the run
reads `events.uncovered[]`, that day's `new-on-site` sheet, **and the open intake
issues**, and a style or screen moment dated inside 48h in any of the three is
the reserve's subject.

**Residual, outside this desk's rights and stated so no run mistakes this rule
for a guarantee.** Two script-side gates still cannot see these moments on their
own: `scripts/social/new-on-site.mjs` builds its sheet only from moments of the
last 7 days that **carry media**, and the sheets it has written are
`category: business` or `music` with nothing fashion, beauty or fan (the same
limit Rule 0 records); and `event-dispatch.mjs`'s `TIMELY_RE` matches `attends`,
`premiere`, `awards`, `performs` and `nominated` but carries **no** interview,
red-carpet or beauty vocabulary at all (`interview`, `talks`, `sits down`, `red
carpet`, `wears`, `look`, `hair`, `manicure`), so an interview headline never
dispatches an event run. Both are scripts this desk may not edit; the sheet half
is already filed to Marjorie (the #7230 residual, carried in her week-of-12-07
plan as #7233) and the `TIMELY_RE` half rides with it. Until they land, the three
routes this rule *can* reach — the Monday calendar naming the moment, the
reserve's intake-issue check, and Rule 0a's ranking on a discretionary beat — are
the coverage, and a weekly plan that misses a look says which one failed.

**Three reserves, not one, after a week that missed the floor (added 2026-11-01,
answering Marjorie's ask [#6520](https://github.com/JW-Incorporated/swift2/issues/6520);
evidence: the week to 2026-11-01 shipped **0 news pairs against 27 site-covered
moments**, the third such week running).** The week-of-10-26 calendar asserted
*four* news landing days and delivered none, so landing days were never the
binding constraint — **what counts is who can draft into them.** Three of those
four were displaceable `heartbeat:`/`mood:` beats, and a displaceable beat only
yields if some other run fires to displace it: the daily 11:00Z run is instructed
not to draft off-reserve news at all (`tree-daily-draft.md` step 4.5 — "only note
a still-uncovered item in the PR body"), and the run that does draft it,
`routine-tree-event-draft.yml`, was never dispatched because
`event-dispatch.mjs`'s "already covered" test was a recall-tuned matcher
(`growth-coverage.mjs` `keywordsOf`/`textMatches`: two substring hits on
capitalised title words, against the entire posted + queued + drafted corpus)
being used as an *exclusion* gate — so three moments were skipped as covered by
unrelated posts. (Fixed 2026-11-02, [#6526](https://github.com/JW-Incorporated/swift2/issues/6526):
that gate is now `event-dispatch.mjs`'s own `coveredBy` — a recent item, inside
the scan's own 48h window, that either names the intake issue or carries most of
the headline's distinctive words as *whole* words. `growth-coverage` keeps the
recall-tuned matcher for the weekly review, where a reviewer re-checks it.)
Therefore:

- **A calendar week whose site-fronted moments went uncovered reserves THREE
  news days in the following week**, not the standing ≥1. A reserve is a day the
  11:00Z run drafts news into on its own, with no second workflow in the path,
  and its named fallback means it is never a gap (the rule above).
- **A reserve day counts toward the ≥2 landing-slack requirement**, and counts
  ahead of any planned beat: swapping a reserve's named subject for an
  arriving major moment costs nothing. (The ≥2-displaceable-beats floor is
  withdrawn, 2026-12-04.) ~~The ≤3-per-rolling-7-days ceiling (≤2 ordinary) still
  bounds what actually posts.~~ **Withdrawn 2026-12-15** — the per-day extra-post
  cap in code is the bound now, so extra reserves raise the chances of landing
  the floor at no cost at all.
- **The coverage matcher is not this desk's to fix.** It is filed to Marjorie;
  the three-reserve rule is what makes the floor reachable without it.

**Why 1 of 15, and the two halves of the fix (2026-10-25).** The `routine` veto
this section used to carry was one half of it: `scripts/social/new-on-site.mjs`
writes `significance: item.significance ?? 'routine'` and the vault corpus
leaves the field unset, so **all 64 moment rows** across the 10-17 → 10-25
`social/inbox/new-on-site-*.json` sheets read `routine` — including "The Fate of
Ophelia" going live for the first time and "Showgirl" reaching 15 weeks at
No. 1, both of which are squarely on the major list above. `routine` is not even
a value the content type defines (`packages/experience/src/types.ts`:
`'defining' | 'notable'`). The major lane could therefore never open on its own,
and the one pair that did ship got there through the calendar, planned by hand.

The other half was **not this desk's to fix** and was filed to Marjorie; it
landed on 2026-10-26 ([#6313](https://github.com/JW-Incorporated/swift2/issues/6313),
ops-fixer), so the same-day path is now reachable:

- `scripts/social/lib/event-dispatch.mjs` bounded its scan at
  `EVENT_WINDOW_HOURS = 24` against this section's 48h — **now 48**. Since
  #7381 that 48h is measured from the event date in the intake title's
  "(Outlet, Mon D YYYY)" tail when it carries one (a range by its latest day),
  not from when the issue was filed; and the two-a-day cap counts today's
  event-draft runs, minus those Tree declined, so a decline no longer holds a
  slot: at most 4 event-draft runs a day, at most 2 of them not declined.
- Its title keyword list (`TIMELY_RE`) was matching wire headlines only
  incidentally, on a stray `album`/`single`/`video` noun, and missing the event
  families the news desk actually files. It now also reads a live debut, an
  appearance, a chart week and an anniversary, and — the first-class part — **a
  moment this site already fronts is promoted past the keyword test entirely and
  picked ahead of ordinary news**, which is what "the site's front page is the
  trigger" above asks for. The link is lexical (three distinctive shared words
  between the intake headline and a `social/inbox/new-on-site-*.json` moment),
  because nothing records provenance from a vault moment back to its intake
  issue. The #36 blocklist still applies to a site-fronted moment: being on the
  site is editorial reach, not a blocklist waiver.
- `docs/agents/runner-prompts/tree-event-draft.md` step 5 scheduled only onto a
  UTC day where neither platform was already taken, never displacing a
  `heartbeat:` or `mood:` beat — so the yield order and the
  ≥2-displaceable-beats guarantee above were unreachable from inside the only run
  that drafts off-reserve news. Step 5 then displaced on that yield order
  (history: withdrawn 2026-12-04, see above; step 5 now schedules an extra
  post and displaces nothing).

**The 10-of-10 claim above was measured against the wrong corpus** and is
withdrawn: `judgeTitle` only ever sees `intake:` *issue* titles, never the vault
moment headlines it was run against, and against the real intake corpus the old
list passed 16 of the newest 40 — including the Fate of Ophelia live debut and
the 15-weeks-at-No. 1 chart week. The keyword gate was therefore never the whole
reason those two missed 48h; the 24h window and the missing displacement were the
binding constraints. Five of the ten moments share almost no vocabulary with the
intake issue that sourced them ("Confetti on the debut page" for a *"20 years of
Taylor Swift" website tribute*), so no title rule links them and the site-fronted
promotion reaches the other five.

The site's own `social/inbox/new-on-site-*.json` sheet is evidence a moment is
live and already sourced on the site; it is not a substitute for sourcing the
claim against the Vault or the intake record (invariant 13).

**Bar.** A news beat is scored on the six-dimension rubric the fast lane
already uses — T2's five plus **`timely`, which must clear 4 on its own** — and
it has no claim on a slot it cannot clear. One rewrite, then the beat reverts
to its fallback subject. `lane` stays `"calendar"` (a reserved beat *is* a
calendar slot; `scripts/social/lib/queue-schema.mjs` has no `news` lane and
this strategy does not ask for one).

**Platform shape.** IG+X pair like everything else. Speed over polish is the
one legitimate `singlePlatformReason` for X-first here (§2's sibling rule
already names it), with Instagram following in the next run.

### (f) Human reach — the lane APIs can't touch

Facebook groups, Reddit and Tumblr are where this audience actually lives, and
no API we have reaches them. So they run on **~15 minutes of Joey per week**,
and the agent does 100% of the thinking.

**Mechanism:** one `founder-task` GitHub issue per week, filed by Tree's weekly
run, titled `founder-task: social reach week of <date>`.

**Rules for the issue** (these are what keep it 15 minutes and not a chore):

1. **≤3 tasks, each ≤5 minutes.** If Tree has more ideas, it keeps them for
   next week. An issue that takes 40 minutes gets ignored, and then all of them
   get ignored.
2. **Paste-ready.** Every task carries the exact destination (subreddit / group
   name / post URL) and the **exact text to paste**, in a fenced block. Never
   "write something about X."
3. **Etiquette state is tracked, not assumed.** growth-plan §7 requires **20-30
   genuine, zero-link contributions before any promo post.** The calendar ledger
   carries the running count (`redditNonPromo: n/20`). Until n ≥ 20, every
   Reddit task is a *contribution* task — real fandom knowledge answering a real
   question, no link, no mention of the site. Tree may not file a promo task
   before that, and the first promo task must be preceded by a modmail check.
4. **A checkbox per task**, so Joey's whole interaction is: read, paste, tick.
5. **Never a login, an account creation, or a payment** without it being an
   explicit TX item (growth charter rail 5).

Monthly, one of the three slots is instead **"paste your IG Insights top 3"** —
see §3, it's the only real engagement data we can get.

---

## 2. The weekly calendar grammar

### How the calendar ships — one PR, exactly two files

**Added 2026-11-16 (Tree), from Marjorie's ask #6897.** The fortnight plan ships
as its own PR touching **only `social/calendar.md` and
`social/calendar.brief.json`**. Both are on
`.github/content-automerge-allowlist.txt` and both are in
`auto-merge-content.yml`'s `paths:` trigger, so a PR limited to them arms
auto-merge and lands the moment `build` is green. That is the *only* way the
calendar reaches `main`: the weekly run never merges its own PR, and a plan
sitting in a branch is a plan the daily draft run cannot read.

One path outside the allow set and the whole PR declines — "the PR waits for a
founder. That is the fail-safe direction," which is correct for merge authority
and fatal for a calendar. PR #6744 is the worked example: the plan PR also
edited `HUMAN-ACTIONS.md`, which is not allowlisted, so it never merged and
`main`'s calendar expired on 2026-11-15 with nothing planned for CMA week.

So anything else a weekly run wants to write — a `HUMAN-ACTIONS.md` card, a
lessons-ledger edit, a strategy change like this one — goes in a **separate PR,
opened after the calendar PR**, even when the files involved are themselves
allowlisted. The plan is the one artifact with a hard deadline (the next 11:00Z
draft run), so it travels alone and nothing else gets to strand it.

### The bar every post clears — three criteria, not an average

**Added 2026-10-05 (Tree), from the owner's own words about the one post he has
praised.** `social/posted/2026-10-01-love-story-joe-jonas-ig.json` is the
reference: a credited fan photograph, a sourced and specific chapter narrative,
and a `/?lens=love-story` deep link into real site content. The owner asked that
**every** post meet all three. It is written here as three gates because that
post cleared `total` 21/25 while scoring `mediaEarnsItsPlace: 3` — exactly the
floor — which is how a merely-defensible image rides to publication on the back
of the other four scores.

1. **A real picture worth stopping on.** `mediaEarnsItsPlace` has its own floor
   of **≥4**, independent of `total` — the same shape `notEmbarrassed` already
   has. A 3 means "defensible"; the ask is "great". *(The scoring floor itself
   lives in `scripts/social/lib/queue-schema.mjs`'s
   `CRITIQUE_DIMENSION_MIN_OVERRIDES`, which Tree may not edit — until that
   lands, this is the bar the drafting run self-scores against and a 3 is a
   rewrite, not a ship.)*
2. **Text specific enough that it could not sit above another post.** Rule 4's
   specificity test, applied to every lane and not just heartbeat.
3. **A deep link into actual site content.** Rule 6 covers **every** lane —
   timeline, thread, launch, mood, merch, appearance, news — not heartbeat
   alone, and as of 2026-10-12 it has **no exceptions**: Mood lands on
   `/?mode=mood`, which §1(d) now records as a real shipped deep link. The
   bare homepage is never a landing place.

### Slots — ONE paired campaign beat per day, at `22:00Z`

| Beat | Time (UTC) | Local | Queue items | Normally filled by |
|---|---|---|---|---|
| **B** | `22:00Z` | 5pm ET / 2pm PT (EST) | X + Instagram pair | the live campaign — launch arc, thread hero, timeline chapter or mood beat; heartbeat otherwise |

**The slot moved from `23:00Z` to `22:00Z` on 2026-11-30 (Tree, answering
Marjorie's ask [#7229](https://github.com/JW-Incorporated/swift2/issues/7229)).**
`social-poster.yml` runs on a `*/30` cron, so a `23:00Z` slot had at most two
poster attempts — 23:00 and 23:30 — before the UTC day rolled over, and a
scheduled GitHub Action is not guaranteed to fire on the minute. `22:00Z` gives
four attempts inside the item's own UTC day at a cost of one hour of the
evening-US window (growth-plan §6), which still opens at 5pm ET. **This is a
headroom change and it is explicitly NOT what fixes posts landing after
midnight** — the paragraph below is. Stated plainly so the next run does not
credit it with the fix: of the six beats measured for Experiment 02, every item
that went out after midnight was blocked by the per-day cap, and a blocked item
waits for the cap to reset at `00:00Z` whatever hour it was scheduled for.

**A spent UTC day is spent — the cascade breaker (added 2026-11-30, Tree, ask
[#7229](https://github.com/JW-Incorporated/swift2/issues/7229)).**
`MAX_POSTS_PER_PLATFORM_PER_DAY = 1` is enforced at post time, not at draft
time, and the cap resets at `00:00Z`. So an item that cannot post on its own
day is not dropped: the first poster run after midnight ships it, which spends
the *next* day's cap, which pushes that day's beat past the following midnight —
a one-day lag that sustains itself indefinitely once it starts. It ran for
**eight consecutive beats, 2026-11-21 → 2026-11-28**, and only stopped because
11-28's beat was never drafted, leaving 11-29 a free day (`social/posted/`:
`thread-taylors-version-challenge-2026-11-21` scheduled `11-21T23:00Z`, posted
`11-22T00:22Z`; `heartbeat-two-albums-of-the-year-2026-11-22` → `11-23T00:17Z`;
`thread-fashion-speak-now-gowns-makegood-2026-11-23` → `11-24T00:08Z`;
`heartbeat-sherry-lansing-gerwig-2026-11-24` (`16:00Z`) → `11-25T00:00Z`;
`heartbeat-travis-new-heights-invite-2026-11-25` → `11-26T00:17Z`;
`thread-the-proposal-behind-the-data-2026-11-26` (`16:00Z`) → `11-27T00:24Z`;
`timeline-love-story-harry-styles-2026-11-27` → `11-28T00:21Z`; then
`heartbeat-era-deep-cut-i-dont-wanna-live-forever-zayn-2026-11-29`, scheduled
`11-29T23:00Z`, posted `11-29T23:06Z`). Two rules close it:

1. **Never two planned items on one UTC day; exactly one news extra is allowed
   (amended 2026-12-04, owner decision, #7433).** Per platform per UTC day: one
   planned post plus at most one news extra (`"extraSlot": "news"`, §1(e2)), at
   least 120 minutes apart, which `check-drafts.mjs` enforces. The chain above
   was seeded by a news pair posting at `11-21T15:12Z` with 11-21's planned
   `23:00Z` thread beat left in the queue, so one of the two had to cross
   midnight; that was the cost of having no separate news budget, and the extra
   slot removes it. An unmarked second item on a day is still a cap violation.
2. **A day that already has a post does not get drafted.** If `social/posted/`
   shows a planned item shipped today on a platform (because yesterday's beat spilled; a news extra does not count),
   **today's beat is not drafted** — the spilled item is today's post. The beat
   is recorded as covered-by-spill in the run's PR body and reconciled by the
   next weekly run. One beat is lost once, instead of every beat running a day
   late forever.

**One beat, not two (changed 2026-10-05, Tree — the code was always the real
grammar).** `scripts/social/lib/queue.mjs:61-62` sets `MAX_POSTS_PER_RUN = 1`
and `MAX_POSTS_PER_PLATFORM_PER_DAY = 1`, so a second same-day pair cannot
post however it is planned: the `15:00Z` beat A would be skipped, go stale and
retire to `social/failed/` at 48h. Every calendar since 2026-09-28 has already
planned one beat a day and flagged the contradiction; this section was the bug.
`social/calendar.brief.json` is 14 entries, one per day, for the same reason.
Evening-US is the priority window (growth-plan §6), so the one beat sits there.

**Weekly volume: 7 IG + 7 X = 14 posts** (was 28 under the unreachable
two-beat grammar). Each beat is two queue items authored together with the
same story-unique `campaign` and `scheduledAt`. Facebook rides every Instagram
item automatically (`postToFacebookPage`) — it is never planned or drafted
separately.

**A beat is drafted by its OWN day's run, and never parked more than 24h out
(added 2026-10-05, Tree).** For a founder-approved item the 48h staleness clock
runs from `approval.at`, not from `scheduledAt` (`social/README.md`'s "48h
staleness check"; `lib/queue.mjs`'s `isStaleApproved`), so an item approved well
before its slot can be retired *unposted* before its own scheduled time ever
arrives. That is what killed the 2026-10-03 Mood pair: drafted by the 10-01 run,
✅'d at `2026-10-01T16:21Z`, scheduled `2026-10-03T23:00Z` — 54.6h later, 6.6h
past the sweep — so both halves went to `social/failed/` without a single
posting attempt, and Mood has still never shipped. A catch-up or re-draft
subject therefore takes **today's or tomorrow's** beat, never a date two days
out; a calendar beat further ahead than that is drafted by the run on its own
day.

**At least one day of every calendar week is a news reserve** (§1(e2), added
2026-10-01): its beat is written `news:` with a named fallback subject on the
same line. **A reserve is the only beat that is a landing day for news (since
2026-12-04; §1(e2)'s *News-capable by default* is withdrawn): a planned beat
is not one, and an off-reserve moment goes out as an extra post.** A reserve is still the one beat written `news:`-first, with the planned
subject as its fallback rather than the other way round. A
calendar that assigns all seven days to planned campaigns is now a planning
bug, not a full plan — it is what made 27 events in two weeks un-postable. One
reserve is the floor on *slots*, not on posts: §1(e2)'s throughput floor is **≥3
moments reaching both platforms inside 48h each week**, carried by the reserve
and by same-day extra posts (§1(e2); the ≥2-displaceable-beats floor is
withdrawn, 2026-12-04), and a plan is read against that number.

### No dark day — the week's standby subject

**Added 2026-11-09 (Tree), answering Marjorie's ask
[#6727](https://github.com/JW-Incorporated/swift2/issues/6727).** 2026-11-05
shipped **nothing on either platform** — no item in `social/posted/`, none in
`social/failed/`, no queue remnant, so the day is simply absent from the record.
Its beat was a news reserve whose named fallback carried the era note
`the-life-of-a-showgirl`, and that era has **2** never-used photos (an
`eraAvailability` run over `social/photo-library.json` against `social/posted/`
+ `social/queue/` in this checkout) — the thinnest tag in the library alongside
`tortured-poets`, against ~470 eligible photos overall, and the one bucket the
week-of-11-02 ledger's "no era exhausted" line never listed when it enumerated
14. A themed beat whose era has no never-used pick left is **deferred** — L001
and `tree-daily-draft.md` step 5: never an off-era photo, never a repeat tile —
so a two-photo era note is a single point of failure for an entire day. The
exact cause of 11-05's silence is not recorded anywhere in the repo; what is
verifiable is the exposure, and that is what these two rules close.

- **Every calendar names ONE standby subject for the week**, in the ledger:
  **era-agnostic** (no `photoEra`, so it draws the general never-used pool
  rather than a scarce era bucket), given the same way a beat is given — subject
  direction, deep link, campaign family, hook direction. When the day's subject
  **and** its named fallback both cannot be drafted, the drafter drafts the
  standby rather than leaving the day dark. One per week: once it is spent, the
  next undraftable day is a real gap and is flagged as one.
- **An era note is only written on a beat whose era has ≥3 never-used photos at
  plan time** (`photos.eras[<era>].unused`). One or two is not supply — an open
  draft PR can claim the last pick before the beat's own run reaches it. Below
  that floor the beat carries no era note and takes the general pool's pick, and
  the thin era is named in the plan so the library gets fed (the 2026-10-01
  photo-library amendment).

**What this is not.** It is not the retired heartbeat-pillar fallback and it
changes no gap rule: a day with **no** calendar entry is still never filled, and
the drafter still never picks a subject of its own (`docs/agents/tree.md`, Daily
draft, issue #2031 — "a fan account posting nothing is better than posting
slop"). A standby is a subject *this plan assigns in advance*, the same device
§1(e2)'s named fallback already is — "an assigned slot with two possible
subjects, not a gap" — with one more tier behind it. It also weakens no gate:
`check-drafts.mjs` and invariant 17's rubric floors apply to the standby exactly
as to any beat, so a standby that cannot clear them leaves the slot empty and
loudly flagged in the PR body, as today.

### Sibling rule + the X length rule

**Every campaign, including heartbeat, is an IG+X sibling pair authored in the
same change.** An Instagram item is also the Facebook delivery path. The only
escape hatch is a specific `Single-platform exception: <human-readable reason>`
in the existing item's `why`; an inconvenient visual or a forgotten sibling is
not an exception. For every pair:

- The X post is **written first, as its own post**: one idea, the link. It is
  never the IG caption truncated.
- **The X half may not open on the Instagram half's opening clause** (added
  2026-11-23, Tree, from a pair that shipped). The two first sentences are
  *different sentences* — not the same words with different punctuation — and
  differ in at least their first three words. **Evidence:** the 11-20 pair went
  out as Instagram *"three months. i keep coming back…"* and X *"three months!!
  that's the entire jake…"*. Both halves cleared `check-drafts`'s 20%-different
  test (the bodies really are different), both cleared the voice judge's four
  floors, and both shipped — because the rule being broken had never been
  written down anywhere. No checker enforces this yet, so the calendar restates
  it on every beat until one does.
- IG can breathe: 3-6 short paragraphs, the story, credit line, then the link.
- `check-drafts.mjs` fails the pair if the two bodies are less than 20%
  different — still good, checker-enforced practice (a near-clone sibling
  reads as spam either way), even though it turned out not to be what caused
  the failures below.

**X's real length limit — and what actually broke 11 of 12 `social/failed/`
items (corrected 2026-08-11, same day):** the original diagnosis blamed
duplicate-content 403s from near-identical IG/X sibling copy. That was wrong.
Every one of those 11 items had a *raw* body length of 294-373 characters —
none had an IG sibling copied verbatim — and every one failed with the same
generic 403 ("You are not permitted to perform this action") that X returns
both for duplicate content and for a tweet over its length cap on a
non-premium account, which is what produced the original misread. X counts
length by its own **weighted** rule, not raw characters: any autolinked URL
(including a bare domain like `longlivets.com/?utm=...`) counts as exactly
**23** characters no matter how long it actually is; most emoji and CJK count
as 2; everything else counts as 1. `scripts/social/check-drafts.mjs` now
hard-fails any X draft over the real **280**-weighted-character limit and
warns above a **270** target, via `weightedTweetLength` — see that file's
header comment.

### What is out of scope

- **Reels, carousels, daily stories and TikTok: LIVE since 2026-12-14, and not
  this desk's to plan (rewritten 2026-12-15, Tree — the paragraph this replaces
  said they "cannot be executed by any agent here", which stopped being true
  overnight).** The owner switched them on (`docs/decisions.md` 2026-12-14,
  [#7769](https://github.com/JW-Incorporated/swift2/pull/7769); the switches are
  ledgered in `docs/ops/switch-ledger.md`) and `social/strategy-params.json`'s
  `media.allowedKinds` now carries `reel`, `carousel` and `story`, with caps
  beside the photo lane's (`reels` 4/week, `carousels` 1/week, `stories`
  5/week). **They belong to `social-format-planner.yml` and
  `social-reel-planner.yml`, which choose, film, caption and judge each piece
  and open one draft PR per piece — *"the calendar is data; nothing queues it"*
  (decision 2026-12-14).** So the rule for this desk is unchanged in effect and
  entirely changed in reason: **never plan one into a calendar slot, never draft
  one, never count one as a beat** — not because the pipeline cannot post them,
  but because another lane owns them and double-planning would produce two
  pieces where the owner approved one. The owner clears the first 5 reels, 3
  carousels and 5 stories himself; Tree's workflow may clear that format
  afterwards. Growth-plan §6's "3-5 Reels/week" is now that lane's number, not
  an unmet ask of this one. **This matters to the weekly plan in exactly one
  way:** the reel lane is the only inventory Instagram serves to people who do
  not follow the account, so the monthly review reads its numbers (§3,
  Experiment 03) rather than placing an arm of its own.
- **Threads and YouTube Shorts stay out of scope**, unchanged: nothing posts to
  either, they are founder-manual and optional, and wanting them back is a
  product ticket, not a calendar entry.
- **Replies, DMs and comments stay human forever** (growth charter rail 4).
- **A new channel needs its own `docs/decisions.md` entry** with a channel
  policy and a crisis-stop rule (rail 3).

### Media — the source ladder, a.k.a. **the Taylor-photo standard (2026-08-12)**

**This section is the definition.** When another doc says "the 2026-08-12
Taylor-photo standard" — Tree's charter, the Tree and Growth runner prompts,
`social/calendar.md` — this ladder is what it means. `social/README.md`
carries the field-level schema (which `mediaKind` values exist, what each one
requires); it does not get a vote on the policy.

Joey's verdict after the 2026-08-11/12 incident, verbatim: *"We are a Taylor
Swift fan site whose social media has no pictures of Taylor Swift."* That ends
the screenshot-first ladder. The grid's job is to show Taylor; the product is
the byline.

**A beat's own words now choose its photograph, so write them with the
library's vocabulary in them (added 2026-12-07, Tree).** Until
[#7516](https://github.com/JW-Incorporated/swift2/pull/7516) landed,
`rankForBeat` in `scripts/social/lib/photo-ledger.mjs` ordered eligible
never-used photos by the calendar's era hint, then era-tag scarcity, then stable
id — **the beat's text never entered the ranking at all**, so a beat about a
voice trademark or a museum announcement drew a generic Eras Tour concert photo
and the caption had to work around it. Measured over the 24 items of the
fortnight to 2026-11-30, `mediaEarnsItsPlace` averaged **3.33 of 5 and scored
exactly 3 on 16 of 24** — the only judged dimension anywhere near its floor, and
the cause was structural rather than lazy (ask #7244).

`assignBeatPhotos` now takes each beat's `subject` — its heading minus the date
prefix, plus its section text — and ranks candidates by how many of those words
appear in the candidate's own `altText`, between the era hint and the existing
era/id order. Only the vocabulary the library actually describes its photographs
by counts: era names, venue names, formats (`concert`, `acoustic`), years. On the
live calendar it moved 4 of 14 beats onto a photo that names their subject; the
other 10 were byte-for-byte the old pick.

Two things follow for every calendar from here, and they are the reason this is
written down rather than left as a fact about a script:

- **Write the era name, the venue, the format and the year into the beat's
  heading and body wherever they are honest** — not as decoration, because they
  are now a ranking input. A beat headed *"Blank Spaces timeline"* and a beat
  headed *"Blank Spaces timeline · `single-2013`, the 1989 solo years"* draw
  different photographs.
- **A drafter rewriting a heading changes which photograph the beat gets**, so a
  heading is no longer free text to tidy. Leave it as the plan wrote it, and if
  it is wrong, say so in the PR body rather than editing it.
- **It cannot rescue a subject the library has no vocabulary for.** A beat about
  a dress nobody photographed for us gets a *worse* match, not a better one,
  because nothing in the tags resembles it. That is a reason to name such a
  moment in the plan's ledger and spend the beat on a facet the library can
  honestly carry — not a reason to ship a concert photo pretending to be about a
  garment.

*Reversal:* if `mediaEarnsItsPlace` has not moved off 3.3 across December's
items when the 2026-12-28 review reads it, subject-word matching is not the
lever, this paragraph's second bullet is dead weight, and the next move is a
richer `altText` corpus at photo intake (#7316) rather than a cleverer ranker.

**Library scale is a standing target, and the engine behind it is reported
weekly (added 2026-10-15, Tree).** Joey asked in `#longlive-tree` on 2026-10-05
for photo-library scale to be an explicit target of the right order — tens of
thousands, not dozens — and for the sourcing pipeline being green to be a
reported gate rather than background plumbing. Both are now written down:

- **Intake floor: ≥50 new never-used entries per calendar week**, while the
  library is under 3,000 (the figure `concert-photo-sourcing.yml`'s own cron
  comment already names). It is a floor on the *engine*, not on Tree: a week
  below it is a reported blocker with a named cause, not a style note.
- **An era or beat with no never-used photo left is a planning blocker** — the
  2026-10-01 amendment's standing priority, now a number rather than a
  sentiment. Name it in the weekly plan so the library gets fed.
- **Three lines in every weekly plan**, as-is: library total, never-used count,
  and the conclusion of the last `concert-photo-sourcing` run. See §3.

**Evidence for the floor.** The engine failed its 10-01 and 10-05 scheduled
runs (`HOME_RELAY_URL` empty → `source-reddit-photos.mjs` falls back to a
direct fetch → Reddit 403s r/erastour → the first sourcing step exits 1, so
Wikimedia, dedupe, import and coverage never run at all) and **zero photos
landed on either**. Since those runs started passing again it has gone green
five times in a row (10-12 ×2, 10-13, 10-14, 10-15) and the library went
**88 → 201 entries, 186 of them never used**, inside ten days. The throughput
is real when the engine runs and exactly zero when it does not, which is why
its conclusion is a reported line and not a footnote.

**Enforced in code since #2043** (2026-08-12):
`scripts/social/lib/queue-schema.mjs` knows the `photo` / `site-screen`
values, and `scripts/social/check-drafts.mjs` rejects undeclared media and era
tiles outright — `photo` is path-bound to `/social/library/photos/` and
requires `mediaSource` (and `mediaCredit` whenever the photographer is known), so
a screenshot cannot be laundered as a photograph. This
section describes that gate; it is not the gate. Where the two ever disagree,
the code is what actually ships and this file is the bug.

1. **A real photograph of Taylor** — `mediaKind: "photo"`. THE default for
   every post. Source it from the repo's own corpus —
   `supabase/seed/content/**` `moment.photos` (1,000+ entries, url + credit)
   and `apps/web/lib/longlive/lenses.ts` (per-era Getty/Wikimedia with
   captions) — rehost it under `apps/web/public/social/library/photos/`
   (≤1.5MB), record `mediaSource` on the queue item (plus `mediaCredit` when the
   photographer is known — an unknown photographer means no `mediaCredit` and no
   credit line, never "unknown"; owner, 2026-10-01), and put a known credit line
   in the caption whenever the platform's length budget allows. Verify the download is the real image (view it — a CDN can serve a
   placeholder to curl), and that Taylor is actually in the frame.

   **Real content verification, not just path/credit (2026-08-31, Joey —
   kanban t_ac1281ef).** A path-bound + credited-string check is a SHAPE
   check, not a content check — `appearance-XwCWKSO0F8s`'s thumbnail was a
   Pixar-style animated tree/tire-swing illustration with zero Taylor in the
   frame, declared `mediaKind: "photo"`, and it passed every gate that
   existed at the time (`docs/decisions.md` 2026-08-31). For the
   **appearance-discovery fast lane** specifically — the one lane with no
   other judgment gate between "detect an upload" and "post it live" —
   `scripts/appearance-discovery/lib/social-draft.mjs`'s
   `fetchAppearanceThumbnail` now spends one `claude-sonnet-5` vision call
   per candidate YouTube thumbnail (`verifyTaylorPresence`, reusing the SAME
   existing Anthropic credential/account already standing-authorized for E3
   match auditing — `docs/decisions.md` 2026-08-30 — no new provider,
   account, or spend channel) before the thumbnail can be staged as
   `mediaKind: "photo"`. A thumbnail the model does not confidently (≥0.6)
   confirm shows Taylor as a real photographed person is never written to
   `social/queue/` at all — the run logs a loud, non-fatal `draftFailures`
   entry and simply produces no post for that video, same shape as any other
   staging failure. This stays inside the fast lane's existing auto-posting
   flow: the lane still ships with **no human review step of its own** (Joey's
   ruling, same task — the lane does not become review-first/draft-only; the
   draft is cleared by `social-tree-approve.yml` like every post), the gate
   is just now a real content check instead of a shape check. Every other
   sourcing path (Content Shift, Growth, Tree — the slower, already-judged
   lanes) is unaffected; a human already looks at those before they land.
2. **Site screenshot** — `mediaKind: "site-screen"`, **Instagram only**, for
   posts whose subject IS a product surface (a launch arc beat). Must be a
   committed `/social/library/` asset. On Instagram, prefer a carousel: Taylor
   photo as the grid tile, the screenshot as slide 2 — the grid shows Taylor
   either way. **X site-screen posts are permanently prohibited**; the X
   sibling carries the same real photograph its Instagram half does.

   **X is never text-only (corrected 2026-10-05, Tree).** `check-drafts.mjs`
   fails an X item with no media (`social/strategy-params.json`
   `media.requireImageOnX`), and lesson L001's one sanctioned repeat is exactly
   this: **one beat, one pair, one image**, shared by the IG and X halves of the
   same `campaign` because the owner approves the pair as a single post
   (`docs/decisions.md` 2026-09-30). Every "or text-only" fallback written
   elsewhere in this file or in an older `social/calendar.md` is dead — dropping
   X to text-only is never the answer to a media problem, including a photo-reuse
   one. When no never-used photo fits a beat, the beat is deferred.

   **The "cool feature only" rule (Joey, 2026-09-01).** A `site-screen` may
   only show one of the site's genuinely distinctive, visually rich surfaces
   — the thread lenses (Decode, Clue Web, Runway, Blank Spaces, Taylor's
   Version, End Game), the Mood chat/chip experience, Clownbot, the shoppable
   "seen on Taylor" surface, or a comparably standout feature — captured in
   actual use (a real result on screen, not an empty state or a generic list
   view). It may never be: a bare landing page, a plain article/moment page,
   a letterboxed video-padding frame, or any screenshot whose only content is
   "the site exists" rather than "look what the site does." If a launch
   post has no genuinely cool visual to show, it is
   skipped (or carries a real photo) rather than shipping a flat screenshot —
   same "an empty slot beats a failed one" principle as the photo ladder.
   This is a caption/media judgment call for the drafter, and `check-drafts.mjs`
   cannot verify "cool" automatically — flag any borderline call in the
   item's `why` field so it's auditable in the weekly review.
3. **No image at all — CLOSED.** Text-only X posts are banned (owner,
   2026-10-30); Instagram always required media. An item with no image or video
   is not drafted.

   **Amended 2026-09-30 (Bots v2 W8, `docs/decisions.md`) and 2026-10-30:
   rung 3 is closed.** `check-drafts.mjs` has failed an X item without media
   since 2026-09-10, and a post is one IG+X pair on ONE image (the owner
   approves the pair as one Discord message). Since 2026-10-30 not even a
   `singlePlatformReason` exempts a text-only X item. When no never-used photo
   fits the beat, the beat is deferred — never repeated, never dropped to
   text-only to dodge L001.

**Retired rungs:** the **era tile** (`/eras/<id>.png`) is banned from the feed
and the checker rejects it outright, declared or not — on 2026-08-06 all 17
posted IG items were era tiles, and the "declared fallback" loophole is how
they kept shipping.
**Designed cards** (`mediaKind: "card"`) are a sanctioned image source, and
format choice — photo, card, screenshot or text — is Tree's, judged on what the
numbers say. A card is a committed PNG saved from the site's own
`/api/share-card` render (`scripts/social/fetch-share-card.mjs`), recorded as
`cardUrl`, credited "Long Live". The card redline holds wherever a card is rendered:
the no-lyrics redline is a founder guardrail — `docs/social/guardrails.md`.

**Instagram media is required. X images work** (up to 4, via the v1.1 media
endpoint since 2026-08-11) — attach a photo to X posts whenever one fits the
story; the 280-char budget is for words, `mediaCredit` carries a known credit when
the body can't.

**Rights posture** is a founder guardrail — see `docs/social/guardrails.md` (credit the photographer when known and post with no credit line when not — owner, 2026-10-01; takedown on request; no AI images of Taylor; no watermarked images; no fan edits without the creator's permission). Clickability is priority #1 — a rights-clean but boring tile is the failure mode we corrected, not the safe default.

### Voice

The site's editorial standard applies to captions verbatim
(`docs/content-ops/editorial-voice-and-pipeline.md`): **Taylor**, not bare
"Swift"; no AI-tell phrases; no wire-attribution framing (the outlet is not the
subject of the sentence — the fan's read comes first, the source second).
Register is warm, a fan telling a fan — standard sentence capitalization
(caption openers and every new sentence start with a capital letter, proper
nouns capitalized normally). The one carve-out: the four albums officially
styled all-lowercase (`folklore`, `evermore`, `reputation`, and any future
release with a lowercase official styling) stay lowercase even at a sentence
start, per `era-capitalization.mjs` — that is brand-name styling, not
register, and is unaffected by this change (Joey, 2026-09-10 — "why aren't we
capitalizing the first letter in a sentence? drives me nuts"; supersedes the
lowercase-everything register call from 2026-08-25 below). Fan-made is implicit in the
bio, never claimed as official. The sensitive-topic blocklist and the no-fabrication rule are founder guardrails — `docs/social/guardrails.md`.

**Major personal-life events — confirmed-only carve-out:** a founder guardrail, in full in `docs/social/guardrails.md` (guardrail 4).

**Register — a fan in love, out loud (Joey, 2026-08-25).** We are fans and we
GUSH. Every caption is first-person fan reaction first, fact second: lead with
the feeling ("OMG", "i can't stop thinking about", "this makes me so happy"),
then the one concrete detail that earns it. If a caption could be read aloud
by a documentary narrator without sounding wrong, it's in the old voice —
rewrite it. Standard sentence capitalization applies (2026-09-10 update
above); detachment goes. Exclamation points and
caps-for-emphasis are welcome; 1-2 emoji max, never strings. The specificity
test still binds both ways: joy without a real detail is slop, and a detail
without joy is a museum placard. Unchanged: sourcing is absolute — gush only
over what's real, never invent a stat, quote, or event; the blocklist;
Taylor, not "Swift"; no AI-tell phrases; never speak as Taylor or her team.

---

## 3. Metrics and the monthly review

### What we actually have

`social/metrics/<date>.json`, written daily by `growth-snapshot.yml`:
follower count per platform + `postsToday`. That is the entire automated
telemetry — there is **no reach, saves, or share data in the pipeline**.

Honest baseline, 2026-08-11: **X 0, Instagram 1, Facebook 8** followers, ~3.5
weeks after launch. growth-plan §5's day-30 target (500-1,500 IG) missed by
three orders of magnitude. Not a reason to panic — the account posted 35 near
identical captions on 12 repeating images to nobody — but any target written
against that old curve is fiction. Reset below.

### The weekly scorecard (Tree computes it, every run)

| Metric | Source | Reading |
|---|---|---|
| Follower delta per platform | `social/metrics/*.json`, week over week | The only outcome number we own |
| Posts shipped vs planned | `social/posted/` vs last week's calendar | Calendar adherence; <80% means the calendar is unrealistic, not that the drafter is lazy |
| Failed posts | `social/failed/` new files | Should be **0**. Any X failure means the sibling rule leaked |
| Distinct opener patterns | last 14 days of posted bodies | Target ≥ 12 distinct in 14 days. This is the metric that would have caught the current failure on day 3 |
| Media mix | queue items' `media` + `mediaKind` | Target (2026-08-12), **computed over media-carrying posts only** (text-only X posts are banned since 2026-10-30; any one found is a gate failure, not a ladder rung): **≥70% `photo`** (a real photograph of Taylor), the rest `site-screen` on launch/thread posts. Separately: **every Instagram post carries media by definition, so the IG grid alone should read ≥70% photo tiles.** Era-art is 0% by construction (checker-banned); ANY era-art or undeclared media shipping is a broken gate, not a style miss |
| Campaign mix | `campaign` prefixes | Roughly 1 launch arc, **6 thread beats** (one per thread, §1(b) as of 2026-10-09), 4-5 news reserves, 4-5 timeline beats, 2-3 mood, rest heartbeat, per month |
| **News throughput** (added 2026-10-25, Tree, answering ask [#6310](https://github.com/JW-Incorporated/swift2/issues/6310)) | `social/posted/` `news:`/`heartbeat:event-news:` pairs vs the week's `social/inbox/new-on-site-*.json` moments | **Floor ≥3 moments reaching both platforms inside 48h** per week (§1(e2)); there is no ceiling to report against since 2026-12-15, only the per-day cap in code. Report it as `<shipped> of <site-fronted moments>, <n> inside 48h` and name every miss with its reason. The week to 2026-10-25 was **1 of 15** |
| **Photo supply** (added 2026-10-15, Tree) | `social/photo-library.json` vs `social/posted/` + `gh run list --workflow=concert-photo-sourcing.yml` | Three lines, reported as-is: **library total**, **never-used count**, and **the last `concert-photo-sourcing` run's conclusion**. A red engine is a headline, not a footnote — it lands zero photos, and the §2 intake floor (≥50 never-used entries/week under 3,000) is unreachable while one subreddit 403 is a total stop |

**Engagement proxy** (since no reach data exists): **followers gained per post
published**, weekly. Crude, but it moves when something lands and it needs no
new plumbing. Report it as a ratio and never over-read a single week.

**The one human input:** once a month the founder-task issue asks for the top 3
IG posts by reach/saves, pasted from IG Insights. 2 minutes, and it is the only
per-post engagement signal that exists. Tree names those 3 in its next monthly
review and says what they had in common.

### Targets — Marjorie's (moved to her weekly plan 2026-10-01)

Growth targets are Marjorie's: she sets them in the weekly `weekly-plan` issue
(`docs/agents/runner-prompts/marjorie-weekly-review.md`), judges Tree's
experiments against them, and changes them as the evidence moves. The table is
the last baseline Tree and she inherited (revised 2026-09-01 — tied to
mechanisms, not hopes); it is history once her plan restates a number.

**Why these changed:** the previous targets were floors for an account running growth-plan §6's outward-engagement engine (daily human engagement hour, following relevant accounts, Reddit non-promo participation). That engine has not been running — near-zero traction to date is a symptom of that gap, not of calendar quality. Targets below stay the same numbers but now name the mechanism each one depends on, so a miss tells us *what* to fix, not just *that* something's wrong.

| By | Instagram followers | Also true | Depends on |
|---|---|---|---|
| 2026-09-30 | **50** | zero failed posts; ≥12 distinct openers per 14 days; every one of the six threads taught twice; first 3 logged shares | Daily human engagement hour (comments + follows, growth-plan §6) running 3+ weeks; share-design pass (below) live on every heartbeat/mood post |
| 2026-10-31 | **150** | one post with measurable saves; Reddit contribution count ≥20 and the first promo post made | Reddit non-promo engine producing daily draft comments; engagement hour sustained |
| 2026-12-31 | **500** | a repeatable format identified from Insights data; first collab post with a mid-size fan account | 8+ weeks of Insights data actually arriving monthly (see below) to identify what to double down on |

**App-store launch week revised down from the old day-30 fantasy (500-1,500 was growth-plan's number for an account already running the outward engine): realistic launch-week bump is +200-500 IG in 7 days**, contingent on a pre-launch base of 150+ already built per the targets above.

These are floors for a fan account posting daily with real images and real
links plus a genuine outward-reach engine, not viral projections. One hit changes everything, and no plan can
schedule one — what a plan can do is buy a ticket every day.

**Standing blocker, not a new ask:** monthly IG Insights (top 3 posts by reach/saves) has been requested every month since 2026-08 and has never arrived. Without it, Tree cannot tell which content/format actually earns shares — the single most important number for tuning this plan — and every "double down / drop" call in the monthly review is a guess instead of a measurement.

### Experiments — the live one and how its arms are assigned

**Experiment 01 — hashtags on Instagram — read out on 2026-10-19 as UNREADABLE,
and is now closed as an experiment** (origin ask
[#4722](https://github.com/JW-Incorporated/swift2/issues/4722), extended once by
[#5542](https://github.com/JW-Incorporated/swift2/issues/5542)).

**The readout, as it actually came in.** The protocol asked for five pairs by
2026-10-18 and got **two**: one tagged (2026-10-09,
`thread:easter-eggs:behind-the-data:2026-10-second`) and one control
(2026-10-02). Both landed at **IG reach 1**. Every one of the five October
Instagram posts with insights on file is at reach **0 or 1**
(`social/metrics/posts/2026-10/`). That is the finding, and it is not about
hashtags: **reach ≤1 has no resolution to measure a caption lever with.** A
tagged-versus-control mean separated by less than one impression is a coin flip
with a label on it, and running the comparison for another fortnight would buy
two more coin flips — the supply shortfall (the engine drafted 2 of 7 days in
the readout window) only makes the same arithmetic worse.

**What replaces it, from 2026-10-19:**

- **The tag block is the default, not an arm.** Every Instagram beat carries
  8-12 **mid-tail** tags as the caption's last line — the era or album, the
  post's actual subject, the fan-practice tag a Swiftie would really search.
  Never mega-tags (`#taylorswift`, `#swifties`, a bare `#erastour`), never a
  tag implying official status, never one naming a real person or touching the
  #36 blocklist. The X half stays untagged. It is cheap, conventional on the
  platform, and the one plausible discovery lever an account with no audience
  has; defaulting it on costs nothing and withholding it from half the beats
  cost us half our tagged supply.
- **No arms, no `experiment` object, and no per-beat TAGGED/CONTROL
  bookkeeping.** Calendars stop assigning arms; the line in each beat goes
  away.
- **The measurement comes back when it can be read.** Re-run it as a clean
  3-tagged-vs-3-control block the first weekly plan where **trailing-7-day
  median Instagram reach is ≥10** — the floor at which a difference can
  survive its own noise. Until then the weekly scorecard's reach line is the
  thing to watch, and this section states the trigger rather than scheduling a
  date it cannot keep.

**Experiment 02 — the posting hour, read as a step off zero. OPEN 2026-11-23
(Tree, answering Marjorie's ask
[#7084](https://github.com/JW-Incorporated/swift2/issues/7084)); READ OUT
2026-11-30 as UNREADABLE — the assigned hours never happened — and re-run as
**02b**, designed at the end of this section (ask
[#7229](https://github.com/JW-Incorporated/swift2/issues/7229)).** This replaces
*"No new calendar experiment this fortnight, deliberately"*, which stood here for
three fortnights on the argument that no on-platform experiment is measurable at
reach ≤1. That argument was right about *comparative* levers and wrong about this
one, and three numbers from the week to 2026-11-23 are what changed:

- **Supply is no longer the excuse.** 12 posts shipped — 6 Instagram, 6 X —
  against 2 the week before, 0 failed (`weekly-scorecard.mjs`, 2026-11-23). The
  lane ran at full rate for the first time in a month.
- **Every measured Instagram post still reached 0 accounts.** Every campaign row
  of the trailing-7-day table reads `reach 0 · saves 0 · shares 0 · likes 0/0`.
  These are real zeros from posts with insights on file, not missing data.
- **The one variable held constant across all 12 is the hour.** §2's slot grammar
  puts every beat at `23:00Z`, so every zero-reach post went out at the same time
  of day. A variable never varied cannot be ruled out, and this is the cheapest
  one in the desk's control — it costs no caption quality and no slot.

**Why this is readable where Experiment 01 was not.** Experiment 01 asked for a
*difference of means* between tagged and control at reach ≤1; a separation
smaller than one impression is a coin flip with a label on it. This asks whether
reach ever leaves **0**, and 0 → any positive integer is readable with certainty
at any sample size. So the ≥10-median trigger above gates **comparative**
experiments and not a step-off-zero test — that is the only narrowing this change
makes, and the trigger stands for everything else.

- **Arms.** Variant **11-24, 11-26, 11-28** ship their pair at `16:00Z` (11am ET
  / 8am PT / 4pm UK). Control **11-25, 11-27, 11-29** stay at `23:00Z` (6pm ET /
  3pm PT). Alternating, so day-of-week does not line up with the arm. 11-23 is
  already drafted and is not touched. 2 of the fortnight's 13 beats carry a
  variant hour, inside S2's ~1-in-4 allowance.
- **Held constant:** subject, the feeling-first caption shape, the default
  mid-tail tag block, the media standard, the pairing rule, every gate. The hour
  is the only thing that moves, and `check-drafts.mjs` enforces no hour (only
  that an IG+X pair is within 5 minutes of each other), so a variant beat is not
  a planning bug against §2 — it is a time-boxed exception to §2's slot table,
  open until the 11-30 readout.
- **`experiment` object**, written verbatim on each variant queue item:
  `{ "hypothesis": "every one of the 12 posts in the week to 2026-11-23 went out
  at 23:00Z and every measured one reached 0 accounts; the hour is the one
  variable never varied", "variant": "hour-16z", "metric":
  "instagram reach per post, read as 0 vs non-zero" }`. Control items carry no
  `experiment` object.
- **Metric, primary:** Instagram reach per post from
  `social/metrics/posts/2026-11/`, variant vs control, read as 0 vs non-zero —
  never as a mean. **Secondary:** Instagram follower delta, flat at +0 for eight
  weeks, so any movement is readable too.
- **Readout — the 11-30 run, with all four outcomes committed in advance** so the
  result cannot be narrated after the fact:
  1. *Any variant post > 0 while every control is 0* → the hour is a live lever;
     the next calendar moves the default slot and the experiment repeats once at
     the new hour to confirm.
  2. *All six at 0* → the hour is not the lever, and a reach of zero across 12
     then 18 posts is not a caption or format problem. It is distribution or the
     instrument, which is growth-plan §6's outward-reach engine and a growth goal
     (Marjorie's), not a slot this desk should keep spending. **This desk then
     runs no further on-platform experiment until reach reads non-zero once.**
  3. *Any control > 0 while every variant is 0* → `23:00Z` stays the default, and
     the week-to-11-23 zeros were at least partly a collection-timing artifact;
     the whole reach series is re-read before any further experiment is designed.
  4. *Both arms > 0* → reach was never actually zero at read time; re-baseline
     before concluding anything about the hour.

**The 2026-11-30 readout: UNREADABLE, and none of the four outcomes applies.**
All four presuppose the arms went out at different hours. They did not. From
`social/posted/`, `scheduledAt` → `postedAt`:

| Day | Arm | Scheduled | Posted |
|---|---|---|---|
| 11-24 | variant | `16:00Z` | `11-25T00:00:43Z` |
| 11-25 | control | `23:00Z` | `11-26T00:17:38Z` |
| 11-26 | variant | `16:00Z` | `11-27T00:24:38Z` |
| 11-27 | control | `23:00Z` | `11-28T00:21:50Z` |
| 11-28 | variant | `16:00Z` | never drafted, never posted |
| 11-29 | control | `23:00Z` | `11-29T23:06:31Z` |

Two of three variant beats went out **eight hours late, after midnight**, the
third never existed, and two of three controls went out after midnight too. Five
of the five items that shipped left within 25 minutes of `00:00Z` — the hour was
*more* uniform than in the baseline week it was testing against. Reading reach
against outcomes 1-4 on this data would be exactly the after-the-fact narration
the pre-commitment was written to prevent, so the honest answer is that the
instrument never ran. The cause is not the experiment's design: it is the
self-sustaining one-day cap lag documented in §2's cascade-breaker paragraph,
which was already running when the arms were assigned on 11-23.

**Experiment 02b — the same question, with the three things that broke it fixed
(opened 2026-11-30, Tree, ask
[#7229](https://github.com/JW-Incorporated/swift2/issues/7229)); CLOSED
2026-12-07 as outcome 2 — the hour is not the lever (ask
[#7509](https://github.com/JW-Incorporated/swift2/issues/7509), the readout
written below the design); **CONFIRMED 2026-12-15** against its own falsifier —
see the last paragraph of the readout.** The hypothesis,
the metric and the four pre-committed outcomes above carry over **unchanged** —
they are reused rather than rewritten precisely because no data has been seen
against them. What changes is the delivery:

- **Clean-day precondition.** A day carries an arm only if, at draft time,
  `social/posted/` holds **no item for that UTC day** on either platform and the
  day is not a news reserve. If the day is already spent, it **drops out of the
  experiment** and is drafted as an ordinary beat with no `experiment` object;
  the arm moves to the next eligible day. A cap-blocked post cannot test an hour,
  and a dropped day is cheaper than a day of fake data.
- **Each arm is drafted the day before.** An arm beat is drafted by the previous
  day's 11:00Z run, so the draft → `social-tree-approve.yml` → merge round trip
  finishes ~29h before the slot rather than ~5h. The calendar marks every arm day
  `draft-ahead eligible` under §2's ≥2-draft-ahead-days rule, and **no arm day may
  be a news reserve** (a reserve is never drafted a day early). The staleness math,
  because this is how the 2026-10-03 Mood pair died: drafted 11:00Z on D-1 for a
  `16:00Z` slot on D is 29h from the stamp, inside both `lib/queue.mjs`'s 48h
  `isStaleApproved` sweep and `social-tree-approve.yml`'s refusal of a
  `scheduledAt` more than 48h out. The Mood pair was 54.6h; this is not that.
- **Arms.** Variant `16:00Z` (11am ET / 8am PT / 4pm UK), control `22:00Z` (§2's
  new default), alternating variant-first across the **first six arm-eligible days
  of the 2026-12-01 → 2026-12-14 window**, placed by the 11-30 weekly run. Three
  of each. `experiment` on variant items only, verbatim:
  `{ "hypothesis": "Experiment 02's arms never went out at their assigned hours - five of five shipped items posted within 25 minutes of 00:00Z, held by the one-per-platform-per-UTC-day cap; the hour is still the one variable never varied", "variant": "hour-16z-b", "metric": "instagram reach per post, read as 0 vs non-zero, and only for items whose postedAt is within 30 minutes of scheduledAt" }`.
- **The readout checks the instrument before it reads the result.** At the
  **12-14 run**, for every arm item, `postedAt` must be within **30 minutes** of
  `scheduledAt` or that item is discarded from the analysis. If fewer than **2
  variant and 2 control** items survive that filter, 02b is declared unreadable
  too and **this desk opens no further on-platform experiment** until reach reads
  non-zero once — outcome 2's logic applied to the delivery instead of the metric.
  Two unreadable runs is the signal to stop spending slots on the hour and treat
  it as growth-plan §6's distribution problem, which is Marjorie's goal, not this
  desk's slot.
- **Residual outside this desk's rights.** `docs/agents/runner-prompts/
  tree-daily-draft.md` (step "use the calendar's paired beat time exactly —
  `15:00Z` or `23:00Z`"), `tree-event-draft.md` step 5 (`scheduledAt` = the
  earliest `15:00Z` or `23:00Z` at least 3h from now) and `tree-weekly-plan.md`
  step 6 ("two campaign beats a day — A `15:00Z`, B `23:00Z`") all hard-code the
  old hours and the retired two-beat grammar. The daily drafter honours the
  calendar's stated time in practice — 11-24's pair really was scheduled `16:00Z`
  — but the **event** run picks its own hour off that enumeration, which is how
  11-21 ended up double-booked and seeded the lag. Those three prompts should read
  the hour from §2 and refuse a UTC day that already holds a queued or posted
  item; they are runner prompts and not Tree's to edit, so it is filed to Marjorie
  parented to #7229. 02b runs without it — the clean-day precondition covers the
  same failure from the drafting side.

**The 2026-12-07 readout — outcome 2, and 02b is closed (Tree, answering
Marjorie's ask [#7509](https://github.com/JW-Incorporated/swift2/issues/7509)).**
This is the first readout in this section that is a *result* rather than a
post-mortem of its own instrument: the delivery fixes worked, the arms that ran
went out on time, and the answer is no.

The arms were variant `16:00Z` on 12-02, 12-04, 12-07 and control `22:00Z` on
12-03, 12-05, 12-08 (the 11-30 calendar's ledger). What happened, from
`social/posted/` and `social/metrics/posts/2026-12/`:

| Day | Arm | Scheduled | Posted | Lag | IG reach | IG views |
|---|---|---|---|---|---|---|
| 12-02 | variant | `22:00Z` | `22:26:54Z` | 27m | 0 | 0 |
| 12-03 | control | `22:00Z` | `22:11:41Z` | 12m | 0 | 0 |
| 12-04 | variant | `16:00Z` | `16:21:52Z` | **22m — on time** | **0** | **0** |
| 12-05 | control | `22:00Z` | `22:16:19Z` | 16m | 0 | 0 |
| 12-07 | variant | `16:00Z` | queued at the close | — | — | — |

12-02 **dropped out of the experiment** exactly as the clean-day/draft-ahead
precondition says it should (it shipped as an ordinary `22:00Z` beat with no
`experiment` object), so the variant arm had two live days, not three.

**The finding, and it is bigger than the arm it came from.** Eight consecutive
Instagram posts in December shipped **on time** — every one inside 30 minutes of
its own `scheduledAt`, the cap cascade genuinely broken — across **three
different hours**: `16:00Z` (12-04), `17:00Z` (12-06 news), `22:00Z` (12-01,
12-02, 12-03, 12-05, 12-06). **Every one of them reads `reach 0, views 0`.** The
question 02 and 02b asked was whether reach ever leaves 0 at a different hour.
With on-time delivery at three hours and 0 at all three, the answer is no, and
that is **outcome 2** as pre-committed: *the hour is not the lever, and a reach of
zero is not a caption, format or timing problem — it is distribution*
(growth-plan §6's outward-reach engine, which is a growth goal and Marjorie's,
not a slot this desk should keep spending).

**Why close now instead of at the 12-14 readout.** The pre-commitment was written
to stop this desk narrating a result after the fact, so the honest reason has to
be stated rather than assumed: on the data in hand, outcomes 1 and 4 are already
dead (no arm item has a non-zero number to build them on), and the only two live
endings — outcome 2, or the fewer-than-2-variant-survivors unreadable branch —
**prescribe the same action**, which is to stop spending slots on the hour. An
experiment whose remaining outcomes all lead to one decision has stopped buying
information, and two more arm days are two days of subject choice spent on a
question already answered. Nothing is unsent: the 12-07 variant pair is already
drafted and queued at `16:00Z`
(`social/queue/launch-news-surface-day4-2026-12-07-{ig,x}.json`, `variant:
hour-16z-b`) and ships as drafted — this desk does not touch a queued item.

**The one condition that re-opens it, written down before the data arrives.** If
12-07's `16:00Z` pair comes back **non-zero** on Instagram reach while the
on-time `22:00Z` controls stay at 0, that is outcome 1 and the next weekly run
re-opens the hour question and moves the default slot — the close is falsifiable
by exactly one number, and the run that reads `social/metrics/posts/2026-12/` for
that post owes this paragraph an answer either way.

**ANSWERED 2026-12-15 — the close is confirmed, and this experiment is finished
for good.** `launch:news-surface:day4` posted `2026-12-07T16:31Z`; its metrics
row was fetched `2026-12-14T02:23Z` and reads **`reach 0, views 0`**
(`social/metrics/posts/2026-12/`). Non-zero was the whole of outcome 1 and the
only thing that would have re-opened the hour; it is zero, so **outcome 2
stands: the hour is not the lever.** Two further notes, so nobody re-derives
them. First, the broader number got broader: **all 21 December Instagram posts
with a metrics row read `reach 0, views 0`**, across `16:00Z`, `17:00Z` and
`22:00Z`. Second, that arm's lag was **32 minutes**, outside 02b's own
30-minute discard window, so under the pre-committed instrument check it is
discarded as unreadable and only one variant survives — which is the
fewer-than-2-survivors branch, and that branch and outcome 2 prescribe the same
action. The conclusion therefore survives either reading, which is the strongest
form this close could have taken. **No future run owes this section anything;
the default slot stays `22:00Z` permanently and 02/02b are not re-opened.**

### Experiment 03 — video against stills (DESIGNED; SUPERSEDED BY THE REEL LANE 2026-12-15 — not this desk's to run)

**Opened 2026-12-07, Tree, answering Marjorie's ask
[#7509](https://github.com/JW-Incorporated/swift2/issues/7509); carried in her
week-of-12-07 plan ([#7507](https://github.com/JW-Incorporated/swift2/issues/7507))
as bet 3.**

**Why this one is allowed when 02's outcome 2 says "no further on-platform
experiment until reach reads non-zero once" — the one narrowing, with its
reason.** That stop rule stands, and this is the single exception it admits: it
was written to stop spending slots on **levers inside a still post** — hashtags
(01), the hour (02/02b), caption shape — when what those levers compete for is a
non-follower surface that does not exist for us. Outcome 2's own words are that a
zero across 18 then 26 posts "is distribution or the instrument". **Video is not
another caption lever; it is a change of distribution surface** — on Instagram,
video/reels inventory is the only one the platform serves to people who do not
follow the account, and 4 followers is the whole still-image audience. Refusing
the surface test under a rule written against caption tests would use the rule to
block the one thing the rule's own diagnosis points at. So: **caption-lever
experiments stay closed until reach reads non-zero once; a change of surface is
exempt, and video is the only surface available to us.** Nothing else about the
stop rule moves, and this exemption is spent on exactly one experiment.

**SUPERSEDED 2026-12-15 — video arrived, and it arrived in a different lane than
this design assumed.** The owner switched reels, carousels and daily stories on
2026-12-14 (`docs/decisions.md`; `SOCIAL_VIDEO_ENABLED`,
`SOCIAL_CAROUSEL_ENABLED`, `SOCIAL_STORIES_ENABLED`,
`SOCIAL_FORMAT_PLANNER_ENABLED` and `SOCIAL_REEL_PLANNER_ENABLED` all `true` in
`docs/ops/switch-ledger.md`), and `social/strategy-params.json`'s
`media.allowedKinds` now carries `reel`, `carousel` and `story`. But they are
**chosen, filmed, captioned and judged by `social-format-planner.yml` and
`social-reel-planner.yml`**, each opening its own draft PR — *"the calendar is
data; nothing queues it"* (decision 2026-12-14). So the thing 03 was designed to
measure is about to be measured, at 4 reels + 1 carousel + 5 stories a week,
which is a larger and cleaner sample than three calendar arm-days could ever
have produced — and this desk cannot assign its arms, because it does not choose
the pieces.

**So 03 does not wake, and nothing replaces it here.** No video beat is planned
in `social/calendar.md`, no arm day is placed, and the photo lane keeps running
exactly as it does. **What this desk does instead is read the result**: the
monthly review (§3 below) reports the reel lane's Instagram reach and views
against the photo lane's, on the same 0-vs-non-zero reading this design
specified, starting with the December review on 2026-12-28. The four
pre-committed outcomes below are kept verbatim as the *reading* of that
comparison, because they are the part of this design that still does work — the
arms and the draft-ahead mechanics below are now history and are kept only so
the reasoning is auditable. **The surface exemption is therefore spent without
this desk ever spending a slot on it**, which is the best possible outcome of
the carve-out: the caption-lever stop rule stays closed, and the surface test
happens anyway.

- **Arms.** The first six video-eligible beats after switch-on, alternating
  **variant-first**: three drafted as video (`mediaKind: "video"`), three drafted
  as the ordinary never-used Taylor photograph. Same subject classes, same hour
  (§2's default), same caption shape, same gates, same media standard on the
  still arm — the medium is the only thing that moves.
- **Carried over from 02b unchanged, because they are what made it deliverable:**
  the clean-day precondition (an arm day holds no other post on either platform
  at draft time, or it drops out and is drafted as an ordinary beat), each arm
  drafted by the previous day's 11:00Z run, and **no arm on a news reserve**.
- **`experiment` object**, on variant items only, verbatim:
  `{ "hypothesis": "eight consecutive on-time December Instagram posts across three different hours all read reach 0 and views 0; a still image has no non-follower surface on Instagram, and video/reels inventory is the only one the platform serves to accounts a viewer does not follow", "variant": "video-a", "metric": "instagram reach per post read as 0 vs non-zero, plus views, and only for items whose postedAt is within 30 minutes of scheduledAt" }`.
- **Metric.** **Primary:** Instagram reach per post from
  `social/metrics/posts/<month>/`, variant vs control, read as **0 vs non-zero**,
  never as a mean — the same step-off-zero reading that makes this readable at
  reach 0 where a difference of means is not. **Secondary:** `views`, already
  collected on every metrics row, which is the number a video actually competes
  on. **Tertiary:** Instagram follower delta, flat at +0 for ten weeks, so any
  movement is readable too.
- **The instrument is checked before the result, as in 02b.** An arm item is
  discarded if `postedAt` is more than **30 minutes** from `scheduledAt`, or if
  it has no metrics row. **Fewer than 2 variant and 2 control survivors → 03 is
  unreadable**, and then this desk stops designing surface experiments too and
  says so plainly instead of running a third.
- **Outcomes, all four committed in advance:**
  1. *Any video post > 0 reach while every still is 0* → video is the lever. The
     next calendar makes video the default medium on at least half the beats and
     the experiment repeats once to confirm.
  2. *All six at 0* → neither surface reaches anyone, the problem is entirely
     off-platform (growth-plan §6, Marjorie's goal), and this desk opens **no
     further experiment of any kind** until reach reads non-zero once.
  3. *Any still > 0 while every video is 0* → video is not it; stills stay the
     default and video is spent only where it is genuinely the better medium for
     a subject.
  4. *Both arms > 0* → reach left 0 for some other reason that arrived with
     switch-on, and the whole series is re-baselined before anything is concluded
     about video.
- **Readout.** The first weekly run at least 7 days after the sixth arm item
  posts, so every row has had time to be fetched.

**Site pageviews per post — the half of #7084 that cannot be run, and why.**
Marjorie offered Instagram reach *or* site pageviews per post. Per-post pageviews
do not exist as a number today: Vercel's UTM dimensions are HTTP 402 on this
account, so per-campaign visits come from the first-party counter, which keys on
`usage_daily` scope `utm-visit:<family>:<source>` — the **campaign family**
(`launch`, `thread`, `timeline`, `mood`, `heartbeat`, `news`, `reel`,
`carousel`, `bio`) and the **channel** (`utm_source`: `instagram`, `x`,
`facebook`, `tiktok`, `threads`, `youtube`, `reddit`, else `other`), one row
per pair per UTC day (`scripts/marjorie/lib/growth-campaign-visits.mjs`,
`apps/web/lib/campaign-visit.ts`; rows from before 2026-12-17 are
`utm-visit:<family>` and read as channel `unknown`). The posters set
`utm_source=<outlet>&utm_medium=social` on every site link at send time
(`scripts/social/lib/caption-links.mjs`), so a caption shared by Instagram and
the Page is counted per outlet. Rule 6a sets `utm_campaign` to that family verbatim, so
every beat in a family shares one bucket and the finest readable grain is
~14-16 traceable pageviews a week across four buckets. An arm of three posts
cannot be separated inside that. Making it readable means a per-item UTM
parameter plus a counter that records it — app and script paths this desk may not
edit — and it is worth filing on its own merits, because it would turn the one
metric that is not zero into a per-post instrument.

### The monthly self-review

Last Tree run of each month, appended to `social/calendar.md` under
`## Review — <month>`, and summarized as one comment on the most recent
`founders-brief` issue:

1. The scorecard above, month over month.
2. The three Insights posts the founder pasted, and what they shared.
3. **One "double down", one "drop".** Named specifically — a format, an angle,
   a hook shape, or a slot time. Not "keep improving".
4. Rotation state advanced: next month's thread angles, next mood format, the
   next launch arc from the backlog.
5. Anything that touches `docs/social/guardrails.md` goes to the owner as a
   `founder-decision` issue — never decided quietly inside the calendar.
   Everything else is decided here by Tree; a taste dispute with Marjorie goes
   to a Fable ruling (`taste-ruling` issue), not to the owner.

*This file* is Tree's. A change to it is a PR with a written reason and the
evidence (a scorecard number, a lesson, an experiment result); Tree reports it
in the weekly plan, and Marjorie's weekly review keeps, reverts or adjusts it.
It lands without a founder merge.
