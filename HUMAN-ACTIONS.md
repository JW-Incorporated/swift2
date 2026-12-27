# Human actions — Swift2

<!-- ha-format: 2 -->

> **18 open.** Closed items are in `HUMAN-ACTIONS-DONE.md` — you never need it.
> To close one: reply `done` (or `skip <why>`) to its card in the project's human-action channel.
> Anything else you reply is forwarded to a thread on the card.

## #204 🟡 [DECIDE] #7941 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-12-27 -->
<!-- marjorie-chase: 96h issue=7941 -->
<!-- ha verify: issue-closed 7941 -->

**Why:** Marjorie dispatched it on 2026-12-20 (Marjorie → Tree: Put each day's pair in its own draft PR: #7897 bundled the Dec 19 Oscar …). Nothing has moved since 2026-12-23. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #7941 under stalled.

## #203 🟡 [DECIDE] #8041 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-12-27 -->
<!-- marjorie-chase: 96h issue=8041 -->
<!-- ha verify: issue-closed 8041 -->

**Why:** Marjorie dispatched it on 2026-12-22 (Marjorie → Tree: judge pass rate at 58%, under the 60% floor (issue #8035)). Nothing has moved since 2026-12-22. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #8041 under stalled.

## #202 🟡 [DECIDE] #7899 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-12-26 -->
<!-- marjorie-chase: 96h issue=7899 -->
<!-- ha verify: issue-closed 7899 -->

**Why:** Marjorie dispatched it on 2026-12-19 (Update Vault page i-knew-it-i-knew-you-oscar-buzz for the Dec. 15 Oscar shortlist). Nothing has moved since 2026-12-22. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #7899 under stalled.

## #201 🟡 [DECIDE] #7746 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-12-26 -->
<!-- marjorie-chase: 96h issue=7746 -->
<!-- ha verify: issue-closed 7746 -->

**Why:** Marjorie dispatched it on 2026-12-14 (Tell search engines about new era and story pages the day they go live (IndexNow)). Nothing has moved since 2026-12-22. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #7746 under stalled.

## #200 🟡 [DECIDE] #7751 has had no activity for 4 days (~2 min)
<!-- ha filed=2026-12-24 -->
<!-- marjorie-chase: 96h issue=7751 -->
<!-- ha verify: issue-closed 7751 -->

**Why:** Marjorie dispatched it on 2026-12-14 (Marjorie → Tree: Post Taylor's own talk-show appearances (Fallon, #7737) and this week's …). Nothing has moved since 2026-12-20. Holder: unclaimed.

**Steps:**
1. Reply in #marjorie with one word: `assign` (a session takes it this week), `defer` (she stops chasing; it stays open), or `close`.

**Worked if:** the next brief no longer lists #7751 under stalled.

## #198 🔴 [BLOCKING] Sign Quen's own Chrome in to your personal Facebook (~4 min)
<!-- ha filed=2026-12-21 -->

**Why:** Quen now posts the group comments only from its own Chrome, kept apart from the one that holds 4T Watches. That Chrome needs your personal Facebook sign-in and Quen's helper, once. Until then no comment is posted.
**Steps:**
1. Find the Chrome window Claude opened on Facebook (its own profile, no other tabs).
2. Sign in with your personal Facebook account. Stay on your personal profile, not a Page.
3. Sign in to nothing else there. If Chrome offers "Turn on sync", click No thanks.
4. In that window open `chrome://extensions`, switch on Developer mode, click Load unpacked.
5. Paste `%USERPROFILE%\.qwen\browser-use\chrome-extension\packages\chrome-extension\dist\extension` and click Select Folder.
6. Close that Chrome window.
**Worked if:** Claude's first Quen check run reports your profile name instead of `not-signed-in` or `extension-not-connected`.

## #197 🔴 [BLOCKING] Confirm Tree's Claude subscription token is actually set (~3 min)
<!-- ha filed=2026-12-21 -->

**Why:** Tree's daily draft (routine-tree-daily-draft.yml) ran green on 2026-12-20 and 2026-12-21 but drafted nothing both days — its own log shows routine-template.yml's guard logging "CLAUDE_CODE_OAUTH_TOKEN is not set", so the run skips cleanly instead of failing, which hides the outage from every other alarm. The two open tree/draft PRs (#7975, #7964) are healthy, so stale drafts aren't the cause.
**Steps:**
1. Open https://github.com/JW-Incorporated/swift2/actions/workflows/routine-tree-daily-draft.yml and run it now via "Run workflow" (main branch).
2. If its log still shows "CLAUDE_CODE_OAUTH_TOKEN is not set", run `claude setup-token` and paste the new value into Settings → Secrets and variables → Actions → `CLAUDE_CODE_OAUTH_TOKEN`, then re-run.
**Worked if:** the manually run routine-tree-daily-draft.yml opens a `tree/draft/*` PR instead of logging the OAUTH_TOKEN warning.

## #196 🔴 [BLOCKING] Renew the Meta key before Dec 28 (~10 min)
<!-- ha filed=2026-12-21 -->

**Why:** Meta's data access for our key ends 2026-12-30 19:33 UTC (social/metrics/reels/health.json). After that Instagram and Facebook posting and all their numbers stop. Only you can sign in to Meta to renew it.
**Steps:**
1. Follow docs/social/results.md → "Letting us read Facebook reels", steps 1–3: Graph API Explorer, Long Live app, tick every listed permission plus `read_insights` and `pages_manage_engagement`, make it long-lived, test.
2. Copy the new key, then tell Claude in chat "key copied". Claude stores it as `IG_ACCESS_TOKEN` without reading it and runs the check.
**Worked if:** social/metrics/reels/health.json shows a `dataEndsAt` after 2027-03-01.

## #195 🔴 [BLOCKING] Let Claude reach the new Quen window (~1 min)
<!-- ha filed=2026-12-21 -->

**Why:** You want Quen to post the Facebook group comments. The old Quen (4T Watches window) stopped taking messages, so Claude opened a new Quen window in the Swift2 folder. Claude can only send it work after you allow that once, by design.
**Steps:**
1. Click the new Quen window (opened 08:25, folder Swift2).
2. Type `/remote on` and press Enter, then choose Allow/Yes in the box that asks.
3. Leave the window open.
**Worked if:** Claude's `agent-bridge list` shows a quen row whose folder ends in Swift2.

## #194 🟢 [UPGRADE] Type a postal address into the newsletter footer (~1 min)
<!-- ha filed=2026-12-20 -->

**Why:** The Buttondown account, its name and the `BUTTONDOWN_API_KEY` secret are done (Claude, 12-20). The anti-spam law needs a postal address in every email, and only you know which one to use. A PO box is fine.
**Steps:**
1. Open https://buttondown.com/settings/email (Chrome tab is open), click the Mailing address box under Sender, type the address. It saves itself.
2. Reply `done` here.
**Worked if:** the Mailing address box is filled when the page is reloaded.

## #191 🟢 [UPGRADE] Tell us what Instagram's Account Status screen says (~2 min)
<!-- ha filed=2026-12-17 -->

**Why:** Fable's traffic plan: our Instagram posts reach almost no one. If Instagram has stopped recommending the account, more posting won't help, and this screen is the only place that shows it.

**Steps:**
1. In the Instagram app on the Long Live account: Profile → ☰ menu → Settings and activity → Account Status.
2. Screenshot it and send it in chat, or say whether it shows "You can be recommended" for each item.

**Worked if:** we know whether the account can be recommended to non-followers.

## #190 🟢 [UPGRADE] Paste two tracking links into our bios, on your phone (~5 min)
<!-- ha filed=2026-12-17 -->

**Why:** Instagram and TikTok captions can't hold clickable links, so the bio link is how those visitors reach the site. A tagged link lets the weekly numbers show which channel sent each visit.

**Steps:**
1. Instagram app, Long Live account: Edit profile → Links → set the link to `https://www.longlivets.com/?utm_source=instagram&utm_medium=social&utm_campaign=bio`
2. TikTok app, @long.live.taylor2: Edit profile → Website → `https://www.longlivets.com/?utm_source=tiktok&utm_medium=social&utm_campaign=bio`
3. TikTok shows no Website field below 1,000 followers (we have 0): Settings and privacy → Account → Switch to Business account, then repeat step 2.
4. Claude checked on 12-20: Instagram web says links are app-only, TikTok web has no Website field, and Chrome's Instagram is another account. Claude set the TikTok bio text.

**Worked if:** tapping each profile's link opens longlivets.com with that link's tag in the address bar.

## #150 🟢 [UPGRADE] Replace the Awin API token so the merch sync runs again (~5 min)
<!-- ha filed=2026-11-11 -->
<!-- ha verify: workflow-green merch-awin-sync.yml -->

**Why:** Not needed now: the Awin sync was paused on 2026-12-12 until there is an audience. Do this before it resumes. Awin has rejected the stored token (401) on every run since early November, so programmes and links cannot refresh (#6660).
**Steps:**
1. Sign in at https://ui.awin.com, open the account menu (top right) and choose `API Credentials`.
2. Create a new token (or copy the current one if it is shown as active) and copy it.
3. Open https://github.com/JW-Incorporated/swift2/settings/secrets/actions and click `AWIN_API_TOKEN`.
4. Click Update secret, paste the token, click Update secret.
5. In Claude Code (Swift2), say: "HA #150: the Awin token is replaced, turn MERCH_AWIN_SYNC_ENABLED back on and run the sync".
**Worked if:** The newest merch-awin-sync run on that page is green.

## #148 🟢 [UPGRADE] Swap the site's Supabase key from secret to publishable (~10 min)
<!-- ha filed=2026-11-04 -->

**Why:** Production `NEXT_PUBLIC_SUPABASE_ANON_KEY` holds an `sb_secret_` key, so the site's reads skip the database's visibility rules. That hid 31 posts (fixed in code by #6617). The key isn't in public JS today, but any future client import of that variable would publish full DB access.
**Steps:**
1. In Claude Code (Swift2), say: "HA #148: check nothing on the web relies on the public key bypassing RLS". Wait for its OK.
2. Supabase → Swift2 → Settings → API Keys: copy the Publishable key.
3. Vercel → swift2-web → Settings → Environment Variables → NEXT_PUBLIC_SUPABASE_ANON_KEY (Production) → Edit → paste it → Save.
4. Vercel → Deployments → latest Production → Redeploy.
**Worked if:** https://www.longlivets.com/vault/live/tloas still returns 95+ items after the redeploy.

## #144 🟢 [UPGRADE] Reload the Facebook export add-on in Chrome (~1 min)
<!-- ha filed=2026-10-22 -->

**Why:** The nightly Facebook export works and uploads posts, but its last step
(your own group activity) has failed since 2026-10-19, so the weekly reminder
never closes and watchdog #6215 keeps alerting. The most likely cause is that
Chrome still runs the add-on as it was before 2026-10-15. Agents cannot open
Chrome's extensions page.
**Steps:**
1. Open the Chrome profile the export uses.
2. Go to `chrome://extensions`.
3. On the **Long Live FB export** card, click the round reload arrow.
**Worked if:** after the next nightly run, the open `FB group export due — week of ...`
issue closes by itself. If it is still open two days later, say so in chat; it
needs an engineer, not another try by you.

## #126 🟢 [UPGRADE] Affiliate accounts: Awin joins and the Amazon store ID (~20 min)
<!-- ha filed=2026-10-14 -->

**Why:** Not needed now: the extra merch jobs were paused on 2026-12-12 until there is an audience. Do this before they resume. Merch cards can't earn until the Awin and Amazon IDs are set, and merch-matcher-authoring fails until at least one join below is approved.
**Steps:**
1. Go to https://ui.awin.com and note your Publisher ID.
2. Join these advertisers: agolde.com, alamourthelabel.com, clubllondon.us, jenniferbehr.com, meshki.us.
3. Also join: patmcgrath.com, popflexactive.com, unique-vintage.com, Etsy (6220).
4. Go to https://affiliate-program.amazon.com and note your Store ID (ends in -20) and its approval status.
5. Paste both IDs in the Swift2 pipeline PM chat.
**Worked if:** The PM confirms NEXT_PUBLIC_AWIN_ID and NEXT_PUBLIC_AMAZON_ASSOCIATES_TAG are set in Vercel.

## #100 🟢 [UPGRADE] iOS-1: test the new app on iPhone + iPad (~40 min)
<!-- ha filed=2026-10-04 -->

**Why:** Not needed now: app releases were paused on 2026-12-12 until there is an audience. Do this before they resume. It is One UI's iOS-1 gate: nothing more is built on iOS until iPhone and iPad are checked.

**Steps:**
1. iPhone (coordinate with the iPhone tester) and your iPad: open TestFlight → Long Live → Install/Update.
2. Follow docs/plans/one-ui/device-checklists.md → "iOS-1": iPhone 7 steps, iPad 8 steps.
3. Never type numbers — tap Send report and run Speed test mode; reports reach issue #4791.
4. Reply one line per device, e.g. `iPhone: pass 1-6, fail 7: <what you saw>`.

**Worked if:** both devices reply all-pass, or each failure names what was on screen.

## #99 🟢 [UPGRADE] Send two app IDs so longlivets.com links open the app (~5 min)
<!-- ha filed=2026-10-04 -->

**Why:** Not needed now: app work was paused on 2026-12-12 until there is an audience. Do this before it resumes. Universal links (One UI H6) need the Apple Team ID and the Play app-signing SHA-256 in the link files.

**Steps:**
1. Open https://developer.apple.com/account → Membership details → copy the 10-character Team ID.
2. Open https://play.google.com/console → Long Live → Test and release → App integrity → Play app signing → Settings.
3. Under "App signing key certificate", copy the SHA-256 certificate fingerprint.
4. Paste both into the Claude chat (copy-paste, no typing). They are public identifiers, not secrets.

**Worked if:** both values appear in docs/one-ui/drafts/well-known/ in place of the placeholders.
