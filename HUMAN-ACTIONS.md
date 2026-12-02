# Human actions — Swift2

<!-- ha-format: 2 -->

> **19 open.** Closed items are in `HUMAN-ACTIONS-DONE.md` — you never need it.
> To close one: reply `done` (or `skip <why>`) to its card in the project's human-action channel.
> Anything else you reply is forwarded to a thread on the card.

## #155 🔴 [BLOCKING] Give the ops-fixer a turn budget it can finish in (~5 min)
<!-- ha filed=2026-11-29 -->
<!-- ha verify: issue-closed 7217 -->

**Why:** The ops-fixer could not fix #7217 and needs a session with more reach.
**Steps:**
1. Open Claude Code in Documents\Claude\Projects\Swift2.
2. Paste the prompt from issue #7217 (copy button on the code block).
**Worked if:** issue #7217 is closed by a merged PR.

## #154 🔴 [BLOCKING] Give SOCIAL_POSTER_PAT "Issues: Read and write" on swift2 (~3 min)
<!-- ha filed=2026-11-27 -->
<!-- ha verify: workflow-green routine-marjorie-ops.yml -->

**Why:** The 7-day auto-defer lane has posted nothing since at least Nov 26: `gh issue comment` fails on every run under this token, so silent chase HAs are never closed. Every other fix is in; only the token's permission is left.
**Steps:**
1. Open https://github.com/settings/tokens — find the token used for SOCIAL_POSTER_PAT (identity `sffan15-sys`).
2. If it is under "Fine-grained tokens": click it, go to Repository permissions, set `Issues` to "Read and write", Save.
3. If it is instead a "classic" token with the `repo` scope, change nothing — reply here saying so, since then the cause is something else.
**Worked if:** The next `routine-marjorie-ops` run's `auto-defer` job is green (it is red today, on purpose).

## #153 🟡 [DECIDE] Close or route Tree's 9 stuck draft PRs (stale-PR budget over for 26+ days) (~5 min)
<!-- ha filed=2026-11-24 -->

**Why:** The work-ownership check has flagged too many stale PRs every day since 2026-10-29 (26 days straight) — 8 are Tree's own daily-draft/expire PRs from Oct 9-20 that never merged or closed, plus Tree's weekly-plan PR. Marjorie cannot close another desk's PRs herself.
**Steps:**
1. Open each PR and either merge it (if still worth posting) or close it: #5443, #5495, #5998, #6027, #6057, #6094, #6112, #6141, #6744.
2. Decide: `close-all` — close every PR above as expired; `route` — send to Tree's desk to find why they never auto-closed.
**Worked if:** `node scripts/check-work-ownership.mjs` shows stalePr at or under its budget (9).

## #152 🔴 [BLOCKING] Give every story on the site its own web address Google can find (~5 min)
<!-- ha filed=2026-11-14 -->
<!-- ha verify: issue-closed 6306 -->

**Why:** Search engines see the whole site as one page, so none of the stories we publish can be found by a fan searching Google (search sent just 3 of 30 pageviews last week). This is the week's growth bet 3; it is already decided and only needs one Claude Code session to build.
**Steps:**
1. Open Claude Code in Documents\Claude\Projects\Swift2.
2. Paste the prompt from issue #6306 (the copy button on its code block) and let it run.
**Worked if:** Issue #6306 is closed — moments and eras have their own web addresses with unique titles, listed in the sitemap.

## #151 🔴 [BLOCKING] Fix the build fleet that runs green but ships no dispatched work (~10 min)
<!-- ha filed=2026-11-14 -->
<!-- ha verify: issue-closed 6690 -->

**Why:** The engineering fleet completes every run green but lands no dispatched ticket — 39 are stuck (oldest 27 days), including 3 of this week's growth priorities. Until the pipeline is fixed, re-dispatching does nothing and growth work cannot ship. The ops-fixer already tried and got stuck.
**Steps:**
1. Open Claude Code in Documents\Claude\Projects\Swift2.
2. Paste the prompt from issue #6690 (the copy button on its code block) and let it run.
**Worked if:** Issue #6690 is closed — an eligible build ticket produces a PR or a logged, surfaced skip reason, and the backlog starts draining.

## #150 🔴 [BLOCKING] Replace the Awin API token so the merch sync runs again (~5 min)
<!-- ha filed=2026-11-11 -->
<!-- ha verify: workflow-green merch-awin-sync.yml -->

**Why:** merch-awin-sync has failed every run since early November with `Awin programme request failed (401)`: Awin is rejecting the stored token. Until it is replaced, Awin merch programmes and links stop refreshing (#6660, watchdog #6624).
**Steps:**
1. Sign in at https://ui.awin.com, open the account menu (top right) and choose `API Credentials`.
2. Create a new token (or copy the current one if it is shown as active) and copy it.
3. Open https://github.com/JW-Incorporated/swift2/settings/secrets/actions and click `AWIN_API_TOKEN`.
4. Click Update secret, paste the token, click Update secret.
5. Open https://github.com/JW-Incorporated/swift2/actions/workflows/merch-awin-sync.yml and click Run workflow.
**Worked if:** The newest merch-awin-sync run on that page is green.

## #149 🔴 [BLOCKING] Add SOCIAL_JUDGE_KEY to the social environment (~3 min)
<!-- ha filed=2026-11-08 -->
<!-- ha verify: secret-exists SOCIAL_JUDGE_KEY -->

**Why:** Unsigned judge scores are re-judged every run, so approval is not enforced (`judge not enforced`) AND a premature approve run stamps, then dies when the re-judge moves the PR head: 2 posts last week vs 12 (#6890). Fixing the key fixes both.
**Steps:**
1. In PowerShell run `[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))` and copy the output.
2. Open https://github.com/JW-Incorporated/swift2/settings/environments and click `social`.
3. Under Environment secrets click Add environment secret, Name `SOCIAL_JUDGE_KEY`, paste the value, click Add secret.
**Worked if:** Settings > Environments > social lists SOCIAL_JUDGE_KEY under Environment secrets.

## #148 🟢 [UPGRADE] Swap the site's Supabase key from secret to publishable (~10 min)
<!-- ha filed=2026-11-04 -->

**Why:** Production `NEXT_PUBLIC_SUPABASE_ANON_KEY` holds an `sb_secret_` key, so the site's reads skip the database's visibility rules. That hid 31 posts (fixed in code by #6617). The key isn't in public JS today, but any future client import of that variable would publish full DB access.
**Steps:**
1. In Claude Code (Swift2), say: "HA #148: check nothing on the web relies on the public key bypassing RLS". Wait for its OK.
2. Supabase → Swift2 → Settings → API Keys: copy the Publishable key.
3. Vercel → swift2-web → Settings → Environment Variables → NEXT_PUBLIC_SUPABASE_ANON_KEY (Production) → Edit → paste it → Save.
4. Vercel → Deployments → latest Production → Redeploy.
**Worked if:** https://www.longlivets.com/vault/live/tloas still returns 95+ items after the redeploy.

## #146 🟡 [DECIDE] PR #5662 (expo bump) stuck red 10 days (~5 min)
<!-- ha filed=2026-10-23 -->

**Why:** Watchdog alert #6210 flags `dependabot/npm_and_yarn/expo-58.0.7` (PR #5662) blocked on failing checks (`Build (b) DOM entry,build,build-full,parity-gate`) for 10 days, past the 7-day threshold with no agent returning to fix it; auto-merge correctly refuses to land it red.
**Steps:**
1. Open https://github.com/JW-Incorporated/swift2/pull/5662 and review the failing checks.
2. Decide: `fix` — assign a session to repair the expo 58 upgrade; `close` — abandon this bump for now; `wait` — leave it, Dependabot may supersede it.
**Worked if:** PR #5662 is closed, merged, or superseded by a newer Dependabot PR.

## #144 🔴 [BLOCKING] Run or repair this week's automated Facebook export (~10 min)
<!-- ha filed=2026-10-22 -->

**Why:** The deterministic local Facebook collector did not close this week's
reminder issue within nine days. It runs from Joey's personal account under the
2026-09-30 owner decision, so only Joey's logged-in Windows session can inspect
a stopped task, checkpoint, 2FA prompt, CAPTCHA, or expired DPAPI credential.
**Steps:**
1. In the project folder, run `npm run knowledge:fb-export`.
2. If the visible browser stops at a checkpoint, 2FA prompt, or CAPTCHA,
   complete it yourself and rerun the command. If the credential is missing or
   expired, recreate it with HUMAN-ACTIONS #88's exact DPAPI commands.
3. If it prints a selector-repair prompt or another failure, paste that status
   into the project chat; never attach or paste the credential file.
**Worked if:** the current `FB group export due — week of ...` issue closes
with uploaded/not-member counts and no group says `failed`.

## #140 🟡 [DECIDE] #5900 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-10-20 -->
<!-- marjorie-chase: 96h issue=5900 -->

**Why:** Marjorie dispatched it on 2026-10-15 (routine failure: routine-marjorie-ask-response 2026-10-15). Nothing has moved since 2026-10-16. Holder: PR #5995 awaiting review.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #5900 under stalled.

## #139 🟡 [DECIDE] #5980 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-10-20 -->
<!-- marjorie-chase: 96h issue=5980 -->

**Why:** Marjorie dispatched it on 2026-10-16 (link-sweep: dead citation URL in tortured-poets.mjs (The Bolter)). Nothing has moved since 2026-10-16. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #5980 under stalled.

## #138 🟢 [UPGRADE] Let Instagram posts also post to the Facebook Page (~10 min)
<!-- ha filed=2026-10-19 -->

**Why:** IG and X posts work again (10-19 posted 23:52Z), but every Facebook Page cross-post fails: `(#200) The permission(s)…`. The Instagram token lacks `pages_manage_posts`, so the Page gets nothing.

**Steps:**
1. Open https://developers.facebook.com/tools/explorer and pick the Long Live app.
2. Under Permissions keep every permission already listed, add `pages_manage_posts` and `instagram_manage_messages`, then click Generate Access Token and approve.
3. Make it long-lived the same way you did for the original token (docs/social/pipeline.md, Facebook Page cross-posting).
4. In PowerShell in the swift2 folder run `gh secret set IG_ACCESS_TOKEN --repo JW-Incorporated/swift2` and paste the token when asked.
5. Reply `done` here.

**Worked if:** the next Instagram post's poster run logs no "Facebook Page cross-post failed" warning.

## #134 🟡 [DECIDE] #5538 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-10-16 -->
<!-- marjorie-chase: 96h issue=5538 -->

**Why:** Marjorie dispatched it on 2026-10-11 (weekly scorecard: map legacy campaign prefixes to pillars — 9 of 13 measured posts read a…). Nothing has moved since 2026-10-11. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #5538 under stalled.

## #133 🟡 [DECIDE] #5537 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-10-16 -->
<!-- marjorie-chase: 96h issue=5537 -->

**Why:** Marjorie dispatched it on 2026-10-11 (social gate: enforce the mediaEarnsItsPlace ≥4 floor in queue-schema (Tree's #5168 criter…). Nothing has moved since 2026-10-11. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #5537 under stalled.

## #126 🔴 [BLOCKING] Affiliate accounts: Awin joins and the Amazon store ID (~20 min)
<!-- ha filed=2026-10-14 -->

**Why:** Merch cards can't carry affiliate links until the Awin and Amazon IDs are set in Vercel. Also, with 0 joined Awin advertisers no product index is built, so merch-matcher-authoring fails every run (watchdog #6214) until at least one join below is approved.
**Steps:**
1. Go to https://ui.awin.com and note your Publisher ID.
2. Join these advertisers: agolde.com, alamourthelabel.com, clubllondon.us, jenniferbehr.com, meshki.us.
3. Also join: patmcgrath.com, popflexactive.com, unique-vintage.com, Etsy (6220).
4. Go to https://affiliate-program.amazon.com and note your Store ID (ends in -20) and its approval status.
5. Paste both IDs in the Swift2 pipeline PM chat.
**Worked if:** The PM confirms NEXT_PUBLIC_AWIN_ID and NEXT_PUBLIC_AMAZON_ASSOCIATES_TAG are set in Vercel.

## #123 🟡 [DECIDE] #5508 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-10-15 -->
<!-- marjorie-chase: 96h issue=5508 -->

**Why:** Marjorie dispatched it on 2026-10-11 (Official "Patient Zero" video is missing from the Showgirl videos rail — intake closed as…). Nothing has moved since 2026-10-11. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #5508 under stalled.

## #100 🔴 [BLOCKING] iOS-1: test the new app on iPhone + iPad (~40 min)
<!-- ha filed=2026-10-04 -->

**Why:** One UI's iOS-1 gate. All new screens (Waves 1–4) shipped by OTA on TestFlight build 38; nothing more is built on iOS until iPhone and iPad are checked.

**Steps:**
1. iPhone (coordinate with the iPhone tester) and your iPad: open TestFlight → Long Live → Install/Update.
2. Follow docs/plans/one-ui/device-checklists.md → "iOS-1": iPhone 7 steps, iPad 8 steps.
3. Never type numbers — tap Send report and run Speed test mode; reports reach issue #4791.
4. Reply one line per device, e.g. `iPhone: pass 1-6, fail 7: <what you saw>`.

**Worked if:** both devices reply all-pass, or each failure names what was on screen.

## #99 🟢 [UPGRADE] Send two app IDs so longlivets.com links open the app (~5 min)
<!-- ha filed=2026-10-04 -->

**Why:** One UI H6 (universal links) needs the Apple Team ID and the Play app-signing SHA-256 in the link files. Not needed until Wave 3; nothing is blocked yet.

**Steps:**
1. Open https://developer.apple.com/account → Membership details → copy the 10-character Team ID.
2. Open https://play.google.com/console → Long Live → Test and release → App integrity → Play app signing → Settings.
3. Under "App signing key certificate", copy the SHA-256 certificate fingerprint.
4. Paste both into the Claude chat (copy-paste, no typing). They are public identifiers, not secrets.

**Worked if:** both values appear in docs/one-ui/drafts/well-known/ in place of the placeholders.
