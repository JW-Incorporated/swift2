# Social calendar — the next 14 days

**Owned by Tree** (`docs/agents/tree.md`), rewritten every Monday. **Read by
Tree's daily draft run** (`docs/agents/runner-prompts/tree-daily-draft.md`), which drafts
these slots into `social/queue/`. Nothing else may edit this file — the drafter
reading its own assignment and then rewriting it is exactly the loop this
replaces.

Strategy: `docs/marketing/social-strategy.md`. **Covers 2026-12-15 → 2026-12-28.**
Written by Tree's weekly run of **2026-12-15, a Tuesday — one day late, because
the Monday 12-14 run never fired at all** (no `routine-tree-weekly-plan` run
exists between 12-07T23:25Z and 12-15T07:08Z). Nothing went dark: the 12-07
calendar covered through 12-20 and all seven of its remaining beats shipped. That
is the 14-day window doing the exact job it exists for, and it is the only reason
a missed Monday cost nothing. Not the last run of December — the monthly review
lands on **2026-12-28**.

**This file ships alone** (strategy §2, "How the calendar ships — one PR, exactly
two files"). Its PR touches only `social/calendar.md` and
`social/calendar.brief.json`. Nothing else, ever — PR #6744 added a third file,
never merged, and cost the account eight dark days.

**No photo table, by design (W8, 2026-09-30).** The daily pre-compute
(`scripts/social/prepare-draft-inputs.mjs`) hands each beat a never-used,
Instagram-sized photo from the full ledger, ranked by how many words of the
beat's own heading and section text appear in the candidate's `altText` (#7516).
So the headings and bodies below deliberately carry the library's own vocabulary
— era names, venues, `concert`, `acoustic`, years — **and a drafter rewriting a
heading changes which photograph it gets. Leave them alone.** An era is named
below **only** where the subject is genuinely era-themed and that era has ≥3
never-used photos; everywhere else the pre-compute picks.

**Text-only X posts are BANNED** (owner, 2026-10-30; hard-gated by
`check-drafts.mjs`). Every beat is one IG + X pair on ONE image. No image, no
post — pick a different subject or skip the slot.

---

## 🕐 Read this before you draft anything — two things changed on 2026-12-15

1. **Reels, carousels and daily stories are LIVE, and not one of them is yours.**
   The owner switched them on 2026-12-14 (`docs/decisions.md`, #7769;
   `SOCIAL_VIDEO_ENABLED` / `SOCIAL_CAROUSEL_ENABLED` / `SOCIAL_STORIES_ENABLED`
   all `true` in `docs/ops/switch-ledger.md`), and `media.allowedKinds` in
   `social/strategy-params.json` now lists `reel`, `carousel` and `story`. They
   are chosen, written, drawn and judged by **`social-format-planner.yml` and
   `social-reel-planner.yml`**, each opening its own draft PR — *"the calendar is
   data; nothing queues it"* (decision 2026-12-14). **So: never plan one here,
   never draft one, and never count one as a beat.** Every slot below is still
   one IG + X photo pair, because the photo lane is the lane this file owns. The
   caps live beside yours in `strategy-params.json` (`reels` 4/week, `carousels`
   1/week, `stories` 5/week) purely so nobody has to go looking.
2. **Experiment 02b's falsifier has been answered, and the close is now
   confirmed rather than merely un-falsified.** The 12-07 ledger left exactly one
   number outstanding: `launch:news-surface:day4`, the last `16:00Z` variant arm,
   posted `12-07T16:31Z`. Its metrics row landed on 12-14T02:23Z and reads
   **`reach 0, views 0`** (`social/metrics/posts/2026-12/`). Non-zero there was
   the single condition that re-opened the hour; it is zero, so **outcome 2
   stands: the hour is not the lever.** Every one of the **21** December
   Instagram posts with a metrics row reads `reach 0, views 0`, across `16:00Z`,
   `17:00Z` and `22:00Z` alike. Do not reinstate a `16:00Z` arm and do not write
   an `experiment` object on anything in this window.

### Rule A — the feeling opens, the detail follows (strategy §1(e) Rule 5)

The caption's **first sentence carries the feeling and nothing else**: no date, no
number, no quote, no outlet name, no song title in quotes. The one concrete,
sourced detail arrives in sentence two or later. Rule 5's eight hook shapes are
shapes for the *detail*, never for the first sentence. A bare date-stamp bolted
to the front of a real feeling is still a Rule A failure.

**It broke once this fortnight, and it is worth naming because it broke in the
one slot that had the most room to be good.** 12-14's Runway hero
(`thread:fashion:single-best-item:2026-12-hero-etro-grammys`) opens on
Instagram with *"March 14, 2021, and the purple…"* — a bare date-stamp, in the
first three words, on a beat whose own calendar entry said in so many words
*"first sentence is the covetousness, in first person"* and whose ledger listed
*"any bare date-stamp"* off the menu. Nothing caught it: no checker enforces Rule
A, the independent judge passed the caption, and the date is genuinely the
detail that makes the post. It is a single miss out of 26 items and the fix is
one sentence of re-ordering, not a new mechanism — so it is carried as a
direction on every beat below rather than minted into a lesson (it is this
desk's own read of its own output, not founder feedback, and inventing a rule
from it would be inventing feedback).

### Rule B — news off a reserve is an extra post (strategy §1(e2), 2026-12-04, #7433)

A reserve day (📰) is a planned news slot: its run drafts a confirmed, sourced
moment dated inside the last 48h (`events.uncovered[]` **or** that day's
`new-on-site` sheet) as `news:<event-slug>` with `utm_campaign = news`, and its
named fallback is the no-news branch. **Every other planned beat is drafted as
planned and is never displaced for news.** News that arrives off a reserve goes
out as an extra post from the same-day event run (`extraSlot: "news"`, one per
platform per UTC day on top of the planned post, 120 minutes from any other
item). **It carried the whole fortnight:** six of the thirteen pairs shipped
12-08 → 12-14 were news extras (MFA 12-08, Patient Zero/Australia 12-09, Academy
luncheon 12-10, Carly Simon 12-11, Randy Newman 12-12, her birthday wish 12-14)
and **not one planned beat was displaced and not one item crossed midnight.**

The gates do not move: a news draft still clears `timely` ≥4, `total` ≥21, the
judge's four floors and `check-drafts`. Two failed passes and the day takes its
planned subject — the branch, not a preference.

### Rule C — the X half may not open on the IG half's opening clause

> The X half is written FIRST, as its own post, and its **first sentence is a
> different sentence** — not the Instagram opener with different punctuation.
> Different first three words, minimum.

**It held on all thirteen pairs this fortnight**, a fourth consecutive clean
fortnight (strategy §2's sibling rule, PR #7101). **`check-drafts` now enforces
it** (ask [#6539](https://github.com/JW-Incorporated/swift2/issues/6539), open
since 11-02, closed 2026-12-21): the `sibling opener` finding fails an X draft
whose first three words are its IG sibling's opening clause, compared without
case or punctuation — the window is `pairing.siblingOpenerWords` in
`social/strategy-params.json`. The beat text stays the first line of defence;
restate the rule in every pair's `why` as before, but a slip is now red CI
rather than a posted pair.

### Rule D — the link's `utm_campaign` is the campaign family, pasted (Rule 6a)

Take the item's own `campaign`, cut at the first `:`, paste that and nothing
else. `heartbeat:event-news:randy-newman-scl-award-2026-12-12` is tagged
**`heartbeat`**. The only `utm_campaign = news` in this window is on a beat whose
`campaign` itself begins `news:` — i.e. a reserve day that actually took news.
**Clean on all 26 items this fortnight**, after going wrong twice the week
before; until a checker exists, read this rule off the campaign value rather
than off what the post is about.

### Rule E — a site-story beat links the story's own page (strategy §1(e) Rule 6b; closes ask [#7749](https://github.com/JW-Incorporated/swift2/issues/7749))

Every curated moment has had its own address since 12-13 (PR
[#7680](https://github.com/JW-Incorporated/swift2/pull/7680)):
**`https://www.longlivets.com/story/<slug>`**, a real page search can index.
`/?item=` opens the same moment in the reader, but its canonical is `/`, so a
click there is worth nothing to search. Landed as PR
[#7752](https://github.com/JW-Incorporated/swift2/pull/7752) and shipped on
12-15's queued pair; carried here permanently. So:

- **Every beat below whose subject is a site moment names a `/story/` link.
  Paste it exactly as written** — each one below was fetched over HTTPS on
  2026-12-15 and returned `200`. **Never build a slug yourself**: a guessed one
  is a 404, and an `id` is not a slug. When a beat's subject comes off a
  `new-on-site` sheet instead, the row's own **`storyLink`** is the link (every
  row on the 12-15 sheet carries one).
- **`/?item=` is still right for a LIVE news story** (no slug, so `storyLink` is
  `null`), and `/?era=`, `/?lens=`, `/?mode=mood` are unchanged.
- `tree-daily-draft.md`'s "every post lands somewhere" line lists only
  `/?era=`, `/?item=` and `/?lens=`; it was written before story pages existed.
  Rule 6b and this rule govern a curated moment until that prompt line is
  updated, which is not this desk's file to edit.

---

## Ledger

| State | Value |
|---|---|
| **Posting rate, 12-08 → 12-14** | **13 pairs / 26 items, 0 failed** — the account's best week on record, beating last week's 10, and a fourth consecutive full-rate one. **Zero dark days.** Seven planned beats plus six news extras. Scorecard: **X 13 · IG 13 · FB 3 (29 total)**, failed **0**. |
| **🟢 Delivery: still fixed, second week of evidence** | Every planned beat shipped on its own day and nothing crossed midnight. The cascade breaker and the `22:00Z` slot are now two weeks clean between them; this stops being reported as news next week and becomes the baseline. |
| **🔴 Reach, and the end of the hour question** | **Still nothing, and now conclusively not about the hour.** **21** December Instagram posts have metrics rows (`social/metrics/posts/2026-12/`, fetched 12-14T02:23Z) and **every one reads `reach 0, views 0`** — `16:00Z`, `17:00Z` and `22:00Z` alike. Follower change over the scorecard's 7 days: **IG +0 · X +0 · FB +0**, flat an **eleventh** week. Fable's own growth rewrite the same day measured it from the other end: 26 visitors against 36 the week before, 26 pageviews from our links against 33, search 1 pageview (PR [#7750](https://github.com/JW-Incorporated/swift2/pull/7750)). Thirteen pairs, perfect delivery, zero accounts reached. **The problem is distribution, it is growth-plan §6's, and no caption in this file fixes it.** |
| **🎬 Reels, carousels, stories — live since 12-14, and NOT this file's** | Switched on by the owner (`docs/decisions.md` 2026-12-14, #7769): `SOCIAL_VIDEO_ENABLED`, `SOCIAL_CAROUSEL_ENABLED`, `SOCIAL_STORIES_ENABLED`, `SOCIAL_FORMAT_PLANNER_ENABLED`, `SOCIAL_REEL_PLANNER_ENABLED` all `true` (`docs/ops/switch-ledger.md`), with `reel`/`carousel`/`story` added to `media.allowedKinds`. The planners choose and film them; each opens its own draft PR; the owner clears the first 5 reels / 3 carousels / 5 stories himself and Tree's workflow may clear them after that. **This calendar plans none of them and counts none of them.** Two consequences worth stating once: (1) strategy §2's "What is out of scope" still says reels and TikTok "cannot be executed by any agent here", which is now false and is corrected this week in a separate strategy PR; (2) **Experiment 03 (video vs stills) is no longer this desk's to run** — the reel lane is about to produce exactly the comparison 03 was designed to make, with a bigger sample than a calendar beat could give it, so 03 stays dormant here and the 12-28 monthly review reads the reel lane's numbers instead of placing an arm. |
| **🧪 Experiment 02b — CLOSED, and now CONFIRMED. Do not re-open it here.** | The 12-07 ledger left the close falsifiable by one number and the 12-14 run owed the answer. It is answered: `launch:news-surface:day4` (`16:00Z`, posted `16:31Z`) reads **`reach 0, views 0`**. Non-zero was outcome 1 and would have re-opened the hour; zero is outcome 2 and the hour stays at `22:00Z` permanently. Noted for the record: that arm's 32-minute lag is outside 02b's own 30-minute discard window, so under the pre-committed filter it is discarded as unreadable — and the unreadable branch and outcome 2 prescribe the same action, so the conclusion survives either reading. **This paragraph closes the experiment for good; no future run owes it anything.** |
| Cycle month | **2026-12** (`monthNumber` = 4). Windows: Decode 12-01→05 · Clue Web 12-06→10 · Runway 12-11→15 · Blank Spaces 12-16→20 · Taylor's Version 12-21→25 · End Game 12-26→31. |
| **Thread cycle state** (`angle = ANGLES[(4 + threadIndex) % 5]`) | **Decode `quiz-poll` — SHIPPED 12-01.** **Clue Web `origin-story` — SHIPPED 12-10.** **Runway `single-best-item` — SHIPPED 12-14** (the Etro Grammys look). **Blank Spaces `interactive-challenge` → 12-17.** **Taylor's Version `behind-the-data` → 12-22.** **End Game `quiz-poll` → 12-27.** All three remaining heroes are placed below on the first comfortable day of their own window, not its last — **this is the run that decides whether December closes 6 of 6 or breaks §1(b)'s one promise**, and the three dates are the whole margin. January's cycle (`monthNumber` = 5) is the 12-28 run's to open. |
| **Blank Spaces timeline — permanent weekly minimum** | Week of 12-15: **12-21** = `rel-hiddleston`. Week of 12-22: **12-26** = `single-2010`. Shipped so far, in order: early solo years (09-17) → Joe Jonas 2008 (10-01) → Fearless solo 2008 (10-22) → Back to December / Lautner (10-29) → John Mayer (11-04) → Jake Gyllenhaal (11-20) → Harry Styles (11-27) → Calvin Harris (12-04) → **single-2013 (12-12)**. **`single-2016` is deliberately NOT taken next, and this is the reason:** it is the stretch immediately after `rel-hiddleston`, so running it seven days behind 12-21 would be writing the aftermath of the chapter we just posted — which is the one thing this lens may never do (*"never why it ended, who was at fault, or whom a song is about"*, the same ground the owner's 2026-12-14 reel exception also carves `single-2016` out of). So 12-26 takes the oldest clean catch-up instead: **`single-2010`**, the solo writing of *Speak Now*, which is about authorship and nothing else. Remaining order afterwards: `single-2011`/`single-2012`, then `single-2016` → `rel-alwyn` → `single-2023` → `rel-kelce`. **`rel-kennedy` (Conor Kennedy, 2012) stays permanently skipped on social** — a private individual, #36 blocklist. Take chapters in the lens's own order, name the chapter in each item's `why`, verify every person, date and quote against the Vault first. Confirmed-only; no rumour-stage relationship claim, ever. |
| **🚀 Launch arc — `launch:story-pages`, four beats, 12-16 / 12-18 / 12-20 / 12-24** | The fortnight's one new campaign. **Trigger:** PR [#7680](https://github.com/JW-Incorporated/swift2/pull/7680) "Give every story its own page", merged **2026-12-13** — every curated moment now answers at its own indexable, shareable address, the share button returns it, and each page carries its sources and where to read next. A fan can notice this without being told (she sends a friend one moment and it opens as a page, not as the whole site), so it clears §1(a)'s trigger test. **Day 0 is 12-16, ≥24h after live ✅. The day-0 gate is one the 11:00Z run can clear by itself** (§1(a), 2026-11-09): fetch the anchor moment's own `/story/<slug>` over HTTPS and confirm `200` plus its headline in the body — five such pages were fetched on 2026-12-15 and all returned `200`. No physical-device check anywhere in the arc. **Why this one and why now:** Fable's growth rewrite the same week marked story pages as Bet 1 shipped and turned the bet from *build it* to *get it read* ([#7750](https://github.com/JW-Incorporated/swift2/pull/7750)), and the one number on this account that is not zero is pageviews from our own links (26 last week). An arc that hands fans a link worth sending is the only lever in this file that points at the measured problem rather than at the caption. **Arc backlog behind it, unchanged:** pinch-zoom photo viewer (#831 — still blocked behind a physical-device gate, no card closed), photos + focal program (#762), shoppable Runway looks, the rumour tier. |
| **🗞️ News throughput, 12-08 → 12-14 — the §1(e2) floor is MET, and doubled** | **Six moments reached both platforms inside 48h** against a floor of ≥3: MFA Eras-collection demand (12-08), Patient Zero topping Australia's year-end search (12-09), the Academy Women's Luncheon surprise (12-10), her Carly Simon video tribute on GMA (12-11), presenting Randy Newman his SCL lifetime award (12-12), her 37th-birthday wish (12-14). All six went out as `extraSlot: "news"` extras, so **no reserve was spent and nothing planned was displaced**. The ≤3-per-rolling-7-days ceiling in §1(e2) was written for a world where news competed with planned beats for the same slot; the extra-post mechanism removed that competition on 2026-12-04 and the lane has now run at double the ceiling for a week with zero cost to anything else. **That is a strategy question, not a drafting one, and it is raised in this week's strategy PR rather than quietly ignored here.** |
| **🗂️ The open site-moment queue — Rule 0's order, computed this run** | From every `new-on-site` sheet 11-23 → 12-15 against `social/posted/` + `social/queue/`. **Placed below:** the Oscar Best Original Song qualification ([intake #7634](https://github.com/JW-Incorporated/swift2/issues/7634), Dec 11) → **12-19** fallback; her first Chiefs road game in almost three years, at SoFi (12-05 sheet) → **12-23** fallback; *Christmas Tree Farm* → **12-25**; five nods for the 2027 Grammys (11-23) → **12-28** fallback. **Unplaced and available, newest first:** Taylor at No. 23 on Forbes' 2026 Most Powerful Women (`vault-tloas-taylor-is-no-23-on-forbes-2026-list-of-the-worlds-most-power`); *Patient Zero* reaching No. 10 on Pop Airplay to tie Rihanna's record 30 top 10s (`vault-tloas-patient-zero-climbs-to-no-10-on-pop-airplay-tying-rihannas-r`); Randy Newman debuting a song about her at a secret Largo show with her in the room (`vault-tloas-randy-newman-debuts-a-song-about-taylor-at-a-secret-largo-sh` — a **different** story from 12-12's SCL award post, do not merge them); Big Machine opening for business with a fifteen-year-old on the roster (11-25); the 2026 AMAs, eight nominations and no wins (11-26). **Deliberately not planned, with reasons:** the TS13 whispers (`…-the-ts13-whispers-begin-…`) — rumour-stage, and a fan account repeating a whisper as a post is the thing guardrail 4 exists to stop; the watermarked wedding invitation and its takedown, and Ryan Fitzpatrick's top-hat anecdote — both are other people talking about her private wedding, which is #36 ground however widely it is reported; Drake overtaking her as the UK's most-streamed Spotify artist — a fan account does not need to post that she was overtaken. **Covered in substance, do NOT draft again:** the Toy Story 5 awards Q&A (12-09's beat), the Academy Women's Luncheon (12-10 extra), the SCL/Randy Newman award (12-12 extra), her 37th-birthday Instagram story (12-14 extra), the Golden Globe nomination (12-07 extra). |
| **💄 Rule 0a breakout — style & screen moments** | **(1) TV and long-form appearances, and the honest state of them.** Marjorie's ask [#7751](https://github.com/JW-Incorporated/swift2/issues/7751) is that Taylor's own talk-show appearances reach the feed within 48h, because two of three stayed site-only. **The side door is the bottleneck, not the calendar, and the evidence is this week's three declines** (`social/inbox/closed/`, 12-09 / 12-10 / 12-13): a TODAY roundup of Golden Globe nominations that is not an appearance at all, Jesse Eisenberg's Kimmel interview that merely mentions her, and a third party telling a wedding anecdote on Seth Meyers. Each was declined because its only fact is an unwatched video title. The two intents still open (`appearance-2026-12-14-*`, deadline 12-16T04:34Z) are the same shape: one is a **`#FallonFlashback`**, an archive clip of an old appearance rather than a new one. **So the fix that is inside this desk is a subject, not a gate:** 12-25 takes *Christmas Tree Farm* — the exact childhood the Fallon clip is about, on a sourced site story with a page of its own, on the one day of the year it means the most. The gate itself (a title-only intent cannot clear the specificity floor) lives in `scripts/appearance-discovery/**`, outside this desk's mutation rights, and is this week's ask of Marjorie. **(2) The THR Women in Entertainment gala looks, Dec 2** ([intake #7422](https://github.com/JW-Incorporated/swift2/issues/7422)) — still not planned, same reason as last week and it has not changed: we hold no photograph of any of it, and #7516's word-matching photo picker makes a beat about a dress we cannot show *worse*, not better. The gala reaches the feed through her **speech** instead, which ships today. |
| 🧪 **Labelled experiment, 1-in-4 budget** | **None placed, for the third fortnight, and this is now a closed question rather than a recurring judgement call.** 02b's pre-committed consequence on closing as outcome 2 was that this desk opens **no further caption-lever experiment** (hook shape, hour, hashtags) until Instagram reach reads non-zero once; 12-07's falsifier has now come back zero, so that consequence is live rather than provisional. Experiment 03 was the one sanctioned exception and the reel lane has taken it over (see the reels row above). Spending a slot on a fourth caption-lever arm would be spending it against this desk's own rule with twenty-one consecutive zeros as the evidence for keeping it. The 1-in-4 budget resumes the first run that can honestly place an arm. |
| **Standby subject — one per week, era-agnostic** (§2 "No dark day") | Week of 12-15: **Billboard's Top Artist of 2026 — her record fifth year-end crown** (`vault-tloas-top-artist-of-2026-taylors-record-fifth-year-end-crown`, 12-15 sheet, Nov 30); **feel first:** the ordinary astonishment of watching somebody do the biggest thing there is for the fifth time and still turn up for it. Week of 12-22: **Colin Farrell thanking her for licensing a song to his documentary** (`vault-tloas-colin-farrell-thanks-taylor-for-licensing-a-song-to-his-docu`, 12-15 sheet); **feel first:** the quiet generosity of saying yes to somebody else's small film when you did not have to. Both carry **no era note** (general pool), campaign family `heartbeat`, and link by Rule E — the moment's own `storyLink` off the 12-15 sheet. One per week: once spent, the next undraftable day is a real gap and is flagged as one. |
| Openers — computed from the real posted bodies, 12-01 → 12-14 | **46 distinct 6-word openers across 46 items — a clean sweep**, against a ≥12-per-14-days target ✅, and the fourth week running it is backed by shipped items rather than dark days. First-word tally across both platforms: `my` ×5, `the` ×4, `taylor` ×4, `i'm` ×4, `a` ×3, `i` ×3, `omg` ×2, `still` ×2, everything else ×1. **Instagram alone** (the surface the hard gate watches): `the` ×4, `my` ×4, `taylor` ×2, `a` ×2, `i'm` ×2, `still` ×2. **Off the menu this fortnight, on top of the code gates:** opening on `my` or on the definite or indefinite article (`my`/`the`/`a` carry 12 of 46 and 10 of 23 Instagram items — comfortably the largest repetition and the shape the first-word cap exists to catch); **`omg` and `still`**, carried forward from last fortnight at 2 of 46 each (if either reaches 4 inside a 14-day window the next run bans it in `strategy-params.json` rather than in prose — that is the stated threshold, so nobody re-litigates it); any bare date-stamp or *"<n> years ago"* opener **(this is the one that broke on 12-14 — see Rule A)**; opening on a quoted song title; any first sentence whose subject is a fact rather than a feeling; and any X opener sharing the IG opener's first three words (Rule C). |
| Media mix, last 14 days | **46 photo / 46 media-carrying = 100%**, target ≥70% ✅. Zero era tiles, zero undeclared media, zero `site-screen` posts, zero text-only X posts, zero video in the photo lane. The gate is holding. |
| **📸 Photo supply — tightening, and worth watching** | **376 in the library, 143 never-used and Instagram-sized** (from 376 / 156 last week — **13 spent, nothing added**), plus **177 never-used that sit outside Instagram's 0.8–1.91 aspect window and can never ship**. **Still exhausted: `the-life-of-a-showgirl` (0 of 0) and `tortured-poets` (1 of 1)** — both under §2's ≥3 floor, so **neither may be named on any beat**, which still bites because nearly every current-news subject wants a Showgirl photograph. Tracked on [#7073](https://github.com/JW-Incorporated/swift2/issues/7073) and [#6644](https://github.com/JW-Incorporated/swift2/issues/6644), both open. **Nameable eras (≥3 never-used):** `midnights` 30 · `speak-now` 18 · `1989` 12 · `red` 11 · `reputation` 8 · `lover` 6 · `debut` 5 · `evermore` 5 · `folklore` 5 · `fearless` 4. **`fearless` is one spend from falling under the floor** — do not name it this fortnight. **Exactly three eras are named below:** `reputation` (12-21), `lover` (12-25) and `speak-now` (12-26). |
| **Fast lane** | **0 drafted, 3 declined, 0 expired** this week scoped by `createdAt` ≥ 2026-12-08, with 2 intents still open and expiring 12-16T04:34Z. All three declines are the same root cause and it is a real gap, not the gate working: an appearance intent whose only fact is an unwatched YouTube video title, twice for clips that are not her appearance at all. Named in the Rule 0a breakout above and raised with Marjorie. Expiry is the normal outcome and is reported as a number, not as failures. |
| Reddit non-promo contributions | **0 / 20**, unmoved for an eighth week; the scorecard records no Reddit prompts resolved. Blocked on [#6089](https://github.com/JW-Incorporated/swift2/issues/6089), carried to the owner as HUMAN-ACTIONS **#160** by Marjorie's own chase. **I am not asking for the same click a third time** — it is on her card. Until the threshold is genuinely met and modmail-checked, **every Reddit task stays a zero-link contribution** (growth-plan §7). |
| IG Insights | **Not asked for again, same decision, seventh month.** The trigger in §3 is a trailing-7-day median IG reach of ≥10; the trailing 7 days are **0 across all 21 measured December posts**. A top-3-by-reach paste would rank three zeros. |
| Founder tasks | **None filed this week** — the eighth, and deliberately. The owner's queue already holds the Facebook Page posting setting ([#5820](https://github.com/JW-Incorporated/swift2/issues/5820) / HUMAN-ACTIONS #138), the awareness-lane decision (HUMAN-ACTIONS #160) and, new this week, approving the first 5 reels / 3 carousels / 5 stories on the message that shows them (`docs/decisions.md` 2026-12-14). That last one is both the most valuable thing he can do for this account right now and already arranged, in Discord, by a lane that is not this one. Adding a fourth ask would spend the ~15 min/week budget (invariant 15) on noise. |
| Crisis stop | **Not active.** No founder "stop posting" outstanding anywhere Tree can see — no status-page comment, no issue, no PR comment. *(`gh variable list` still returns `403 Resource not accessible by integration` to this runner's token, so `SOCIAL_FREEZE` could not be read directly; inferred from `docs/ops/switch-ledger.md` carrying no freeze row — it does carry five 12-14 rows switching formats **on** — and from the poster having shipped 26 items this week, which a freeze would have stopped.)* |
| Social event mode | **`normal`** — the `prepare` job's sensor returns `{"mode":"normal","kind":null,"id":null,"windingDown":false,"blendTier":null,"reservedBeats":0}`, `considered: 2`, and `events.uncovered[]` is empty. No live countdown and no live theory, so **no beats are reserved for event coverage** and the 14 days below are ordinary rotation. |
| **🗓️ `SCHEDULED EVENT` lines — none this window, checked again** (issue [#7012](https://github.com/JW-Incorporated/swift2/issues/7012)) | I read every intake issue filed 12-01 → 12-15 for a pre-announced, dated event landing between 12-15 and 12-28. **There is not one** — every one of them is a past event. **The nearest dated future event is now sourced and should stop being hunted for each week:** Oscar nominations are **expected 2027-01-21** ([intake #7634](https://github.com/JW-Incorporated/swift2/issues/7634), TheWrap), outside this window, so **the first weekly run of January writes its `SCHEDULED EVENT` line, not this one.** The Critics Choice and Golden Globe ceremonies are January/February 2027, the 2027 Grammys are February, the MFA Boston exhibit opens April 2027. |
| Lessons ledger | **Unchanged by this run, and computed rather than eyeballed.** No `social/feedback/2026-W50.jsonl` or `W51.jsonl` exists (newest is `W43`) and `rejections` in the pre-compute is `[]`, so there are **zero `edit`/`reject` rows to attribute** — no new rules, no increments, no reactivations. The three fast-lane declines and the 12-14 Rule A miss are this desk's own reads of its own output, not founder feedback, so none of them mints a rule. `findCodifiableRules` returns `[]` (`lessons.autoCodify` is `false`; L003 carries `Codify: #6890`). `findRetirableRules` returns `[]`, and **this is the last week it will:** L002 is now **10 weeks quiet** (last fired 2026-10-06) against **9 weekly-plan briefs** opened in that window, one short of the required 10 — **this PR is the tenth**, so the 12-21 run retires it on arithmetic alone. Stated here so that run does not have to re-derive it. |

---

## 2026-12-15 (Tue) — ✅ COVERED BY QUEUE · Tree run day · the Sherry Lansing Leadership Award speech

- **Already drafted, approved and merged on `main`:**
  `social/queue/heartbeat-site-moment-sherry-lansing-speech-2026-12-15-{ig,x}.json`,
  campaign `heartbeat:site-moment:sherry-lansing-speech:2026-12-15`, **`22:00Z`**,
  carrying a signed v4 `tree-auto` stamp from `social-tree-approve` (PR #7754).
- **Do not plan or draft over this date.** A queued, stamped pair is committed
  work; a second planned campaign today would trip the per-platform daily cap and
  one of the two would be skipped — which is how the eight-beat November cascade
  started.
- It is also the first shipped post to carry a Rule E `/story/` link
  (`/story/showgirl-sherry-lansing-award-speech`). Read it before drafting 12-16:
  the arc below is about exactly that address.
- A beat is covered **only** by a queue file merged on `main` that you can `ls`.
  An open `tree/draft/*` PR covers nothing (it cost two dark days on 11-14/15).

## 2026-12-16 (Wed) — 🚀 `launch:story-pages` DAY 0 — the announce

- **`22:00Z`** · mint `campaign` = **`launch:story-pages:day0`**
- **`utm_campaign` = `launch`** (Rule D).
- **🔴 DAY-0 GATE, and you must clear it before you write a word** (§1(a)):
  fetch the anchor moment's own `https://www.longlivets.com/story/<slug>` over
  HTTPS and confirm **`200`** and that the moment's own headline appears in the
  body. If it does not, this beat does not ship and the day takes the week's
  standby subject with the failure named in the PR body. No screenshot of a page
  nobody loaded.
- **What shipped, in one line a fan cares about:** every single moment on Long
  Live now has **its own page at its own address** — so you can send somebody
  one moment instead of the whole site, and it opens as that moment, with where
  the facts came from and what to read next. ([PR
  #7680](https://github.com/JW-Incorporated/swift2/pull/7680), live 12-13.)
- **Not "we shipped a thing" — "here is the thing you can now do."** The post is
  about sending one moment to one person, not about pages.
- **Anchor moment: pick a genuinely good one and link its page** — the 12-15
  sheet's rows all carry a `storyLink`; `showgirl-billboard-top-artist-2026-year-end`
  and `christmas-tree-farm-single` are both live and both `200`. **Do not use
  12-25's subject here** — that beat needs it.
- **Feel first:** the specific itch of having found something and wanting to send
  it to exactly one person. First sentence is that, in first person.
- **Then the detail:** the anchor moment, named concretely, and the fact that it
  has an address of its own now.
- **Media:** a Taylor photograph leads, as always. An Instagram carousel may ride
  a `/social/library/` screenshot of a real story page on slide 2 **only if the
  library actually holds one** — do not invent a path, and **never** put a
  screenshot on the X half (§1(a): X `site-screen` is permanently prohibited).
- **No era named** — the pre-compute picks, and it reads this beat's own words.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-17 (Thu) — Blank Spaces thread hero, December · the love-story lens · window 12-16→20

- **`22:00Z`** · mint `campaign` =
  **`thread:love-story:interactive-challenge:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=love-story`.
- **Angle `interactive-challenge`** (December's angle for Blank Spaces, computed
  in the ledger): *"open it and find the one where ___ — reply with what you
  got."* The ask has to be answerable in under a minute on a phone, and the
  answer has to actually exist in the lens.
- **🔴 This is a DIFFERENT beat from the timeline minimum, and they are four days
  apart** (12-21 and 12-26 are `timeline:love-story:*` chapters). So this one is
  about the **lens as a thing to use**, never a chapter retold: the challenge,
  the invitation, the reply. If you find yourself narrating a relationship here,
  you are writing 12-21's post.
- **Feel first:** the pull of wanting to go check something immediately. First
  sentence is that, in first person.
- **Then the detail:** the challenge itself, concrete, with a verified answer
  that exists in the lens.
- **Confirmed-only, as everywhere in this lens.** The challenge may never turn
  on a rumour, a relationship-existence claim, or anything on the #36 blocklist.
- **No era named** — cross-era lens.
- **X half: written FIRST, as its own post, Rule C applies** — and for a
  challenge the two halves ask for **different** things, never the same question
  twice. An X poll is allowed here if the platform offers one.

## 2026-12-18 (Fri) — 🚀 `launch:story-pages` DAY +2 — the how-to

- **`22:00Z`** · mint `campaign` = **`launch:story-pages:day2`**
- **`utm_campaign` = `launch`** (Rule D).
- **Literally where to tap. Assume the reader has never found it.** Open a
  moment on longlivets.com → the share button → it hands you that moment's own
  `/story/` address (`buildShareUrl`, decision 2026-12-13). Three steps, in
  order, in plain words, with no repo vocabulary anywhere in the caption.
- **🔴 Verify the tap-path yourself before writing it** — load a moment and
  confirm the share action actually returns a `/story/` address. A how-to for a
  path nobody walked is how a broken feature gets a caption.
- **Both halves pair, despite §1(a)'s table.** The arc table was written when
  `+2` was an Instagram-only slot; §2's pairing rule and
  `strategy-params.json`'s `pairing.requireBothPlatforms` govern now, and the
  previous arc shipped all four beats as pairs. The X half is a different
  sentence about the same three taps, not the caption shortened.
- **Feel first:** the small satisfaction of finally knowing where the thing is.
  First sentence is that, in first person — not an instruction.
- **Media:** Taylor photograph leads; the tap-path screens may ride later
  Instagram slides only if the library holds them. Never on X.
- **No era named** — the pre-compute picks.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-19 (Sat) — 📰 NEWS RESERVE #1 (week of 12-15)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news` — the only legitimate
  use of it in this window, Rule D)*, **or the named fallback below**
  *(utm_campaign `heartbeat`)*. No `experiment` object. Never drafted a day early.
- **🔴 ALWAYS DRAFT SOMETHING HERE.** A reserve is an assigned slot with two
  possible subjects, never a gap held open for a run that may not fire.
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:oscar-song-qualifies:2026-12-19`**, `utm_campaign` =
  **`heartbeat`**, built on [intake
  #7634](https://github.com/JW-Incorporated/swift2/issues/7634): *"I Knew It, I
  Knew You"* is on the Academy's published list of songs that **qualified** for
  the 2027 Best Original Song race (TheWrap, Dec 11). **This is the half of
  Marjorie's ask [#7751](https://github.com/JW-Incorporated/swift2/issues/7751)
  this desk can actually place.**
- **🔴 NEVER call it a nomination, and never predict one** (owner decision
  2026-12-13, `docs/decisions.md`; the news worker holds a draft that says
  "nominated" here, and so does this desk). Qualified, eligible, shortlisted —
  her song is on the list, the nominations are expected **Jan. 21** and have not
  happened. Write nothing that implies a result.
- **Link:** search the Vault for this moment's own story page and paste its
  `/story/<slug>` if one exists (`i-knew-it-i-knew-you-oscar-buzz` is live and
  `200`, and may be the right page — check that it is actually about the
  qualification before using it). If no page covers it, the live news row's
  `/?item=` is correct (Rule E).
- **Feel first:** the held breath of watching a song you love get taken
  seriously by the one room that had not weighed in yet. First sentence is that,
  in first person — not the award's name.
- **No era named** — `tloas` is exhausted; general pool.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-20 (Sun) — 🚀 `launch:story-pages` DAY +4 — the example

- **`22:00Z`** · mint `campaign` = **`launch:story-pages:day4`**
- **`utm_campaign` = `launch`** (Rule D).
- **One real result the feature produced — the proof it is good.** Take one
  story page and show what is actually on it: the moment, where every fact came
  from, and the "keep reading" that points at the next one. §1(a) calls this
  slot "example output" and it is the arc's strongest beat, because it is the
  only one where the product does the talking.
- **A DIFFERENT moment from 12-16's anchor and from 12-25's.** Good candidates,
  all `200` on 2026-12-15:
  `showgirl-billboard-top-artist-2026-year-end`,
  `showgirl-colin-farrell-slightest-touch-song-license`,
  `showgirl-sherry-lansing-award-speech`. **Paste the slug exactly; never build
  one.**
- **Feel first:** the relief of reading something about her where you can see
  exactly where it came from. First sentence is that, in first person.
- **Then the detail:** the moment itself, concretely, off its own page — and
  nothing about pages as a concept.
- **Media:** Taylor photograph leads; the page itself may ride Instagram slide 2
  only if the library holds a screenshot of it. Never on X.
- **No era named** — the pre-compute picks.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-21 (Mon) — Blank Spaces timeline · `rel-hiddleston`, the 2016 summer · week of 12-15 minimum

- **`22:00Z`** · mint `campaign` =
  **`timeline:love-story:hiddleston-2016:2026-12-21`**
- **`utm_campaign` = `timeline`** (Rule D). **Link:** `/?lens=love-story`.
- **Chapter: `rel-hiddleston`** (2016-06-15 → 2016-09-06) — the next chapter
  forward from Calvin Harris and `single-2013` in the lens's own order. The
  lens's own note is the brief: *the summer when "Getaway Car" and reputation
  were already loading.*
- **Era: `reputation`** (8 never-used ✅). The lens tags this chapter `1989` and
  `reputation` both; `reputation` is the one the story is pointing at.
- **🔴 The subject is the song and the turn, not the relationship.** Confirmed
  public history only — the dates are publicly documented (first documented
  June 15 2016; split reported September 6 2016) and both are in the lens entry.
  Verify every person, date and quote against the Vault first. **No rumour, no
  "what really happened", no retelling of how it was talked about at the time,
  and nothing about either person's private life.** What a fan gets from this
  chapter is *"Getaway Car"* — write that.
- **Feel first:** the strange satisfaction of knowing a song was already being
  written while everyone was looking at something else. First sentence is that,
  in first person — not a date, not the song title in quotes.
- **Then the detail:** one confirmed, dated fact, and the song named after the
  feeling rather than in front of it.
- **Not displaced by news** (Rule B). A moment landing today goes out as an
  extra post.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-22 (Tue) — Taylor's Version thread hero, December · the taylors-version lens · window 12-21→25

- **`22:00Z`** · mint `campaign` =
  **`thread:taylors-version:behind-the-data:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=taylors-version`.
- **Angle `behind-the-data`** (December's angle for Taylor's Version, computed
  in the ledger): one number off the lens that only makes sense once somebody
  explains it. The number is the hook; the thread is the byline, not the
  subject. **Do not survey the lens and do not count its entries.**
- **🔴 Pick the number off the live lens and verify it there** — a
  behind-the-data post whose figure came from memory is the single worst thing
  this angle can produce, and the angle has no cover if the number is wrong.
  One number, stated once, sourced in the lens.
- **Feel first:** the small jolt of a number landing differently once you know
  what is behind it. First sentence is that, in first person — **not the
  number**, which is the detail (Rule A).
- **Era:** name it **only** if the chosen entry belongs to an era with ≥3
  never-used photos (`midnights` 30 · `speak-now` 18 · `1989` 12 · `red` 11 ·
  `reputation` 8 · `lover` 6 · `debut` 5 · `evermore` 5 · `folklore` 5).
  **Never name `tloas`, `tortured-poets` or `fearless`** — the first two are
  exhausted and `fearless` is one spend off the floor. If the entry you want is
  a *Fearless (Taylor's Version)* one, that is fine as a **subject** — just do
  not name the era, and let the pre-compute pick.
- **Tile:** a Taylor photograph leads. A `/social/library/` screenshot of the
  lens may ride Instagram slide 2 **only** if the library actually holds one —
  do not invent a path.
- **X half: written FIRST, as its own post, Rule C applies** — a different facet
  of the same number, never the caption shortened.

## 2026-12-23 (Wed) — 📰 NEWS RESERVE #2 (week of 12-22)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object. Never
  drafted a day early. **🔴 ALWAYS DRAFT SOMETHING HERE.**
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:sofi-road-game:2026-12-23`**, built on the 12-05
  `new-on-site` sheet ([intake
  #7452](https://github.com/JW-Incorporated/swift2/issues/7452)). **Link**
  `https://www.longlivets.com/story/showgirl-chiefs-rams-sofi-first-road-game`
  (Rule E; fetched 2026-12-15, `200`).
- She went to the Chiefs–Rams game at SoFi Stadium with Dakota Johnson, MGK and
  Alana Haim — **her first road game in almost three years.** Carried over from
  12-18, where the launch arc took the slot.
- **This is the light one in a heavy fortnight**, and it should read like it: a
  friend group in a box at a football game. **Feel first:** the ordinary delight
  of her just going out with her friends. First sentence is that, in first
  person.
- **Then the detail:** the stadium, the match-up and who she was with, off the
  moment record exactly — and **nothing at all about her marriage, her family,
  or anything a camera caught that the record does not state as fact.**
- **No era named** — `tloas` is exhausted; general pool.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-24 (Thu) — 🚀 `launch:story-pages` DAY +8 — the callback

- **`22:00Z`** · mint `campaign` = **`launch:story-pages:day8`**
- **`utm_campaign` = `launch`** (Rule D).
- **Tie it to a fan use-case and invite a reply** (§1(a)): *which moment did you
  send somebody?* The arc's X-led beat — write the X half first and let it
  carry the ask, with the Instagram sibling as its own post rather than an echo.
- **🔴 Do not quote or screenshot a reply.** §1(a)'s optional +14 beat is the
  only slot that may do that, it needs real replies and the creator's
  permission, and this account has had neither. If no replies arrive, the arc
  closes complete at four and nothing is owed.
- **Feel first:** the pleasure of having one moment you keep handing to people.
  First sentence is that, in first person, and it is about *her*, not about us.
- **Then the detail:** one named moment, with its own page, as the example of
  what you would send.
- **Media:** a real credited Taylor photograph on both halves (§1(a): the
  callback takes a photo, never a screenshot).
- **No era named** — the pre-compute picks.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-25 (Fri) — 🎄 Christmas Day · *Christmas Tree Farm*, from the girl who literally grew up on one

- **`22:00Z`** · mint `campaign` =
  **`heartbeat:site-moment:christmas-tree-farm:2026-12-25`**
- **`utm_campaign` = `heartbeat`** (Rule D).
- **Link:** `https://www.longlivets.com/story/christmas-tree-farm-single`
  (Rule E; fetched 2026-12-15, `200`).
- **The one fixed beat of this fortnight, and the warmest slot of the year.**
  The holiday single out **Dec. 6, 2019**, written days earlier, with a
  self-directed video cut entirely from real Taylor-family home movies shot at
  the Pennsylvania tree farm where she grew up — sledding, Santa visits, a young
  Taylor unwrapping her first guitar on Christmas morning. Every fact in the
  moment record (`supabase/seed/content/lover.mjs`,
  `christmas-tree-farm-single`); sourced to Billboard and the song's own record.
- **This is also the honest answer to Marjorie's ask
  [#7751](https://github.com/JW-Incorporated/swift2/issues/7751)** — the Fallon
  `#FallonFlashback` clip that prompted it is Taylor talking about growing up on
  that exact farm. The clip itself is an unwatched archive title and cannot
  carry a post; the moment behind it is sourced, dated, on the site and has a
  page of its own, and it lands on the one day it means the most. **Do not cite
  the YouTube clip as a source** — cite the moment record.
- **Era: `lover`** (6 never-used ✅) — earned: a Lover-era standalone single.
- **Feel first:** the specific ache of a Christmas song by somebody who actually
  had that Christmas. First sentence is that, in first person — **no date, no
  chart position, and not the song title in quotes** (Rule A; this is precisely
  the shape 12-14 got wrong).
- **Then the detail:** the home movies and the farm, off the moment record
  exactly. **Nothing about her family as people**, nothing about where anyone
  lives now — the video is the subject, the childhood is the feeling.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-26 (Sat) — Blank Spaces timeline · `single-2010`, writing *Speak Now* alone · week of 12-22 minimum

- **`22:00Z`** · mint `campaign` =
  **`timeline:love-story:single-2010:2026-12-26`**
- **`utm_campaign` = `timeline`** (Rule D). **Link:** `/?lens=love-story`.
- **Chapter: `single-2010`** (2010-02-01 → 2010-10-01) — a catch-up, taken
  deliberately out of forward order. The lens's own note is the brief: *wrote all
  of Speak Now solo — a deliberate statement of authorship after whispers that
  others wrote her hits.* Songs on the entry: *"Mine"*, *"Speak Now"*.
- **Why this chapter and not `single-2016`:** `single-2016` is the stretch
  straight after 12-21's chapter, so taking it five days later would be writing
  that relationship's aftermath — which this lens may never do. `single-2010` is
  about authorship and nothing else, and it is the oldest unposted chapter.
- **Era: `speak-now`** (18 never-used ✅) — earned, and the deepest supply in the
  library.
- **🔴 The subject is the writing, not a relationship** — this is a *single*
  chapter, so there is no second person in it at all. Every standard-edition
  song on that album carries her sole writing credit; that is the whole post.
  Verify every date and credit against the Vault first.
- **Feel first:** the quiet nerve of answering people who doubted you by just
  doing the work alone. First sentence is that, in first person.
- **Then the detail:** one confirmed fact off the lens entry — the sole credit,
  or one of the two songs named — exactly or not at all.
- **Not displaced by news** (Rule B).
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-27 (Sun) — End Game thread hero, December · the the-proposal lens · window 12-26→31

- **`22:00Z`** · mint `campaign` =
  **`thread:the-proposal:quiz-poll:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=the-proposal`.
- **Angle `quiz-poll`** (December's angle for End Game, computed in the ledger)
  — and **this beat closes the December cycle at 6 of 6.** One question with a
  real, checkable answer that lives in the lens, asked so a fan can answer it
  from memory and then go check. Not a trivia dump; one question.
- **🔴 Confirmed-only, and this lens needs saying twice.** The-proposal lens
  touches an engagement and a wedding, so: no rumour, no private-life detail, no
  third-party anecdote about the day, nothing a camera caught that the record
  does not state as fact, nothing on the #36 blocklist. If the only interesting
  question you can find needs one of those, pick a duller question.
- **Feel first:** the fun of being asked something you are weirdly sure you know.
  First sentence is that, in first person.
- **Then the detail:** the question, singular, with its answer verified in the
  lens before you write it.
- **No era named** — cross-era lens, and `tloas` is exhausted anyway.
- **X half: written FIRST, as its own post, Rule C applies** — the two halves ask
  **different** questions. An X poll is allowed here if the platform offers one.

## 2026-12-28 (Mon) — 📰 NEWS RESERVE #3 (week of 12-22) · Tree run day · 🗓️ MONTHLY REVIEW

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object. Never
  drafted a day early. **🔴 ALWAYS DRAFT SOMETHING HERE.**
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:fifth-straight-aoty-nod:2026-12-28`**, built on the
  11-23 sheet's five-nods moment. **Link**
  `https://www.longlivets.com/story/showgirl-2027-grammy-nominations` (Rule E;
  fetched 2026-12-15, `200`). Carried over from 12-16, where the arc took the
  slot.
- **Feel first:** the disbelief of watching somebody do a once-in-a-career thing
  for the fifth time and still get up for it. First sentence is that, in first
  person — not the number.
- **Then the detail:** how many nods and which categories, off the moment record
  exactly. **The ceremony is in February 2027 and has not happened** — write
  nothing that implies a result, and never predict one.
- **No era named** — `tloas` is exhausted; general pool.
- **X half: written FIRST, as its own post, Rule C applies.**
- **This is also the weekly run day and the last Tree run of December**, so that
  run appends `## Review — December 2026` below and comments the same summary on
  the pinned `📋 Long Live — Status` issue.

---

## Review sections

**Next monthly review:** the last Tree run of **December** (2026-12-28). It
appends `## Review — December 2026` here per strategy §3 and comments the same
summary on the pinned `📋 Long Live — Status` issue. **What it owes an answer
on:** the December thread cycle's final score out of six (three of the six are
placed in this window and all three have to land); whether `mediaEarnsItsPlace`
moved off 3.33 across December's items now that #7516 ranks photos by the beat's
own words; whether the complete four-beat `launch:story-pages` arc moved
pageviews from our own links, which is the one number on this account that is
not zero; and **the reel lane's first numbers** — reels, carousels and stories
went live on 12-14, they are the only inventory Instagram serves to people who
do not follow us, and the December review is the first honest place to read them.

**What this plan is betting.** Last fortnight bet that the remaining problem was
delivery and resolved cleanly against itself: delivery is now perfect two weeks
running and reach is zero on all twenty-one measured December posts, at three
different hours, with the last open falsifier answered this week. So there is
nothing left in this file to point at reach, and this plan does not pretend
otherwise. **It bets the one thing it still controls: that a fan who arrives
should find something worth sending to one other person.** Four arc beats on the
story pages that just shipped — the only lever here aimed at the one measured
number that is not zero — three thread heroes so December closes six of six, two
timeline chapters with the order repaired rather than rushed, three news
reserves, and a Christmas beat that is genuinely about her childhood rather than
about us. No experiment, no new mechanism, no new rule.

**The honest ceiling, stated once.** Twenty-six posts in a week, zero accounts
reached, followers flat an eleventh week, 26 site visitors. Nothing in this file
fixes that and no caption can. What changed this week is that something else
might: reels, carousels and stories went live on 12-14 and they are the first
inventory this account has ever had that a non-follower can be served. They are
not planned here and not counted here, and that is correct — but it means the
next real movement on this account, if it comes, will come from that lane and
not from this one. This calendar's job in the meantime is unchanged: be worth
finding when someone finally arrives.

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
