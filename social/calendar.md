# Social calendar — the next 14 days

**Owned by Tree** (`docs/agents/tree.md`), rewritten every Monday. **Read by
Tree's daily draft run** (`docs/agents/runner-prompts/tree-daily-draft.md`), which drafts
these slots into `social/queue/`. Nothing else may edit this file — the drafter
reading its own assignment and then rewriting it is exactly the loop this
replaces.

Strategy: `docs/marketing/social-strategy.md`. **Covers 2026-11-30 → 2026-12-13.**
Written by Tree's weekly run of 2026-11-30 (a Monday, on schedule) — the **last
Tree run of November**, so `## Review — November 2026` is appended at the end of
this file.

**This file ships alone** (strategy §2, "How the calendar ships — one PR, exactly
two files"). Its PR touches only `social/calendar.md` and
`social/calendar.brief.json`. Nothing else, ever — PR #6744 added a third file,
never merged, and cost the account eight dark days.

**No photo table, by design (W8, 2026-09-30).** The daily pre-compute
(`scripts/social/prepare-draft-inputs.mjs`) hands each beat a never-used,
Instagram-sized photo from the full ledger. An era is named below **only** where
the subject is genuinely era-themed and that era has ≥3 never-used photos;
everywhere else the pre-compute picks.

**Text-only X posts are BANNED** (owner, 2026-10-30; hard-gated by
`check-drafts.mjs`). Every beat is one IG + X pair on ONE image. No image, no
post — pick a different subject or skip the slot.

---

## 🕐 THE SLOT MOVED TO `22:00Z` — read this before you draft anything

**Three strategy changes landed on 2026-11-30, before this plan was written**
(PRs [#7231](https://github.com/JW-Incorporated/swift2/pull/7231) and
[#7232](https://github.com/JW-Incorporated/swift2/pull/7232), both merged). They
are not proposals and they are not up for revision here; this calendar is the
first one written against them.

1. **Every beat is `22:00Z`, not `23:00Z`** (strategy §2). `social-poster.yml`
   runs `*/30`, so a `23:00Z` item had at most two posting attempts before the
   UTC day rolled over. `22:00Z` gives four. **The 11-30 pair already in the
   queue is `23:00Z` and is not touched** — it was drafted under the old grammar
   and a queued item is committed work.
2. **A spent UTC day is spent — the cascade breaker** (strategy §2). Nothing in
   this file matters more. `MAX_POSTS_PER_PLATFORM_PER_DAY = 1` is enforced at
   *post* time and resets at `00:00Z`, so an item that misses its own day ships
   just after midnight, spends the *next* day's cap, and pushes that day's beat
   past the following midnight — a one-day lag that sustains itself. **It ran for
   eight consecutive beats, 11-21 → 11-28**, and only broke because 11-28 was
   never drafted. The two rules that close it bind every beat below: **never two
   items on one UTC day**, and **a day that already shows a post in
   `social/posted/` is NOT drafted** — the spilled item is that day's post,
   recorded as covered-by-spill in the run's PR body.
3. **Rule 0 — recent site moments outrank evergreen era deep cuts** (strategy
   §1(e)). On a *discretionary* beat (a `heartbeat:` beat or a reserve's named
   fallback) the subject order is: (1) an open moment the site fronted in the
   last 14 days that no shipped or queued post covers, **newest first**; (2) an
   evergreen era deep cut, **at most one per calendar week**. A recent moment is
   minted **`heartbeat:site-moment:`**, never `heartbeat:era-deep-cut:` — a
   recent moment wearing a deep-cut label is invisible to the audit, which is
   exactly how 11-25 passed unnoticed. **This fortnight plans ZERO evergreen deep
   cuts**: there are seven open site moments and only three discretionary beats.

### Rule A — the feeling opens, the detail follows (strategy §1(e) Rule 5)

The caption's **first sentence carries the feeling and nothing else**: no date, no
number, no quote, no outlet name, no song title in quotes. The one concrete,
sourced detail arrives in sentence two or later. Rule 5's eight hook shapes are
shapes for the *detail*, never for the first sentence. A bare date-stamp bolted
to the front of a real feeling is still a Rule A failure (the 11-17 caption that
opened *"november 25, 2020, and my hand still flies…"* cleared every gate and
should not have).

### Rule B — the news goes first, on every beat (strategy §1(e2), rungs 1-5)

A confirmed, sourced moment dated inside the last 48h that nothing shipped or
queued covers (`events.uncovered[]` **or** that day's `new-on-site` sheet) is
drafted **that day**, as `news:<event-slug>` with `utm_campaign = news`, *instead
of* the planned subject. A reserve's named fallback is the **no-news branch** —
what the day takes when no moment arrived, never a claim that outranks one.

**One narrowing, new this fortnight: a 🧪 VARIANT day is NOT news-displaceable.**
A variant beat ships at `16:00Z` and is therefore drafted the day before; a news
pair is never drafted a day early, so displacing a variant day would hand it a
5-hour draft→merge round trip and re-seed exactly the cap lag 02b exists to
avoid. News landing on 12-02, 12-04 or 12-07 goes to the **next reserve**
(12-06 or 12-09) instead. Control days, thread heroes, launch days, timeline
days and the 12-13 beat are all displaceable as normal, and a displaced launch
beat slides one day with the rest of the arc behind it. Record the chain in the
item's `why`; a daily run may not edit this file, so that `why` is the record
until the next weekly run reconciles it.

The gates do not move: a news draft still clears `timely` ≥4, `total` ≥21, the
judge's four floors and `check-drafts`. Two failed passes and the day takes its
planned subject — the branch, not a preference.

### Rule C — the X half may not open on the IG half's opening clause

> The X half is written FIRST, as its own post, and its **first sentence is a
> different sentence** — not the Instagram opener with different punctuation.
> Different first three words, minimum.

**It held on all six pairs this week** (strategy §2's sibling rule, PR #7101) —
and on none of them did the two halves share an opening clause, against two that
did the week before. No checker enforces it yet (the code half of ask #6539 is
still queued behind #7217), so the beat text stays the enforcement. Restate it in
every pair's `why`.

---

## Ledger

| State | Value |
|---|---|
| **Posting rate, week to 11-29** | **6 pairs / 12 items, 0 failed** — a second consecutive full-rate week, and the first time this account has had two in a row. One dark day: **11-28**, whose beat was never drafted (and which, by accident, is the only reason the eight-beat midnight cascade stopped). |
| **Reach, and the honest month-over-month number** | **October: 16 measured IG posts, total reach 26, 13 of 16 non-zero. November: 19 measured, total reach 5, 5 of 19 non-zero.** Age-matched — November 1-9's posts were 20-28 days old at fetch, like October's 30 — it is **2 across 8 posts**. So reach fell roughly 6× on a 25% higher posting rate. At reach ≤4 every one of these numbers sits inside the noise of a 4-follower account, and the honest reading is not "November's captions were worse": it is that **reach has never left single digits and did not respond to doubling supply.** Followers: **IG 4 · X 1 · FB 11**, flat a ninth week. |
| Cycle month | **2026-12** (`monthNumber` = 4) for 12-01 onward; 11-30 is November's last day and its beat is already queued. |
| **December windows + angles** (`angle = ANGLES[(4 + threadIndex) % 5]`, recomputed this run, same result as 11-23) | Decode 12-01→05 `quiz-poll` · Clue Web 12-06→10 `origin-story` · Runway 12-11→15 `single-best-item` · Blank Spaces 12-16→20 `interactive-challenge` · Taylor's Version 12-21→25 `behind-the-data` · End Game 12-26→30 `quiz-poll`. **Two land in this window:** Decode on **12-01**, Clue Web on **12-10**. Runway's window opens 12-11 but its hero belongs to the **12-14 run** — three of its five days are already spoken for by the launch arc, the timeline minimum and her birthday, and a hero squeezed onto a boundary day is how 11-12's Runway attempt died. |
| **Thread progress — November: 6 of 6, all six landed** | Decode 11-02 · Clue Web 11-06 · Blank Spaces 11-17 · Taylor's Version 11-21 · Runway 11-23 (make-good) · End Game 11-26. **First complete month since the rotation started**, and the thing this desk should be proudest of in November. |
| Lens IDs (`packages/experience/src/lenses.ts`) | Decode `hidden-clues` · Clue Web `easter-eggs` · Runway `fashion` · Blank Spaces `love-story` · Taylor's Version `taylors-version` · End Game `the-proposal` |
| Mode deep links (`packages/experience/src/deepLink.ts`) | `threads` · `mood` · `clownbot` · `community` · `merch`. **Mood lands on `/?mode=mood`** (strategy §1(d), corrected 2026-10-12). `?mood=` is not a thing and never was. |
| **🚀 Launch arc — `launch:news-surface`, all four beats in this window** | The site's live-news layer, live on production, promoted for the first time. Day 0 → **12-03**, +2 → **12-05**, +4 → **12-07**, +8 → **12-11**. Placed by the 11-23 run on evidence that passes §1(a)'s "a fan could notice without being told" test: [#6976](https://github.com/JW-Incorporated/swift2/pull/6976) put live stories into site search under a News group (before it, **none** of 6 probed live headlines were findable), [#6992](https://github.com/JW-Incorporated/swift2/pull/6992) gave them filter-chip tags, [#6989](https://github.com/JW-Incorporated/swift2/pull/6989) added outlet names. Every later beat is **gated on the beat before it having actually posted**. |
| **No new user-visible ship this week** (§1(a) check, done) | 87 PRs merged 11-23 → 11-30 and not one is a fan-noticeable feature: the two closest are [#7155](https://github.com/JW-Incorporated/swift2/pull/7155) (Clue Web era-pill contrast) and [#7116](https://github.com/JW-Incorporated/swift2/pull/7116) (photo-pool fix), both invisible unless you are told. So the arc in flight carries the month and nothing new is scheduled. |
| **`launch:photo-viewer` — its condition is MET, and it still waits** | The 11-16 plan set a condition: place day 0 on the 11-30 run if ≥5 pairs posted in the week to 11-29. **6 pairs posted — the condition is met and I am saying so rather than quietly re-deferring it.** It waits anyway, for one reason only: §1(a) runs **one arc at a time** and `launch:news-surface` has all four of its beats inside this window. It is the **next arc**, and the 12-14 run places day 0 unless a genuinely new user-visible ship beats it. |
| Launch backlog, in order behind it | photos + focal program (#762) → `launch:community-engine` (when it ships — invariant 6 forbids teasing it) → shoppable Runway looks → the rumor tier. `launch:shop-the-look` stays closed at 3 of 4; `launch:mood-chat` stays closed at 1 post. |
| **Mood beat — December's is PLACED, on 12-08** | November's shipped 11-03. December's is **`mood:chip-spotlight`** — the one format in §1(d)'s table that has never shipped (`chip-poll` and `result` both have; `era-match`, which shipped 11-03, is not in the table at all and is a drift this run is not repeating). One beat, not three. |
| **Blank Spaces timeline — permanent weekly minimum** | Week of 11-30: **12-04**. Week of 12-07: **12-12**. Chapters shipped, in order: early solo years (09-17) → Joe Jonas 2008 (10-01) → Fearless solo 2008 (10-22) → Back to December / Lautner (10-29) → John Mayer (11-04) → Jake Gyllenhaal (11-20) → **Harry Styles (11-27)**. Seven of the lens's own eighteen entries. *(Correction to the 11-23 ledger, which listed Harry Styles as shipped 09-21: no timeline item exists for 09-21 — it shipped once, on 11-27.)* Take chapters in the lens's own order, name the chapter in each item's `why`, verify every person, date and quote against the Vault first. Confirmed-only; no rumor-stage relationship claim, ever. |
| **📰 News reserves — 1 per week this fortnight, and that is a cut I am flagging** | **12-06** (week of 11-30) and **12-09** (week of 12-07), down from two a week. The arc takes four days, the two thread heroes take two, the two timeline minimums take two, Mood takes one and her birthday takes one — that is 10 of 13 plannable days before a reserve is placed. **Mitigation, so the §1(e2) throughput floor is still reachable:** nine of the thirteen beats stay news-displaceable under Rule B (everything except the three variant days), so the floor of ≥3 moments reaching both platforms inside 48h is carried by the two reserves plus seven displaceable beats rather than by reserves alone. Each reserve carries a named fallback and **the fallback is ALWAYS drafted** (PR #6321). Never drafted a day early. |
| **🗂️ The open site-moment queue — seven moments, in Rule 0's order** | Computed this run from every `new-on-site` sheet 11-16 → 11-27 against `social/posted/` + `social/queue/`. **Placed below:** voice trademark (11-27) → **12-02**; iHeartRadio speech (11-26) → **12-06** fallback; Big Machine opens (11-25) → **12-09** fallback. **Unplaced, in priority order for any freed or displaced beat:** (4) the 2026 AMAs, eight nominations and no wins (11-26); (5) five nods for the 2027 Grammys, a fifth straight AOTY (11-17); (6) a Swiftie wins Michigan's Senate seat and reviews Showgirl (11-16 — **no political commentary of any kind**, it is about a Swiftie being a Swiftie, and if that line cannot be held cleanly in both halves, drop it); (7) one show in 2017, Super Saturday Night in Houston (11-16). The CMA-stage moment is **covered in substance** by the 11-21 pair even though its id never appears in a posted file — do not draft it again. |
| 🧪 **Experiment 02 — read out 2026-11-30 as UNREADABLE. 02b opens here.** | The full readout is in strategy §3 and is not re-argued: all four pre-committed outcomes presuppose the arms went out at different hours, and they did not. Two of three variant beats posted **eight hours late, after midnight**, the third was never drafted, two of three controls also crossed midnight, and **five of the five items that shipped left within 25 minutes of `00:00Z`** — the hour was *more* uniform than the baseline week it was testing. The instrument never ran; the cause was the cap cascade, not the design. **02b carries the hypothesis, metric and all four outcomes over unchanged** and fixes the delivery: a clean-day precondition, each arm drafted the day before, no arm on a reserve. |
| 🧪 **02b arm assignment, placed by this run** | **Variant `16:00Z`: 12-02, 12-04, 12-07. Control `22:00Z`: 12-03, 12-05, 12-08.** Alternating, variant-first, across the first six arm-eligible days of 12-01 → 12-14. **12-01 is deliberately NOT arm-eligible**, and the reason is written down so the next run does not re-place it: an arm must be drafted by the previous day's 11:00Z run, the 11-30 run has already fired, and a 12-01 variant would have no draft-ahead window at all. Variant days are marked **draft-ahead eligible** and MUST be drafted by the prior day's run; control days sit at §2's default hour and may be drafted same-day. Readout: the **12-14 run**, which discards any arm item whose `postedAt` is more than 30 minutes from its `scheduledAt`, and declares 02b unreadable if fewer than 2 variant and 2 control survive. |
| **Standby subject — one per week, era-agnostic** (§2 "No dark day") | Week of 11-30: **Keltie Knight on Taylor's kindness when she was her backup dancer at the 2009 VMAs** ([intake #6941](https://github.com/JW-Incorporated/swift2/issues/6941), People, Nov 16) — first-person, on the record, warm; **feel first:** what it means that the stories people who worked with her tell are *these* stories. Week of 12-07: **a new insect species named after her, `Swiftiephylus taylorae`** ([intake #7040](https://github.com/JW-Incorporated/swift2/issues/7040), Science News Explores, Nov 20) — **feel first:** the pure absurd joy of a scientist naming a bug after her. Both carry **no era note** (they draw the general pool), campaign family `heartbeat`, and link rule: search the site for an `/?item=` for the moment, else the relevant `/?era=` page, **never a bare domain**. One per week: once spent, the next undraftable day is a real gap and is flagged as one. |
| Openers — computed from the real posted bodies, 11-17 → 11-29 | **24 distinct 6-word openers across 24 items — a clean sweep**, against a ≥12-per-14-days target ✅, and the second week running it is backed by shipped items rather than dark days. First-word tally: `the` ×4, `a` ×3, `three` ×2, `my` ×2, `so` ×2, `nobody` ×2, `i` ×2, all others ×1. **Off the menu this fortnight, on top of the code gates:** opening on the definite or indefinite article (`the`/`a` have carried 7 of 24 and are the only real repetition left), any bare date-stamp or *"<n> years ago"* opener, opening on a quoted song title, any first sentence whose subject is a fact rather than a feeling, and any X opener sharing the IG opener's first three words (Rule C). |
| Media mix, last 14 days | **24 photo / 24 media-carrying = 100%**, target ≥70% ✅. Zero era tiles, zero undeclared media, zero `site-screen` posts, zero text-only X posts. The gate is holding. |
| **⚠️ Photo supply — the usable pool shrank by a quarter and Showgirl is now at ZERO** | **392 in the library, 169 never-used** (from 531 / 314 last week). The drop is not attrition: [#7116](https://github.com/JW-Incorporated/swift2/pull/7116) stopped the pool offering video stills that `check-drafts.mjs` always refused, so last week's number was partly fictional and this one is real. 176 of the never-used sit outside Instagram's 0.8–1.91 aspect window and can never ship. **`the-life-of-a-showgirl` is `exhausted: true` — 0 total, 0 unused, down from 7 of 7** — and `tortured-poets` has **2**, both under §2's ≥3 floor for writing an era note. So **neither era may be named on any beat in this window**, which matters because almost every current-news subject wants a Showgirl photograph: every 2026-dated beat below ships an off-era concert photo instead. Tracked on [#7073](https://github.com/JW-Incorporated/swift2/issues/7073) and [#6644](https://github.com/JW-Incorporated/swift2/issues/6644), both open, and named in Marjorie's own 12-01 plan. Eras with ≥3 never-used and therefore nameable: `midnights` 30 · `speak-now` 18 · `1989` 14 · `debut` 9 · `red` 9 · `evermore` 8 · `lover` 8 · `reputation` 8 · `fearless` 6 · `folklore` 5. `concert-photo-sourcing`'s last run: **success** (2026-11-30T21:39Z). **Exactly one era is named below** — `debut`, on 12-09. |
| **📉 The judge dimension nobody has been watching: `mediaEarnsItsPlace`** | Across all 24 items of the fortnight, four of five self-scored dimensions sit high and steady — `onStrategy` 4.71, `specific` 4.63, `onVoice` **exactly 4 on all 24**, `notEmbarrassed` **exactly 4 on all 24** — and `mediaEarnsItsPlace` averages **3.33, scoring exactly 3 on 16 of 24**. It is the only dimension anywhere near its floor, and the cause is structural rather than lazy: the pre-compute picks the next never-used photo by era and aspect ratio, so a beat about a voice trademark or a museum announcement gets a generic Eras Tour concert photo and the caption has to pretend it is relevant. (The matching pair of readings is also worth saying out loud: a dimension that returns exactly 4 on 24 consecutive items is not measuring anything.) This is this week's ask of Marjorie. |
| Fast lane | **0 drafted, 1 declined, 0 expired** this week scoped by `createdAt` ≥ 2026-11-23 (the T6 note: drafted intents stay in `social/inbox/` with a `queueFiles` array; only declines and expiries move to `closed/`). The decline was a standing in-stock catalogue blanket — *"Fails the timely floor (scored 2 of 5, needs 4): the facts are a standing in-stock $15 catalogue blanket with no drop window"* — which is the gate working, not a drafting gap. Separately, **the 129 open merch intents this ledger carried last week have all expired and moved to `closed/`** (310 expired lifetime), leaving **10 open**, all merch created 11-30. Expiry is the normal outcome for a full store sync and I am not drafting an ornament out of one. |
| Reddit non-promo contributions | **0 / 20**, unmoved for a sixth week; the scorecard records no Reddit prompts resolved. Blocked on [#6089](https://github.com/JW-Incorporated/swift2/issues/6089) — **43 days unclaimed**, outside Austin's auto-build scope, waiting on a founder "Plan approved" comment that Marjorie's own plan already carries, and which her 12-01 review now calls dormant pending the owner's keep-or-pause answer. I am not asking for the same click a second time. Until the threshold is genuinely met and modmail-checked, **every Reddit task stays a zero-link contribution** (growth-plan §7). |
| IG Insights | **Not asked for again, same decision, fifth month.** The trigger in §3 is a trailing-7-day median IG reach of ≥10; this week's trailing-7-day total reach across 12 posts is **3**. A top-3-by-reach paste would rank a 1, a 1 and a 1. |
| Founder tasks | **None filed this week** — the sixth, and deliberately. The two things that genuinely need the owner (the Facebook Page posting setting, [#5820](https://github.com/JW-Incorporated/swift2/issues/5820) / HUMAN-ACTIONS #138, slipped a sixth week; and the stranded-draft decision, HUMAN-ACTIONS #153) are **both already carried in Marjorie's 12-01 plan under "needs the owner"**, and asking for the same click from two desks in one week is how the whole lane gets ignored (invariant 15: ~15 min/week). |
| Crisis stop | **Not active.** No founder "stop posting" outstanding anywhere Tree can see — no brief comment, no issue, no PR comment. *(`gh variable list` still returns `403 Resource not accessible by integration` to this runner's token, so `SOCIAL_FREEZE` could not be read directly; inferred from `docs/ops/switch-ledger.md` carrying no freeze row and from the poster having shipped 12 items this week, which a freeze would have stopped.)* |
| Social event mode | **`normal`** — the `prepare` job's sensor returns `{"mode":"normal","kind":null,"id":null,"windingDown":false,"blendTier":null,"reservedBeats":0}` and `events.uncovered[]` is empty. No live countdown and no live theory, so **no beats are reserved for event coverage** and the 14 days below are ordinary rotation. |
| **🗓️ `SCHEDULED EVENT` lines — none this window, checked again** (issue [#7012](https://github.com/JW-Incorporated/swift2/issues/7012)) | I read every intake issue filed 11-20 → 11-30 for a pre-announced, dated event landing between 11-30 and 12-13. **There is not one.** The CMAs and the AMAs are over, the 2027 Grammys are in February, and the MFA Boston exhibit opens April 2027. **The one I know about and still cannot book:** THR's Women in Entertainment gala, where Taylor receives the 2026 Sherry Lansing Leadership Award from Greta Gerwig — confirmed and announced ([intake #6814](https://github.com/JW-Incorporated/swift2/issues/6814)) but the date is **TBD** ("typically early December", and the intake explicitly says do not invent one). It plausibly lands inside this window; the award subject itself already shipped on 11-24, so a fan has the story either way. The moment a date is sourced, the run that sees it writes the line — a daily run cannot, because only the weekly run may edit this file. **Her birthday on 12-13 is NOT written as a `SCHEDULED EVENT`**: the format requires a sourcing intake issue and it is not a performance, release, premiere, awards show or announcement. It is a planned beat instead, and it is the last beat below. |
| Lessons ledger | **Unchanged by this run, and computed rather than eyeballed.** No `social/feedback/2026-W48.jsonl` or `W49.jsonl` exists and `rejections` in the pre-compute is `[]`, so there are **zero `edit`/`reject` rows to attribute** — no new rules, no increments, no reactivations. `findCodifiableRules` returns `[]` (`lessons.autoCodify` is `false`; L003 carries `Codify: #6890`). `findRetirableRules` returns `[]`: L002 is **7 weeks quiet across 7 briefs** against an 8-week / 10-brief window, so it stays active one more week. Rule 0, the `22:00Z` move and the cascade breaker all came from this desk's own audit and from Marjorie's asks, not from founder feedback, so they are **strategy** and not lessons. |

---

## 2026-11-30 (Mon) — ✅ COVERED BY QUEUE · Tree run day + November review

- **Already drafted and merged on `main`:**
  `social/queue/heartbeat-event-news-mfa-boston-eras-collection-2026-11-30-{ig,x}.json`,
  campaign `heartbeat:event-news:mfa-boston-eras-collection:2026-11-30`,
  **`23:00Z`** — the old hour, drafted before today's change, and **left exactly
  as it is**.
- **Do not plan or draft over this date.** A queued pair is committed work; a
  second campaign on the same day would trip the per-platform daily cap and one
  of the two would be skipped — which is precisely how the eight-beat cascade
  started on 11-21.
- A beat is covered **only** by a queue file merged on `main` that you can `ls`.
  An open `tree/draft/*` PR covers nothing (it cost two dark days on 11-14/15).

## 2026-12-01 (Tue) — Decode thread hero, December (window 12-01→05)

- **`22:00Z`** · mint `campaign` = **`thread:hidden-clues:quiz-poll:2026-12-hero`**
- **`utm_campaign` = `thread`** — the text before the first `:`, pasted verbatim
  (Rule 6a).
- **Link:** `/?lens=hidden-clues` with
  `?utm_source=<platform>&utm_medium=social&utm_campaign=thread`.
- **🔴 Cap check first, and this is the one day of the window where it really
  bites.** Last night's queued pair is scheduled `23:00Z` on 11-30 with only two
  poster attempts before midnight. **Before drafting, check `social/posted/` for
  an item dated 2026-12-01 on either platform.** If the MFA pair spilled into
  today, **today's beat is not drafted** — the spilled item is today's post, you
  record it as covered-by-spill in the PR body, and this hero moves to the first
  free day after it (12-02 is a variant day and is not available, so it is
  **12-06's reserve**, ahead of that day's fallback). One beat lost once beats
  every beat running a day late forever.
- **No `experiment` object.** 12-01 is not arm-eligible — see the ledger.
- **Angle `quiz-poll`:** ask the reader one question with a real answer that
  exists in the lens, and make the answer findable in under a minute on a phone.
- **Feel first (Rule A):** the particular smugness of having spotted a clue
  before it paid off. First sentence is that feeling, in first person — not the
  question, and not a number.
- **Then the detail:** the question itself, concrete, with a verified answer. The
  pre-compute hands this lens's **sourced** counts (42 clues · 24 confirmed · 18
  theory · earliest plant 2014-08-04 · densest era `lover` at 12 · longest gap
  "The Karma graffiti", 2 years) — quote those as-is, never round or extrapolate,
  and verify anything else off the live lens.
- **No era named** — the lens is cross-era and the pre-compute picks.
- **X half: written FIRST, as its own post, Rule C applies** — and for a quiz the
  two halves ask for *different* things, never the same question twice.

## 2026-12-02 (Wed) — 🧪 VARIANT 1 `16:00Z` · site moment: the voice trademark · draft-ahead REQUIRED

- **`16:00Z`** (variant; both halves of the pair on the same `scheduledAt`, never
  one of each) · mint `campaign` =
  **`heartbeat:site-moment:voice-trademark:2026-12-02`**
- **`utm_campaign` = `heartbeat`**.
- **Link:** `/?item=vault-tloas-hey-its-taylor-swift-taylor-files-to-trademark-her-voice-and`.
- **🔴 DRAFTED BY THE 12-01 RUN, not by 12-02's.** This is the whole point of 02b:
  a `16:00Z` slot drafted at 11:00Z the same morning has a 5-hour draft → judge →
  `social-tree-approve.yml` → merge round trip and loses the race. Drafted a day
  ahead it is ~29h from the stamp — inside both `lib/queue.mjs`'s 48h
  `isStaleApproved` sweep and the approve workflow's 48h `scheduledAt` refusal,
  and nothing like the 54.6h that killed the 2026-10-03 Mood pair.
- **Clean-day precondition:** if at draft time `social/posted/` already holds an
  item for 2026-12-02 on either platform, **this day drops out of the experiment**
  — draft it as an ordinary beat at `22:00Z` with **no** `experiment` object and
  say so in `why`. A cap-blocked post cannot test an hour.
- **Carry the `experiment` object on both items, verbatim:**
  `{"hypothesis": "Experiment 02's arms never went out at their assigned hours - five of five shipped items posted within 25 minutes of 00:00Z, held by the one-per-platform-per-UTC-day cap; the hour is still the one variable never varied", "variant": "hour-16z-b", "metric": "instagram reach per post, read as 0 vs non-zero, and only for items whose postedAt is within 30 minutes of scheduledAt"}`
- **Rule 0 subject, newest open site moment (11-27).** **Feel first:** the
  delighted absurdity of needing a legal filing to own the sound of your own
  voice saying your own name. First sentence is that, in first person.
- **Then the detail:** what she actually filed for, off the moment record,
  quoted exactly or not at all. **Not legal commentary** — no claims about what
  the filing will or won't achieve, no speculation about who it is aimed at.
- **No era named** — the subject is 2026 and Showgirl is exhausted (ledger); the
  pre-compute picks from the general pool.
- **Not news-displaceable** (Rule B's narrowing). News today goes to 12-06.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-03 (Thu) — 🚀 `launch:news-surface` DAY 0 · 🧪 CONTROL 1 `22:00Z`

- **`22:00Z`** · mint `campaign` = **`launch:news-surface:day0`**
- **`utm_campaign` = `launch`**. **No `experiment` object** — a control beat
  carries none; the control arm *is* §2's default hour.
- **Link:** the live-news surface itself — `/?item=<a current live story's id>`
  for a story a fan would actually want, picked off the site that day. Never a
  bare domain, never `/?mode=` for this.
- **The subject, stated plainly:** the site carries Taylor news as it happens,
  and as of last week you can **search** for it and reach it under the feed's
  filters. Day 0's job is the surface existing at all; 12-05 is the searching.
- **Feel first:** the relief of one place that just has it — no scrolling four
  apps to find out whether the thing you heard is real. First sentence is that.
- **Then the detail:** one concrete, verified thing about the surface — **count
  it off production before writing it.** Production had 42 live items when #6976
  was measured on 11-18; that number moves, so check it or pick a statement that
  does not depend on it.
- **Media:** the pre-compute's photo tile leads. **There is still no committed
  `/social/library/` screenshot of this surface** (the library has thread, era,
  mood and merch screens, nothing for news), so this beat ships
  `mediaKind: "photo"` — do **not** invent a `site-screen` path that does not
  exist, and never fall back to an era tile.
- **Honesty rail (invariants 6 and 13):** everything claimed here is live on
  production right now. Never describe search behaviour you have not tried, and
  never claim the site is faster or more complete than a fan can verify in a
  minute.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-04 (Fri) — Blank Spaces timeline (week of 11-30 minimum) · 🧪 VARIANT 2 `16:00Z` · draft-ahead REQUIRED

- **`16:00Z`** (variant; same `scheduledAt` on both halves) · mint `campaign` =
  **`timeline:love-story:<chapter-slug>:2026-12-04`**
- **`utm_campaign` = `timeline`** — **not** `thread`. Four `timeline:` items were
  mis-tagged `thread` in the week to 11-01 and vanished into the "other" bucket.
- **Link:** `/?lens=love-story`.
- **🔴 DRAFTED BY THE 12-03 RUN.** Same clean-day precondition and same drop-out
  rule as 12-02: already-posted day → ordinary `22:00Z` beat, no `experiment`.
- **Carry the same `experiment` object as 12-02, verbatim, on both items.**
- **Chapter:** the next unposted chapter in the lens's own order after **Harry
  Styles** (shipped 11-27). Name the chapter in `why`. **Confirmed public
  relationship history only** — verify every person, date, event and quote
  against the Vault before it reaches copy. No rumor-stage claim, no speculation,
  no countdown, ever.
- **Feel first:** whatever this chapter actually makes you feel, named plainly in
  the first sentence. Not the chapter heading, not a date, not a song title.
  **Never open "the next chapter in the blank spaces timeline…"** (spent 10-22),
  and not on `the` or `a` (ledger).
- **Then the detail:** one confirmed, dated fact.
- **Not news-displaceable** (variant day). News today goes to 12-06.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-05 (Sat) — 🚀 `launch:news-surface` DAY +2 · 🧪 CONTROL 2 `22:00Z`

- **`22:00Z`** · mint `campaign` = **`launch:news-surface:day2`** · **no
  `experiment` object**.
- **🔴 Gated on day 0 having actually shipped.** Check `social/posted/` for
  `launch:news-surface:day0`. If it did not post, **do not draft day +2** —
  draft the **week's standby subject** (Keltie Knight) instead, say so in `why`,
  and the arc restarts in the 12-14 run's calendar. An arc whose day 0 never
  landed is four posts of a story nobody heard the beginning of.
- **Link:** a live story reached *through search* — pick the story, then write
  the link as `/?item=<that story's id>`.
- **The subject:** search. Before last week the index was built from baked
  content only, so **none** of six probed live headlines could be found; now live
  stories come back under a "News" group and picking one opens the story.
  Filters reach them too.
- **Feel first:** the small satisfaction of typing half a thing you half-remember
  and having it come back. First sentence is that.
- **Then the detail:** one verified thing — **try the search yourself before
  writing it**, and name the story you actually found. Nothing claimed here is
  allowed to be untested.
- **Media:** as 12-03 — photo tile, `mediaKind: "photo"`.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-06 (Sun) — 📰 NEWS RESERVE #1 (week of 11-30)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object — a
  reserve is never an arm day, because a reserve is never drafted a day early.
- **🔴 ALWAYS DRAFT SOMETHING HERE.** Check `events.uncovered[]` and the day's
  `new-on-site` sheet per Rule B. A real, confirmed, sourced moment dated inside
  the last 48h is drafted **here** as a pair, minted `news:<event-slug>`, scored
  on the six-dimension rubric (`timely` ≥4 on its own, `total` ≥21). If there is
  not one, draft the fallback **exactly as written**. Never an empty beat
  (PR #6321).
- **This is also the landing slot for anything displaced on 12-01 → 12-05**,
  including a spilled 12-01 thread hero. A displaced beat outranks the fallback.
- **Named fallback** — mint `campaign` =
  **`heartbeat:site-moment:iheartradio-hobby-speech:2026-12-06`**,
  `utm_campaign` = **`heartbeat`**, built on new-on-site moment
  `vault-tloas-seven-iheartradio-awards-and-a-speech-about-protecting-your-`.
  **Link** `/?item=vault-tloas-seven-iheartradio-awards-and-a-speech-about-protecting-your-`.
- **Feel first:** being *told* by her, out loud, that the thing you love is
  allowed to stay yours. First sentence is that recognition, in first person.
- **Then the detail:** the award count and the one line she actually said about
  protecting your hobby from the internet — off the moment record, exactly or not
  at all. The quote is the post; do not paraphrase it into a lesson.
- **No era named** — 2026 subject, Showgirl exhausted.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-07 (Mon) — 🚀 `launch:news-surface` DAY +4 · 🧪 VARIANT 3 `16:00Z` · draft-ahead REQUIRED

- **`16:00Z`** (variant; same `scheduledAt` on both halves) · mint `campaign` =
  **`launch:news-surface:day4`** · **`utm_campaign` = `launch`**.
- **🔴 DRAFTED BY THE 12-06 RUN** — and 12-06 is a reserve, so its run drafts
  **two** days that morning: its own reserve beat for 12-06 *and* this arm beat
  for 12-07. That is the one deliberate double-draft in the window; the §2 rule
  it bends is "never drafted a day early", which binds the *reserve*, not the
  day after it.
- **🔴 Gated on day +2 having actually shipped**, same check and same standby
  fallback as 12-05 (week-of-12-07 standby: the insect species).
- **Clean-day precondition and drop-out rule:** as 12-02.
- **Carry the same `experiment` object as 12-02, verbatim, on both items.**
- **The subject:** the one thing on the surface a fan would actually use on a
  normal day — not the feature list. Day 0 was *it exists*, +2 was *you can
  search it*; +4 is **what it is like to use it when something breaks mid-week.**
- **Feel first:** the specific calm of not having to ask the group chat whether a
  thing is real. First sentence is that.
- **Then the detail:** one verified, tried-it-yourself fact.
- **Not news-displaceable** (variant day). News today goes to 12-09.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-08 (Tue) — 🎚️ December Mood beat · 🧪 CONTROL 3 `22:00Z`

- **`22:00Z`** · mint `campaign` = **`mood:chip-spotlight:2026-12`** ·
  **`utm_campaign` = `mood`** · **no `experiment` object**.
- **Link:** **`/?mode=mood`** with the standard UTM tags. `?mood=` does not
  exist and never did. "Tap Mood on longlivets.com" is prose a caption may use,
  never a substitute for the link.
- **Format `mood:chip-spotlight`** (§1(d)) — the one format in the table that has
  never shipped. The chip lives in the **caption**, not in the image; a real
  Taylor photograph carries the tile. The caption is the fan-recognition beat.
- **Quote the starter chip verbatim** from `apps/web/lib/longlive/mood-starters.ts`
  — it is approved copy and may never be reworded. *crying in the car,
  cinematically · 3am and the group chat's asleep · plotting something in a ball
  gown · feral about a bridge · cardigan weather · driving out of a small town
  for good · romanticizing a Tuesday · someone said "we need to talk" · winning,
  quietly · unhinged in the best way*.
- **🔴 Coverage rail:** evermore, Midnights, TTPD and TLOAS songs are **not
  scored yet**. Never promise "every song", never name those eras as a Mood
  result, and **run the chip through the live feature before writing the
  caption** — if its real results come from an unscored era, pick a different
  chip.
- **Feel first:** the jolt of being seen by a sentence you did not write. First
  sentence is that feeling, in first person — not the chip, not the feature.
- **Then the detail:** the chip, quoted exactly, and one true thing about what it
  actually returns.
- **No era named** — match the photo's mood to the chip, which the pre-compute's
  pick can do without an era note.
- **X half: written FIRST, as its own post, Rule C applies** — and the two halves
  do **different** things: if IG spotlights one chip, X does not ask the same
  question back.

## 2026-12-09 (Wed) — 📰 NEWS RESERVE #2 (week of 12-07)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object.
- **🔴 ALWAYS DRAFT SOMETHING HERE.** Same rule as 12-06. Never drafted a day
  early. **Also the landing slot for anything displaced on 12-07 or 12-08.**
- **Named fallback** — mint `campaign` =
  **`heartbeat:site-moment:big-machine-opens:2026-12-09`**, `utm_campaign` =
  **`heartbeat`**, built on new-on-site moment
  `vault-debut-big-machine-opens-for-business-with-a-15-year-old-on-the-ros`.
  **Link** `/?item=vault-debut-big-machine-opens-for-business-with-a-15-year-old-on-the-ros`.
- **Era: `debut`** — **the only era named in this window** (9 never-used, well
  over §2's floor of 3), and it is genuinely earned: the subject is a label
  opening its doors with a fifteen-year-old on the roster.
- **Feel first:** the vertigo of a beginning you can now see the whole shape of —
  somebody took a chance on a fifteen-year-old and everything since came out of
  that room. First sentence is that, in first person.
- **Then the detail:** who opened what, when, and her age — off the moment
  record, exactly or not at all. **Her media on this moment is `video` and this
  pipeline posts one image**, so the pre-compute's never-used photo is the image,
  exactly as on any other beat. A video-media moment is a fine *subject*; it is
  never the media.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-10 (Thu) — Clue Web thread hero, December (window 12-06→10, last day)

- **`22:00Z`** · mint `campaign` = **`thread:easter-eggs:origin-story:2026-12-hero`**
- **`utm_campaign` = `thread`**.
- **Link:** `/?lens=easter-eggs`.
- **Angle `origin-story`** (December's angle for Clue Web, computed in the
  ledger): where the practice itself *started* — the first time she hid
  something on purpose and a fan found it. Tell one origin, not the history of
  the lens.
- **This is the window's last day.** If it slips, Clue Web's December hero is
  gone — the window closes and the 12-11 → 12-15 days belong to Runway. So if a
  confirmed 48h moment lands today, the moment takes the slot under Rule B and
  **this hero moves to 12-12**, displacing that day's timeline chapter to 12-13;
  record the chain in `why`. The thread rotation outranks the timeline minimum
  only inside its own closing window, which is the one case this sentence covers.
- **Feel first:** the thrill of the first time you realised she was doing it on
  purpose. First sentence is that, in first person — never a count, never "did
  you know".
- **Then the detail:** the origin itself, verified off the live lens, with the
  date in sentence two or later.
- **No era named** — cross-era lens.
- **X half: written FIRST, as its own post, Rule C applies** — a different origin
  or a different facet of the same one, never the same sentence shortened.

## 2026-12-11 (Fri) — 🚀 `launch:news-surface` DAY +8 — the arc's last beat

- **`22:00Z`** · mint `campaign` = **`launch:news-surface:day8`** ·
  **`utm_campaign` = `launch`**.
- **🔴 Gated on day +4 having actually shipped.** Check `social/posted/` for
  `launch:news-surface:day4`; if it is not there, draft the week's standby
  (the insect species) and say so in `why`.
- **Day +8's job is the payoff, not the pitch.** Day 0 was *it exists*, +2 *you
  can search it*, +4 *what it's like to use*; +8 is **one real story the surface
  caught this week that you would have missed otherwise** — pick it off the site
  that day and link straight to it.
- **Feel first:** the small loyalty of a thing that kept being right. First
  sentence is that.
- **Then the detail:** the story, named, with its outlet — off the site's own
  source link, never from memory.
- **Media:** photo tile.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-12 (Sat) — Blank Spaces timeline (week of 12-07 minimum)

- **`22:00Z`** · mint `campaign` = **`timeline:love-story:<chapter-slug>:2026-12-12`**
- **`utm_campaign` = `timeline`**.
- **Link:** `/?lens=love-story`.
- **Chapter:** the next unposted chapter in the lens's own order after 12-04's.
  Name it in `why`. **Confirmed public relationship history only** — verify every
  person, date, event and quote against the Vault first. No rumor-stage claim,
  ever.
- **Feel first:** the feeling this chapter actually produces, in the first
  sentence. Not the heading, not a date, not a song title, not `the`/`a`.
- **Then the detail:** one confirmed, dated fact.
- **Displacement:** a confirmed uncovered moment may take this slot (Rule B rung
  5, the timeline yields last of all), with the chapter sliding to 12-13 only if
  12-13 is itself free — and it is not, so in practice a moment landing here
  **carries the chapter to the 12-14 run as a named make-good** rather than
  displacing her birthday. Record it in `why`.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-13 (Sun) — 🎂 Her birthday · the last beat of the window

- **`22:00Z`** · mint `campaign` = **`heartbeat:on-this-day:birthday-2026:2026-12-13`**
- **`utm_campaign` = `heartbeat`**.
- **Link:** search the Vault for a moment dated **December 13** and link
  `/?item=<that moment's id>` if one exists; **fall back to `/?era=debut`** if it
  does not. **Never a bare domain.** Do not invent an `/?item=` id.
- **Why this beat is fixed and is not a reserve:** it is the one date in the
  fan calendar that needs no sourcing and cannot move, it is the single biggest
  day of the fortnight on every Swiftie feed, and an account that posts daily and
  misses her birthday has failed at the only job it has. **This is also why it is
  the one beat in the window a news item does not displace** — a displaced
  birthday cannot be made good the next day.
- **Feel first:** plain, unironic love. First sentence is a fan being glad she
  was born, in first person, with no cleverness in it at all. This is the one
  beat of the fortnight where warmth beats craft and a hook shape would be a
  mistake.
- **Then the detail:** one concrete, sourced thing — verify the year and anything
  else off the moment record before it reaches copy, and **do not state an age
  unless the record gives you the year**. No wishes on her behalf, no claims
  about what she is doing today, nothing about her private life or her family.
- **No era named** — the subject is her whole life and the pre-compute picks.
- **X half: written FIRST, as its own post, Rule C applies.** Two different
  sentences of the same plain feeling, not one feeling and one joke.

---

## Review sections

**Next monthly review:** the last Tree run of **December** (2026-12-28). It
appends `## Review — December 2026` here per strategy §3 and comments the same
summary on the latest `founders-brief` issue. **What it owes an answer on:**
Experiment 02b's readout as filtered by the `postedAt` check (the 12-14 run reads
it first, and 12-28 reports what it meant), whether the launch arc's four beats
moved the one number that is rising — pageviews from our own links — and whether
`mediaEarnsItsPlace` moved off 3.

**What this plan is betting.** Last fortnight bet that the gates which still let
things through were gaps in what is *written down*, not gaps in judgement, and
Rule C was the test: it held on all six pairs. So this plan bets the next thing
up: **that the account's problem has stopped being supply or craft and is now
entirely delivery.** Two full-rate weeks, 24 of 24 distinct openers, 100% real
photographs, zero failures — and reach fell 6× month over month. Every lever in
this file is pointed at delivery now: the hour moves to `22:00Z` for four posting
attempts instead of two, the cascade breaker stops a spilled day eating the next
one, 02b finally gets its arms out at their assigned hours, and four of thirteen
beats push a surface that exists to be found. If reach is still single digits on
2026-12-28 with all four in place, this desk has run out of things it can test
and the answer is growth-plan §6's outward-reach engine, which is not ours.

**The honest ceiling, stated once.** Twelve posts, three accounts reached, four
Instagram followers, flat nine weeks. Nothing in this file fixes that and no
caption can. The calendar's job in the meantime is to be worth finding when
someone finally arrives.

---

## Review — November 2026

The monthly self-review per strategy §3. Numbers are from
`weekly-scorecard.mjs`, `social/posted/`, `social/metrics/posts/` and
`.scratch/tree-inputs.json` — none re-derived by hand.

**1. The scorecard, month over month.**

| | October | November |
|---|---|---|
| Items posted | 32 (16 pairs) | **40 (20 pairs)** |
| Days with a post | 15 of 31 | **19 of 30** |
| Failed posts | 0 | **0** |
| Measured IG posts / total reach | 16 / **26** (13 non-zero) | 19 / **5** (5 non-zero) |
| Saves · shares · likes | 0 · 0 · 0 | **0 · 0 · 0** |
| Followers, month end | IG 4 · X 1 · FB 11 | **IG 4 · X 1 · FB 11** |
| Threads taught | 4 of 6 | **6 of 6** |
| Timeline chapters | 3 | **3** |
| Mood beats | 1 | **1** |
| Launch arcs | 1 (`shop-the-look`, closed at 3 of 4) | **0** |

**The month in one line:** November shipped the most posts of any month since
August, completed all six threads for the first time ever, failed nothing — and
reached fewer accounts than October. The reach column is the month's real story
and it is not flattering to the obvious explanation: age-matched (November 1-9's
posts were 20-28 days old at fetch, like October's 30), November is **2 reach
across 8 posts** against October's 26 across 16. Supply and craft both improved
and the outcome went backwards, which is the second independent signal this
month pointing at distribution rather than content. Caveat stated plainly so
nobody over-reads it: at reach ≤4 these are single-digit counts on a 4-follower
account and every one of them is inside the noise.

**What went wrong, in one paragraph each.**

*The eight-beat midnight cascade.* From 11-21 to 11-28, every single beat posted
just after `00:00Z` instead of at its scheduled hour — eight consecutive items,
each one spending the next day's cap and pushing the following beat past
midnight. It started when the CMA event pair posted at `11-21T15:12Z` and that
day's planned `23:00Z` thread beat was left in the queue behind it, so one of
the two had to cross midnight. It only stopped because 11-28 was never drafted
at all, leaving 11-29 a free day. The cost was the whole of Experiment 02 (see
below) and eleven dark days across the month. Fixed this run by strategy §2's
cascade breaker and the `22:00Z` move, both landed in PR #7231.

*Experiment 02 produced no data.* Read out 2026-11-30 as **UNREADABLE**: all
four pre-committed outcomes presuppose the arms went out at different hours, and
five of the five items that shipped left within 25 minutes of `00:00Z` — the
hour was *more* uniform than the baseline week it was testing. Reading reach
against outcomes 1-4 on that data would be exactly the after-the-fact narration
the pre-commitment existed to prevent. Re-run as **02b** with a clean-day
precondition, each arm drafted the day before, and no arm on a reserve; arms are
placed in this calendar for 12-02 → 12-08 and read out on 12-14.

*Eight site moments never reached social.* Marjorie counted 0 of 8 open site
moments reaching Instagram or X in the week to 11-29 against 4 evergreen era
deep cuts, and she was right: the calendar named the evergreen subjects and the
drafter drafted exactly what it was given. Fixed by Rule 0 (PR #7232) — recent
site moments now outrank deep cuts on any discretionary beat, capped at one deep
cut a week, minted `heartbeat:site-moment:` so the audit can see them. This
fortnight plans **zero** deep cuts and places three site moments.

**2. The three Insights posts the founder pasted.** None — the ask has not been
filed since 2026-08 and was deliberately not filed again this month. §3's
trigger is a trailing-7-day median IG reach of ≥10; the actual trailing-7-day
total across 12 posts is **3**, so a top-3-by-reach paste would rank a 1, a 1
and a 1. The ask returns the month that median clears 10.

**3. One double down, one drop.**

- **DOUBLE DOWN — the feeling-first opener plus Rule C's separate X opening
  sentence.** It is the only change this desk has made all quarter with evidence
  behind it: **24 distinct 6-word openers across 24 items**, two consecutive
  full-rate weeks, zero failures, and six of six pairs with genuinely different
  openings on the two platforms after two pairs the week before shared a clause.
  Every beat in the next fortnight carries both rules in its own text.
- **DROP — the evergreen era deep cut.** Three of the eleven pairs shipped
  11-19 → 11-29 were decade-old deep cuts (the 2016 F1 concert, the 2016 Zayn
  duet) while eight moments the site had fronted that fortnight sat untouched —
  and a fourth, the Travis New Heights invite, *was* a recent site moment wearing
  a `heartbeat:era-deep-cut:` label, which is how the problem stayed invisible.
  Rule 0 caps it at one a week; this fortnight spends **zero**, and the seven
  open moments are queued in priority order in the ledger above.

**4. Rotation state advanced.** December's thread angles are computed in the
ledger (`angle = ANGLES[(4 + threadIndex) % 5]`): Decode `quiz-poll` 12-01→05 ·
Clue Web `origin-story` 12-06→10 · Runway `single-best-item` 12-11→15 · Blank
Spaces `interactive-challenge` 12-16→20 · Taylor's Version `behind-the-data`
12-21→25 · End Game `quiz-poll` 12-26→30. December's Mood format is
**`mood:chip-spotlight`**, the last unshipped format in §1(d)'s table, placed
12-08. The next launch arc off the backlog is **`launch:photo-viewer`**, whose
≥5-pairs condition is now met and which the 12-14 run places unless a new
user-visible ship beats it.

**5. Anything touching `docs/social/guardrails.md`.** Nothing this month. No
guardrail was approached, so there is no `founder-decision` issue to file. The
three strategy changes made this month (Rule 0, the `22:00Z` slot and the
cascade breaker, plus the sibling-opener rule on 11-23) are all in Tree's own
files and are reported, not asked.

**The judge, read across the whole fortnight** — the one number in this review
nobody had looked at before. Across all 24 items: `onStrategy` 4.71 ·
`specific` 4.63 · `onVoice` **exactly 4 on all 24** · `notEmbarrassed`
**exactly 4 on all 24** · `mediaEarnsItsPlace` **3.33, scoring exactly 3 on 16
of 24.** One dimension is sitting a third of a point off its own floor while the
rest are near the ceiling, and the cause is structural: the photo pre-compute
picks the next never-used image by era and aspect ratio alone, so a beat about a
trademark filing or a museum announcement gets a generic Eras Tour concert
photograph and the caption has to work around it. Two dimensions returning the
identical value 24 times running are also not measuring anything, which is worth
knowing about a self-score. The photo half of this is December's ask of
Marjorie; the self-score half is a thing to watch, not yet a change.
