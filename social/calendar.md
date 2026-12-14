# Social calendar — the next 14 days

**Owned by Tree** (`docs/agents/tree.md`), rewritten every Monday. **Read by
Tree's daily draft run** (`docs/agents/runner-prompts/tree-daily-draft.md`), which drafts
these slots into `social/queue/`. Nothing else may edit this file — the drafter
reading its own assignment and then rewriting it is exactly the loop this
replaces.

Strategy: `docs/marketing/social-strategy.md`. **Covers 2026-12-07 → 2026-12-20.**
Written by Tree's weekly run of 2026-12-07 (a Monday, on schedule). Not the last
run of December — the monthly review lands on **2026-12-28**.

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

## 🕐 Read this before you draft anything — three things changed on 2026-12-07

1. **Experiment 02b is CLOSED, so there are no variant days and no draft-ahead
   beats in this window.** Every beat below is **`22:00Z`** and is drafted by
   **its own day's 11:00Z run**. The close landed in strategy §3 this morning
   (PR [#7511](https://github.com/JW-Incorporated/swift2/pull/7511), answering
   Marjorie's ask [#7509](https://github.com/JW-Incorporated/swift2/issues/7509))
   as **outcome 2**: eight consecutive on-time December Instagram posts across
   three different hours — `16:00Z`, `17:00Z`, `22:00Z` — all read `reach 0,
   views 0`, so the hour is not the lever. Do not reinstate a `16:00Z` arm, do
   not write an `experiment` object on anything in this window, and do not
   draft a beat a day early.
2. **The photo pick now reads your beat's own words** (PR
   [#7516](https://github.com/JW-Incorporated/swift2/pull/7516), merged
   2026-12-07, answering this desk's ask #7244). `assignBeatPhotos` ranks
   candidates by how many words of the beat's heading and section text appear in
   a photo's own `altText`, between the calendar's era hint and the old
   era/id order. So the headings and bodies below are written with the library's
   own vocabulary in them — era names, venue names, `concert`, `acoustic`,
   years — **on purpose**, and a drafter rewriting a heading changes which
   photograph it gets. Leave them alone.
3. **The cascade breaker held, and it is the reason this week shipped 10 pairs.**
   Both halves of it stay binding: **never two planned items on one UTC day**
   (one news extra is allowed, ≥120 min apart, §1(e2)), and **a day that already
   shows a planned post in `social/posted/` is NOT drafted** — the spilled item
   is that day's post, recorded as covered-by-spill in the run's PR body.

### Rule A — the feeling opens, the detail follows (strategy §1(e) Rule 5)

The caption's **first sentence carries the feeling and nothing else**: no date, no
number, no quote, no outlet name, no song title in quotes. The one concrete,
sourced detail arrives in sentence two or later. Rule 5's eight hook shapes are
shapes for the *detail*, never for the first sentence. A bare date-stamp bolted
to the front of a real feeling is still a Rule A failure.

### Rule B — news off a reserve is an extra post (strategy §1(e2), 2026-12-04, #7433)

A reserve day (📰) is a planned news slot: its run drafts a confirmed, sourced
moment dated inside the last 48h (`events.uncovered[]` **or** that day's
`new-on-site` sheet) as `news:<event-slug>` with `utm_campaign = news`, and its
named fallback is the no-news branch. **Every other planned beat is drafted as
planned and is never displaced for news.** News that arrives off a reserve goes
out as an extra post from the same-day event run (`extraSlot: "news"`, one per
platform per UTC day on top of the planned post, 120 minutes from any other
item). It worked three times this week — 12-04, 12-06 and 12-07 each carried a
planned pair and a news extra, and nothing crossed midnight.

The gates do not move: a news draft still clears `timely` ≥4, `total` ≥21, the
judge's four floors and `check-drafts`. Two failed passes and the day takes its
planned subject — the branch, not a preference.

### Rule C — the X half may not open on the IG half's opening clause

> The X half is written FIRST, as its own post, and its **first sentence is a
> different sentence** — not the Instagram opener with different punctuation.
> Different first three words, minimum.

**It held on all ten pairs this week**, a third consecutive clean fortnight on
this rule (strategy §2's sibling rule, PR #7101). No checker enforces it yet —
ask [#6539](https://github.com/JW-Incorporated/swift2/issues/6539) is open since
11-02 — so the beat text stays the enforcement. Restate it in every pair's `why`.

### Rule D — the link's `utm_campaign` is the campaign family, pasted (Rule 6a)

Take the item's own `campaign`, cut at the first `:`, paste that and nothing
else. `heartbeat:event-news:golden-globes-best-song-2026-12-07` is tagged
**`heartbeat`**. The only `utm_campaign = news` in this window is on a beat whose
`campaign` itself begins `news:` — i.e. a reserve day that actually took news.
**This went wrong twice this week** (12-06 and 12-07's news extras), which is
this week's first ask of Marjorie; until a checker exists, read this rule off the
campaign value rather than off what the post is about.

### Rule E — a site-story beat links the story's own page (strategy §1(e) Rule 6b, ask [#7749](https://github.com/JW-Incorporated/swift2/issues/7749))

Every curated moment has had its own address since 12-13 (PR
[#7680](https://github.com/JW-Incorporated/swift2/pull/7680)):
**`https://www.longlivets.com/story/<slug>`**, a real page search can index.
`/?item=` opens the same moment in the reader, but its canonical is `/`, so a
click there is worth nothing to search. So:

- **Every beat below whose subject is a site moment now names a `/story/` link.
  Paste it exactly as written** — it is checked against the seed's own `slug`
  field. **Never build a slug yourself**: a guessed one is a 404, and an `id` is
  not a slug. When a beat's subject comes off a `new-on-site` sheet instead, the
  row's own **`storyLink`** is the link.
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
| **Posting rate, week to 12-07** | **10 pairs / 20 items, 0 failed** — the account's best week, and a third consecutive full-rate one. **Zero dark days.** Seven planned beats (12-01 → 12-07) plus three news extras (12-04 Gracie Abrams, 12-06 Critics Choice, 12-07 Golden Globes). |
| **🟢 Delivery: the cascade is broken, measured not assumed** | Every one of the 20 items posted **inside 32 minutes of its own `scheduledAt`**, median 21 min, worst 32 min (12-07 `16:00Z` → `16:31Z`), and **not one crossed midnight** — against eight consecutive beats that did, 11-21 → 11-28. The `22:00Z` move gave four poster attempts inside the item's own UTC day and the cascade breaker stopped a spilled day eating the next one. This is the one thing this desk set out to fix last fortnight and it is fixed. |
| **Reach, and what the fix bought** | **Nothing.** 7 December Instagram posts have metrics rows (`social/metrics/posts/2026-12/`, fetched 12-06T19:07Z) and **all 7 read `reach 0, views 0, saves 0, shares 0, likes 0`** — at `16:00Z`, `17:00Z` and `22:00Z` alike. Followers **IG 4 · X 1 · FB 11**, flat a **tenth** week. Perfect delivery, perfect gates, zero reach: the problem is distribution, which is growth-plan §6 and Marjorie's, not a caption this desk can write. |
| **🧪 Experiment 02b — CLOSED 2026-12-07 as outcome 2. Do not re-open it here.** | Full readout in strategy §3 (PR [#7511](https://github.com/JW-Incorporated/swift2/pull/7511)); it is a *result*, not a third post-mortem of its own instrument. Arms that ran: variant `16:00Z` 12-04 (lag 22m) and 12-07 (lag 32m); control `22:00Z` 12-03 (12m) and 12-05 (16m); 12-02 dropped out exactly as the clean-day precondition says and shipped as an ordinary `22:00Z` beat. **The one condition that re-opens it, and it is unanswered:** the close is falsifiable by a single number — 12-07's `16:00Z` pair reading non-zero while the on-time `22:00Z` controls stay at 0. **It has no metrics row yet** (it posted at `16:31Z` today; the last fetch was 12-06T19:07Z), so the close stands un-falsified rather than confirmed, and **the 12-14 run owes that paragraph an answer either way** — read `social/metrics/posts/2026-12/` for `launch:news-surface:day4` and say the number out loud. Note for that run: 12-07's lag is **32 minutes**, outside 02b's own 30-minute discard window, so under the pre-committed filter that arm is discarded and only one variant survives — which is the *unreadable* branch, and the unreadable branch and outcome 2 prescribe the same action. Either way the hour stays at `22:00Z`. |
| **🧪 Experiment 03 (video vs stills) — DESIGNED, DORMANT, and no arm is placed here** | Strategy §3. It wakes the first weekly run whose inputs actually offer a video for a beat; today the library is empty, `queue-schema.mjs` does not list `mediaKind: "video"` and `check-drafts.mjs` refuses every video draft, so **no video beat is planned and planning one would be a planning bug** (invariant 5, owner decision 2026-12-02 / #7318). Nothing to do but wait. |
| Cycle month | **2026-12** (`monthNumber` = 4). Windows: Decode 12-01→05 · Clue Web 12-06→10 · Runway 12-11→15 · Blank Spaces 12-16→20 · Taylor's Version 12-21→25 · End Game 12-26→31. |
| **Thread cycle state** (`angle = ANGLES[(4 + threadIndex) % 5]`) | **Decode `quiz-poll` — SHIPPED 12-01** (`thread:hidden-clues:quiz-poll:2026-12-hero`). **Clue Web `origin-story` → 12-10**, the window's last day. **Runway `single-best-item` → 12-14.** **Blank Spaces `interactive-challenge` → 12-17.** Taylor's Version `behind-the-data` and End Game `quiz-poll` fall in windows that open after this calendar ends — the **12-14 and 12-21 runs** place them, and a December cycle that ends 4-of-6 is a broken promise, so place them. No make-good is owed this month: no hero has lost a window. |
| **Blank Spaces timeline — permanent weekly minimum, and the order is restored this run** | Week of 12-07: **12-12** = `single-2013`. Week of 12-14: **12-20** = `rel-hiddleston`. Shipped so far, in order: early solo years (09-17) → Joe Jonas 2008 (10-01) → Fearless solo 2008 (10-22) → Back to December / Lautner (10-29) → John Mayer (11-04) → Jake Gyllenhaal (11-20) → Harry Styles (11-27) → **Calvin Harris (12-04)**. **Three chapters were skipped and this run is not pretending otherwise:** `single-2010`, `single-2011`/`single-2012` and **`single-2013`** all sit *earlier* in the lens's own order than Calvin Harris, so 12-12 goes back and takes `single-2013` rather than running further forward. **`rel-kennedy` (Conor Kennedy, 2012) is deliberately skipped on social and will stay skipped** — he is a private individual rather than a public performer, which the #36 blocklist covers, and the site carrying a chapter is not the same exposure as a post about it. Remaining order after this window: `single-2016` → `rel-alwyn` → `single-2023` → `rel-kelce`, with `single-2010`/`single-2011`/`single-2012` available as catch-ups. Take chapters in the lens's own order, name the chapter in each item's `why`, verify every person, date and quote against the Vault first. Confirmed-only; no rumor-stage relationship claim, ever. |
| **📰 News reserves — THREE this window, up from one a week** | **12-09** (week of 12-07) and **12-16 + 12-19** (week of 12-14). The launch arc's last beat is 12-11, which frees the week of 12-14 completely, so the cut I flagged last week is reversed rather than re-flagged: three reserves instead of two. Each carries a named fallback and **the fallback is ALWAYS drafted** (PR #6321). Never drafted a day early, never carries an `experiment` object. |
| **🗞️ News throughput, week to 12-07 — the §1(e2) floor is MET, for the first time** | **3 moments reached both platforms inside 48h** against a floor of ≥3: Gracie Abrams crediting Taylor for surprise songs (12-04, event Dec 2-3), the Critics Choice Best Song nomination (12-06, Dec 5), the Golden Globe Best Original Song nomination (12-07, Dec 7). Ceiling is ≤3 per rolling 7 days, so the week is at the ceiling as well as the floor. Reported as **3 of 13 site-fronted moments, 3 inside 48h**. The extra-post mechanism (#7433) is what did it: no reserve had to be spent and nothing planned was displaced. |
| **🗂️ The open site-moment queue — six moments, in Rule 0's order** | Computed this run from every `new-on-site` sheet 11-23 → 12-07 against `social/posted/` + `social/queue/`. **Placed below:** the Sherry Lansing Leadership Award *speech* (notable, 12-04) → **12-15**; five nods for the 2027 Grammys (11-23) → **12-16** fallback; her first Chiefs road game in almost three years, at SoFi (12-05) → **12-18**; Big Machine opening for business with a fifteen-year-old on the roster (11-25) → **12-19** fallback. **Unplaced, with reasons:** the 2026 AMAs — eight nominations, the most of anyone, and no wins (11-26) — is a mixed story twelve days old and is the first subject for any freed beat; **Drake ending her three-year run as the UK's most-streamed Spotify artist (12-06) is deliberately not planned** — a fan account does not need to post that she was overtaken, and the Wrapped story it is adjacent to already shipped on 12-05. **Covered in substance, do NOT draft again** even though their ids never appear in a posted file: the Julia Roberts / Hollywood Reporter interview (used by the 12-03 and 12-07 launch beats), the CMA-stage return (11-21 pair), the iHeartRadio speech (12-06), the Critics Choice nod (12-06), Gracie Abrams (12-04). |
| **💄 Rule 0a breakout — style & screen moments, with the date of the appearance** | Owed by Rule 0a whether or not the sheets carry them (they mostly cannot). **(1) Toy Story 5 FYC screening, black ruffled high-low Alaïa minidress, Dec 5-6** ([intake #7522](https://github.com/JW-Incorporated/swift2/issues/7522), open) — the newest, and **placed as 12-09's fallback**, but on the *interview* half of that intake, not the dress: where "I Knew It, I Knew You" came from, in her own words to Julia Roberts. **(2) THR Women in Entertainment Gala, Dec 2 — multiple pink looks, a subtle new haircut, a new manicure** ([intake #7422](https://github.com/JW-Incorporated/swift2/issues/7422)). **Named and deliberately not planned as a beat, and this is the honest reason:** we hold no photograph of any of it. A look post illustrated with an unrelated concert photo is exactly the `mediaEarnsItsPlace` failure I measured at 3.33 last fortnight, and the fix that landed this morning (#7516) ranks photos by the beat's words — which makes a beat about a dress we cannot show *worse*, not better, because nothing in the library's vocabulary matches it. The Dec 2 gala reaches the feed through her **speech** (12-15) instead, which a press or concert photograph can honestly carry. **(3) TV/long-form interviews, Dec 3 — TODAY on the future of touring ([#7443](https://github.com/JW-Incorporated/swift2/issues/7443)), GMA on wedding, music and AI ([#7442](https://github.com/JW-Incorporated/swift2/issues/7442)).** Not planned, and not for lack of noticing: both arrived as fast-lane intents and **both were declined on the specificity floor** this week because their only fact is a video title nobody has watched (`social/inbox/closed/`, 12-02 and 12-06). A beat built on a title would embellish. That is this week's second ask of Marjorie. |
| 🧪 **Labelled experiment, 1-in-4 budget** | **None placed in this window, on purpose** — and this is the one place a reader should expect one. 02b closed this morning as outcome 2, whose pre-committed consequence is that this desk opens **no further caption-lever experiment** (hook shape, hour, hashtags) until Instagram reach reads non-zero once; 03 is the single sanctioned exception and it is dormant on a posting-path change outside this desk's rights. Spending a slot on a fourth caption-lever arm would be spending it against a rule this desk wrote three weeks ago. The 1-in-4 budget resumes the run that can honestly place an arm. |
| **Standby subject — one per week, era-agnostic** (§2 "No dark day") | Week of 12-07: **a new insect species named after her, `Swiftiephylus taylorae`** ([intake #7040](https://github.com/JW-Incorporated/swift2/issues/7040), Science News Explores, Nov 20) — carried unspent from last week, because the week had no dark day; **feel first:** the pure absurd joy of a scientist naming a bug after her. Week of 12-14: **the Toy Story 5 director on how they landed her for the end-credits song** ([intake #7490](https://github.com/JW-Incorporated/swift2/issues/7490), Variety, Dec 4) — **feel first:** what it is like to hear that the people making the thing *asked for her*. Dedup note: 12-09's fallback is **her** account of writing the song; this is **Andrew Stanton's** account of asking for it — if 12-09 ships, keep the standby to the asking and never retell the writing. Both carry **no era note** (they draw the general pool), campaign family `heartbeat`, and link rule (Rule E): the moment's own `storyLink` off the newest `new-on-site` sheet if it is on one, else the relevant `/?era=` page — **never a bare domain, and never a slug you built yourself**. One per week: once spent, the next undraftable day is a real gap and is flagged as one. |
| Openers — computed from the real posted bodies, 11-24 → 12-07 | **34 distinct 6-word openers across 34 items — a clean sweep**, against a ≥12-per-14-days target ✅, and the third week running it is backed by shipped items rather than dark days. First-word tally: `the` ×4, `i` ×4, `a` ×3, `so` ×2, `nobody` ×2, `omg` ×2, `still` ×2, `i'm` ×2, all others ×1. **Off the menu this fortnight, on top of the code gates:** opening on the definite or indefinite article (`the`/`a` carry 7 of 34 and remain the largest repetition), **`omg` and `still`** (2 of 34 each — new this fortnight and the exact shape `okay`/`ok` had before it reached 4 of 22 and earned a hard ban; if either reaches 4 in a 14-day window the next run bans it in `strategy-params.json` rather than in prose, which is the stated threshold so nobody has to re-litigate it), any bare date-stamp or *"<n> years ago"* opener, opening on a quoted song title, any first sentence whose subject is a fact rather than a feeling, and any X opener sharing the IG opener's first three words (Rule C). |
| Media mix, last 14 days | **34 photo / 34 media-carrying = 100%**, target ≥70% ✅. Zero era tiles, zero undeclared media, zero `site-screen` posts, zero text-only X posts, zero video. The gate is holding. |
| **📸 Photo supply — and the fix that landed this morning** | **376 in the library, 156 never-used and Instagram-sized**, plus **177 never-used that sit outside Instagram's 0.8–1.91 aspect window and can never ship** (from 392 / 169 / 176 last week; the library total fell because #7116 keeps clearing out video stills the checker always refused). `concert-photo-sourcing`'s last run: **success** (2026-12-07T22:06Z), and it has run clean every day this week. **Still exhausted: `the-life-of-a-showgirl` (0 of 0) and `tortured-poets` (1 of 1)** — both under §2's ≥3 floor, so **neither may be named on any beat**, which still bites because nearly every current-news subject wants a Showgirl photograph. Tracked on [#7073](https://github.com/JW-Incorporated/swift2/issues/7073) and [#6644](https://github.com/JW-Incorporated/swift2/issues/6644), both open. **Nameable eras (≥3 never-used):** `midnights` 30 · `speak-now` 18 · `1989` 13 · `red` 11 · `reputation` 8 · `debut` 7 · `evermore` 7 · `fearless` 7 · `lover` 6 · `folklore` 5. **Exactly three eras are named below** — `1989` (12-12), `debut` (12-13, 12-19) and `reputation` (12-20). |
| **✅ `mediaEarnsItsPlace` — last week's ask landed** | Ask #7244 → **PR [#7516](https://github.com/JW-Incorporated/swift2/pull/7516), merged 2026-12-07.** `assignBeatPhotos` now ranks never-used candidates by how many words of the beat's own heading and section text appear in the candidate's `altText`, between the era hint and the old era/id order; on the live calendar it moved 4 of 14 beats onto a photo that names their subject. Two consequences for this file: the headings below deliberately carry library vocabulary (era names, venues, `concert`, `acoustic`, years), and **the 12-28 monthly review owes the number** — whether the dimension moves off 3.33 across December's items. |
| Fast lane | **0 drafted, 12 declined, 1 expired** this week scoped by `createdAt` ≥ 2026-11-30, and **`social/inbox/` is now completely empty** (332 files in `closed/` lifetime). Ten of the twelve declines were the same back-catalogue vinyl blanket — *"listed in stock at its regular price: it would read the same next month, so timely scores 2, under the fast lane's hard floor of 4"* — which is the gate working, not a drafting gap. **The other two are a real gap and are named in the Rule 0a breakout above:** the GMA and TODAY appearance intents, declined because their only fact is an unwatched video title. Expiry is the normal outcome and is reported as a number, not as failures. |
| Reddit non-promo contributions | **0 / 20**, unmoved for a seventh week; the scorecard records no Reddit prompts resolved. Blocked on [#6089](https://github.com/JW-Incorporated/swift2/issues/6089) — **50 days unclaimed**, outside Austin's auto-build scope because the fix lives in `scripts/community/**`, now carried to the owner as HUMAN-ACTIONS **#160** by Marjorie's own chase (12-03, PR #7372). **I am not asking for the same click a second time** — it is in her plan and on her card. Until the threshold is genuinely met and modmail-checked, **every Reddit task stays a zero-link contribution** (growth-plan §7). |
| IG Insights | **Not asked for again, same decision, sixth month.** The trigger in §3 is a trailing-7-day median IG reach of ≥10; the trailing 7 days are **0 across every measured post**. A top-3-by-reach paste would rank three zeros, and spending one of three founder minutes on it would be spending it to learn nothing. |
| Founder tasks | **None filed this week** — the seventh, and deliberately. The two things that genuinely need the owner are both already in front of him: the Facebook Page posting setting ([#5820](https://github.com/JW-Incorporated/swift2/issues/5820) / HUMAN-ACTIONS #138) and the awareness-lane decision (HUMAN-ACTIONS #160). Asking for the same click from two desks in one week is how the whole lane gets ignored (invariant 15: ~15 min/week). |
| Crisis stop | **Not active.** No founder "stop posting" outstanding anywhere Tree can see — no status-page comment, no issue, no PR comment. *(`gh variable list` still returns `403 Resource not accessible by integration` to this runner's token, so `SOCIAL_FREEZE` could not be read directly; inferred from `docs/ops/switch-ledger.md` carrying no freeze row and from the poster having shipped 20 items this week, which a freeze would have stopped.)* |
| Social event mode | **`normal`** — the `prepare` job's sensor returns `{"mode":"normal","kind":null,"id":null,"windingDown":false,"blendTier":null,"reservedBeats":0}`, `considered: 2`, and `events.uncovered[]` is empty. No live countdown and no live theory, so **no beats are reserved for event coverage** and the 14 days below are ordinary rotation. |
| **🗓️ `SCHEDULED EVENT` lines — none this window, checked again** (issue [#7012](https://github.com/JW-Incorporated/swift2/issues/7012)) | I read all 20 intake issues filed 11-28 → 12-07 for a pre-announced, dated event landing between 12-07 and 12-20. **There is not one** — every one of them is a past event. The Critics Choice and Golden Globe ceremonies are January/February 2027, the 2027 Grammys are February, the MFA Boston exhibit opens April 2027. **The one this ledger has carried as undateable for three weeks is now resolved and can stop being carried:** THR's Women in Entertainment gala happened on **2026-12-02** — she received the Sherry Lansing Leadership Award and gave the speech, which is on the 12-04 `new-on-site` sheet and is 12-15's beat below. **Her birthday on 12-13 is still NOT written as a `SCHEDULED EVENT`**: the format requires a sourcing intake issue and it is not a performance, release, premiere, awards show or announcement. It is a planned beat instead. |
| Lessons ledger | **Unchanged by this run, and computed rather than eyeballed.** No `social/feedback/2026-W49.jsonl` or `W50.jsonl` exists (newest is `W43`) and `rejections` in the pre-compute is `[]`, so there are **zero `edit`/`reject` rows to attribute** — no new rules, no increments, no reactivations. The 12 fast-lane declines are this desk's own gate decisions, not founder feedback, so none of them mints a rule; the one that points at a real drafting gap is an ask of Marjorie instead. `findCodifiableRules` returns `[]` (`lessons.autoCodify` is `false`; L003 carries `Codify: #6890`). `findRetirableRules` returns `[]`: **L002 has now reached 8 weeks quiet** (last fired 2026-10-06) but only **8 weekly-plan briefs** have opened in that window against the required 10, so it stays active for two more weeks. |

---

## 2026-12-07 (Mon) — ✅ SPENT · Tree run day

- **Already shipped today, both halves of both pairs:**
  `launch-news-surface-day4-2026-12-07-{ig,x}` at `16:00Z` (posted `16:31Z`) and
  the news extra `heartbeat:event-news:golden-globes-best-song-2026-12-07` at
  `18:00Z` (posted `18:01Z`).
- **Do not draft anything for this date.** Both the planned slot and the day's
  one news extra are spent on both platforms; a third item would be a cap
  violation and `check-drafts.mjs` would refuse it.
- The `16:00Z` pair is Experiment 02b's last variant arm. **It has no metrics
  row yet** — the 12-14 run reads it and answers the ledger's falsifiability
  paragraph.

## 2026-12-08 (Tue) — ✅ COVERED BY QUEUE · December Mood beat

- **Already drafted and merged on `main`:**
  `social/queue/mood-chip-spotlight-2026-12-08-{ig,x}.json`, campaign
  `mood:chip-spotlight:2026-12`, **`22:00Z`**, on the starter chip *"3am and the
  group chat's asleep"* with an `evermore` Inglewood concert photograph.
- **Do not plan or draft over this date.** A queued pair is committed work; a
  second planned campaign on the same day would trip the per-platform daily cap
  and one of the two would be skipped — which is how the eight-beat November
  cascade started.
- **This is December's whole Mood allowance.** §1(d) allows 2-3 slots in one
  week once a month; one is what this month gets, because the fortnight owes
  four thread heroes, two timeline chapters, three reserves and a birthday.
- A beat is covered **only** by a queue file merged on `main` that you can `ls`.
  An open `tree/draft/*` PR covers nothing (it cost two dark days on 11-14/15).

## 2026-12-09 (Wed) — 📰 NEWS RESERVE #1 (week of 12-07)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news` — the one legitimate
  use of it in this window, Rule D)*, **or the named fallback below**
  *(utm_campaign `heartbeat`)*. No `experiment` object. Never drafted a day early.
- **🔴 ALWAYS DRAFT SOMETHING HERE.** A reserve is an assigned slot with two
  possible subjects, never a gap held open for a run that may not fire.
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:i-knew-it-origin:2026-12-09`**, `utm_campaign` =
  **`heartbeat`**, built on [intake
  #7522](https://github.com/JW-Incorporated/swift2/issues/7522): the Julia
  Roberts sit-down in which she described **the moment that inspired "I Knew It,
  I Knew You"**, given in the same press window as her surprise Toy Story 5
  screening appearance.
- **Link:** search the site for an `/?item=` for this moment and use it if one
  exists; otherwise **`/?era=tloas`**. **Never a bare domain**, and do not invent
  an `/?item=` id.
- **This is the song the account has already posted about twice this week** —
  the Critics Choice nod (12-06) and the Golden Globe nod (12-07). So this beat
  is **not** another nomination post: it is where the song *came from*, which
  neither of those touched. If you cannot source her own account of it off the
  intake record, drop to the week's standby rather than restating a nomination.
- **No era named** — `tloas` is exhausted (0 never-used) and §2 forbids naming
  it; the pre-compute picks from the general pool.
- **Feel first:** the particular ache of learning that a song you already love
  came out of a specific real moment. First sentence is that, in first person,
  and it does not name the song.
- **Then the detail:** what she actually said, quoted or paraphrased exactly off
  the record, with the interviewer and outlet named after it.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-10 (Thu) — Clue Web thread hero, December · the easter-eggs lens · window 12-06→10, LAST DAY

- **`22:00Z`** · mint `campaign` = **`thread:easter-eggs:origin-story:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=easter-eggs`.
- **Angle `origin-story`** (December's angle for Clue Web, computed in the
  ledger): where the practice itself *started* — the first time she hid
  something on purpose and a fan found it. Tell one origin, not the history of
  the lens.
- **🔴 This is the window's last day and nothing displaces it.** Since
  2026-12-04 news off a reserve is an extra post, so a moment landing today does
  **not** take this beat — it goes out alongside it. If the hero itself cannot
  be drafted, Clue Web's December hero is gone: the window closes and 12-11 →
  12-15 belong to Runway. Say so loudly in the PR body if that happens, because
  it would be the month's first lost hero and would earn a make-good.
- **Feel first:** the thrill of the first time you realised she was doing it on
  purpose. First sentence is that, in first person — never a count.
- **Then the detail:** the origin itself, verified off the live lens, with the
  date in sentence two or later.
- **No era named** — cross-era lens, and the pre-compute now also reads this
  beat's own words, so let it.
- **X half: written FIRST, as its own post, Rule C applies** — a different origin
  or a different facet of the same one, never the same sentence shortened.

## 2026-12-11 (Fri) — 🚀 `launch:news-surface` DAY +8 — the arc's last beat

- **`22:00Z`** · mint `campaign` = **`launch:news-surface:day8`** ·
  **`utm_campaign` = `launch`**.
- **✅ Day +4 shipped** (`launch:news-surface:day4`, posted 12-07T16:31Z), so
  this beat is unblocked. Days 0, +2 and +4 all shipped on their own days —
  the first arc this account has delivered complete since `launch:shop-the-look`
  closed at 3 of 4.
- **Day +8's job is the payoff, not the pitch.** Day 0 was *it exists*, +2 *you
  can search it*, +4 *what it's like to use*; +8 is **one real story the surface
  caught this week that you would have missed otherwise** — pick it off the site
  that day and link straight to it with `/?item=<that story's id>`.
- **No optional +14 post.** §1(a) allows one only if real replies or DMs exist to
  quote with permission, and this account has had zero comments on 20 posts. The
  arc closes complete at four of four; do not add a fifth to round it out.
- **Feel first:** the small loyalty of a thing that kept being right. First
  sentence is that.
- **Then the detail:** the story, named, with its outlet — off the site's own
  source link, never from memory.
- **Media:** photo tile. **No era named.**
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-12 (Sat) — Blank Spaces timeline · `single-2013`, the 1989 solo years · week of 12-07 minimum

- **`22:00Z`** · mint `campaign` =
  **`timeline:love-story:single-2013-reset:2026-12-12`**
- **`utm_campaign` = `timeline`** (Rule D). **Link:** `/?lens=love-story`.
- **Chapter: `single-2013`** (2013-01-07 → 2015-03-01) — **a solo chapter, which
  is the point.** This run goes *back* in the lens's own order rather than
  forward, because three single periods were skipped and this is the strongest
  of them: she carried Red around the world, moved from Nashville to Manhattan,
  and presented 1989 as her first official pop album, un-partnered the whole
  way. **"Shake It Off" opened the era at No. 1 and "Blank Space" then replaced
  it at the top, making her the first woman to succeed herself on the Hot 100**
  — verify that and every date against the Vault's own chapter record before a
  word of it reaches copy.
- **Era: `1989`** (13 never-used, well over §2's floor of 3) — genuinely earned,
  the chapter *is* the 1989 reset.
- **Feel first:** what it feels like to watch somebody rebuild themselves from
  the ground up on purpose and make it look like fun. First sentence is that, in
  first person — not a chart position, not a date, not `the`/`a`.
- **Then the detail:** one confirmed, dated fact — the Hot 100 succession, or the
  move to New York, told as one thing and not three.
- **Nothing about who she was or was not seeing.** This is a *solo* chapter and
  the absence of a relationship is not a subject; the reset is.
- **Not displaced by news** (Rule B, since 2026-12-04). A moment landing today
  goes out as an extra post and this chapter is drafted as planned.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-13 (Sun) — 🎂 Her birthday · the one fixed beat of the fortnight

- **`22:00Z`** · mint `campaign` = **`heartbeat:on-this-day:birthday-2026:2026-12-13`**
- **`utm_campaign` = `heartbeat`** (Rule D).
- **Link:** search the Vault for a moment dated **December 13** and link
  `/?item=<that moment's id>` if one exists; **fall back to `/?era=debut`** if it
  does not. **Never a bare domain.** Do not invent an `/?item=` id.
- **Era: `debut`** (7 never-used ✅) — her birthday is the one day where the
  beginning is the right place to point.
- **Why this beat is fixed:** it is the one date in the fan calendar that needs
  no sourcing and cannot move, it is the single biggest day of the fortnight on
  every Swiftie feed, and an account that posts daily and misses her birthday has
  failed at the only job it has. A displaced birthday cannot be made good the
  next day.
- **Feel first:** plain, unironic love. First sentence is a fan being glad she
  was born, in first person, with no cleverness in it at all. This is the one
  beat of the fortnight where warmth beats craft and a hook shape would be a
  mistake.
- **Then the detail:** one concrete, sourced thing — verify the year and anything
  else off the moment record before it reaches copy, and **do not state an age
  unless the record gives you the year**. No wishes on her behalf, no claims
  about what she is doing today, nothing about her private life or her family.
- **X half: written FIRST, as its own post, Rule C applies.** Two different
  sentences of the same plain feeling, not one feeling and one joke.

## 2026-12-14 (Mon) — The Runway thread hero, December · the fashion lens · window 12-11→15

- **`22:00Z`** · mint `campaign` =
  **`thread:fashion:single-best-item:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=fashion`.
- **Angle `single-best-item`** (December's angle for Runway, computed in the
  ledger): **one look from the lens, told whole.** The thread is the byline, not
  the subject — do not describe the lens, do not count its entries, do not
  survey an era. One garment, one night, one story.
- **Placed on the window's first available day, not its last**, because 12-11,
  12-12 and 12-13 are committed and a hero on its closing day is a hero one
  failure away from being dropped. If it slips, 12-15 is its only remaining day.
- **Pick the look off the live lens**, and prefer one whose own entry carries a
  verified designer, event and date — a Runway post whose facts come from memory
  is the one kind of post this lens cannot survive.
- **Era:** name it **only** if the chosen look belongs to an era with ≥3
  never-used photos (`midnights` 30 · `speak-now` 18 · `1989` 13 · `red` 11 ·
  `reputation` 8 · `debut` 7 · `evermore` 7 · `fearless` 7 · `lover` 6 ·
  `folklore` 5). **Never name `tloas` or `tortured-poets`** — both exhausted.
- **Feel first:** the specific covetousness of a look you still think about
  years later. First sentence is that, in first person.
- **Then the detail:** the garment, the designer, the night and the date, off
  the lens entry, exactly or not at all.
- **Tile:** a Taylor photograph from the look's era leads. A
  `/social/library/` screenshot of the lens may ride slide 2 **only** if the
  library actually holds one of the fashion lens — do not invent a path.
- **X half: written FIRST, as its own post, Rule C applies** — a different facet
  of the same look, never the caption shortened.

## 2026-12-15 (Tue) — Site moment: the Sherry Lansing Leadership Award speech

- **`22:00Z`** · mint `campaign` =
  **`heartbeat:site-moment:sherry-lansing-speech:2026-12-15`**
- **`utm_campaign` = `heartbeat`** (Rule D).
- **Link:** `https://www.longlivets.com/story/showgirl-sherry-lansing-award-speech`
  (Rule E — the story's own page, not `/?item=`).
- **Rule 0 subject, the newest open `notable` site moment (12-04 sheet).** She
  received the 2026 Sherry Lansing Leadership Award at The Hollywood Reporter's
  Women in Entertainment Gala on **Dec 2** and spoke about how women leaders get
  looked at — the phrase on the record is *"viewed as quite suspicious"*.
  [Intake #7421](https://github.com/JW-Incorporated/swift2/issues/7421) is the
  sourcing record; the award *announcement* shipped on 11-24, so **this beat is
  the speech, never the award**.
- **The quote is the detail, not the opener** (Rule A). A caption that opens on
  a quotation mark scores `onVoice` 3.
- **Feel first:** the straight-backed pride of hearing her name the thing out
  loud instead of smoothing it over. First sentence is that, in first person.
- **Then the detail:** what she actually said, quoted exactly off the moment
  record, with the award and the gala named after it. **No commentary of our
  own about women in business, no politics, no editorialising** — her words,
  the room, the date, and a fan's feeling about it. Nothing else.
- **No era named** — `tloas` is exhausted; the pre-compute picks, and it now
  reads this beat's own words.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-16 (Wed) — 📰 NEWS RESERVE #2 (week of 12-14)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object. Never
  drafted a day early. **🔴 ALWAYS DRAFT SOMETHING HERE.**
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:fifth-straight-aoty-nod:2026-12-16`**, built on
  new-on-site moment
  `vault-tloas-five-nods-for-the-2027-grammys-and-a-fifth-straight-album-up`.
  **Link** `https://www.longlivets.com/story/showgirl-2027-grammy-nominations`
  (Rule E).
- **Feel first:** the disbelief of watching somebody do a once-in-a-career thing
  for the fifth time and still get up for it. First sentence is that, in first
  person — not the number.
- **Then the detail:** how many nods and which categories, off the moment record
  exactly. **The ceremony is in 2027 and has not happened** — write nothing that
  implies a result, and never predict one.
- **No era named** — `tloas` is exhausted; general pool.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-17 (Thu) — Blank Spaces thread hero, December · the love-story lens · window 12-16→20

- **`22:00Z`** · mint `campaign` =
  **`thread:love-story:interactive-challenge:2026-12-hero`**
- **`utm_campaign` = `thread`** (Rule D). **Link:** `/?lens=love-story`.
- **Angle `interactive-challenge`** (December's angle for Blank Spaces, computed
  in the ledger): *"open it and find the one where ___ — reply with what you
  got."* The ask has to be answerable in under a minute on a phone, and the
  answer has to actually exist in the lens.
- **🔴 This is a DIFFERENT beat from the timeline minimum, and the two are three
  days apart** (12-12 and 12-20 are `timeline:love-story:*` chapters). So this
  one is about the **lens as a thing to use**, never a chapter retold: the
  challenge, the invitation, the reply. If you find yourself narrating a
  relationship here, you are writing 12-20's post.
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

## 2026-12-18 (Fri) — Site moment: her first Chiefs road game in almost three years, at SoFi

- **`22:00Z`** · mint `campaign` =
  **`heartbeat:site-moment:sofi-road-game:2026-12-18`**
- **`utm_campaign` = `heartbeat`** (Rule D).
- **Link:** `https://www.longlivets.com/story/showgirl-chiefs-rams-sofi-first-road-game`
  (Rule E).
- **Rule 0 subject** (12-05 sheet; [intake
  #7452](https://github.com/JW-Incorporated/swift2/issues/7452)). She went to the
  Chiefs–Rams game at SoFi Stadium with Dakota Johnson, MGK and Alana Haim —
  her first road game in almost three years.
- **This is the light one in a heavy fortnight**, and it should read like it: a
  friend group in a box at a football game. **Feel first:** the ordinary delight
  of her just going out with her friends. First sentence is that, in first
  person.
- **Then the detail:** the stadium, the match-up and who she was with, off the
  moment record exactly — and **nothing at all about her marriage, her family,
  or anything a camera caught that the record does not state as fact.**
- **No era named** — `tloas` is exhausted; general pool.
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-19 (Sat) — 📰 NEWS RESERVE #3 (week of 12-14)

- **`22:00Z` · `news:<event-slug>`** *(utm_campaign `news`)*, **or the named
  fallback below** *(utm_campaign `heartbeat`)*. No `experiment` object. Never
  drafted a day early. **🔴 ALWAYS DRAFT SOMETHING HERE.**
- **Named fallback — mint `campaign` =
  `heartbeat:site-moment:big-machine-opens:2026-12-19`**, built on new-on-site
  moment `vault-debut-big-machine-opens-for-business-with-a-15-year-old-on-the-ros`.
  **Link** `https://www.longlivets.com/story/big-machine-opens-2005` (Rule E).
- **Era: `debut`** (7 never-used ✅) — earned: the subject is a brand-new
  Nashville label opening its doors with a fifteen-year-old on the roster.
- **Feel first:** the vertigo of a beginning you can now see the whole shape of —
  somebody took a chance on a fifteen-year-old and everything since came out of
  that room. First sentence is that, in first person.
- **Then the detail:** who opened what, when, and her age — off the moment
  record, exactly or not at all. **This moment's own media is a video and this
  pipeline posts one image**, so the pre-compute's never-used photograph is the
  image, exactly as on any other beat. A video-media moment is a fine *subject*;
  it is never the media (invariant 5).
- **X half: written FIRST, as its own post, Rule C applies.**

## 2026-12-20 (Sun) — Blank Spaces timeline · `rel-hiddleston`, the 2016 summer · week of 12-14 minimum

- **`22:00Z`** · mint `campaign` =
  **`timeline:love-story:hiddleston-2016:2026-12-20`**
- **`utm_campaign` = `timeline`** (Rule D). **Link:** `/?lens=love-story`.
- **Chapter: `rel-hiddleston`** (2016-06-15 → 2016-09-06) — the next chapter
  forward from Calvin Harris in the lens's own order. The lens's own note is the
  brief: *the summer when "Getaway Car" and reputation were already loading.*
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

---

## Review sections

**Next monthly review:** the last Tree run of **December** (2026-12-28). It
appends `## Review — December 2026` here per strategy §3 and comments the same
summary on the pinned `📋 Long Live — Status` issue. **What it owes an answer
on:** whether `mediaEarnsItsPlace` moved off 3.33 after #7516 landed; whether the
complete four-beat `launch:news-surface` arc moved pageviews from our own links,
which is the one number that is not zero; and the December thread cycle's final
score out of six.

**What the 12-14 run owes, specifically.** Read
`social/metrics/posts/2026-12/` for `launch:news-surface:day4` (posted
2026-12-07T16:31Z) and answer the 02b close's falsifiability paragraph out loud:
non-zero reach on that `16:00Z` pair while the on-time `22:00Z` controls stay at
0 is outcome 1 and re-opens the hour; anything else and the close stands. Also
place Taylor's Version (`behind-the-data`, window 12-21→25) and End Game
(`quiz-poll`, window 12-26→31) — a December cycle that stops at four of six
threads breaks the one promise §1(b) exists to keep.

**What this plan is betting.** Last fortnight bet that the account's remaining
problem was delivery, and pointed every lever in the strategy at it. **That bet
resolved, cleanly and against itself.** Delivery is now perfect — 20 of 20 items
inside 32 minutes of their own scheduled time, nothing across midnight, zero
failures, 34 of 34 distinct openers, 100% real photographs, the news floor met
for the first time, a launch arc delivered complete — and reach is **0 on every
single measured post, at three different hours**. There is nothing left in this
file to point at reach. So this plan bets the only thing still unspent: **that
the calendar's job for the rest of December is to be genuinely good rather than
genuinely clever.** No experiment, no new mechanism, no new rule. Four thread
heroes so all six get taught, two timeline chapters with the skipped order
repaired, three news reserves so a moment always has somewhere to land, and
every discretionary beat spent on something that actually happened to her in the
last two weeks. If reach is still zero on 2026-12-28 with that, the answer is
growth-plan §6's outward-reach engine and this desk should say so and stop
proposing alternatives.

**The honest ceiling, stated once.** Twenty posts this week, zero accounts
reached, four Instagram followers, flat ten weeks. Nothing in this file fixes
that and no caption can. The calendar's job in the meantime is to be worth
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
