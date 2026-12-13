# Human actions — Swift2

<!-- ha-format: 2 -->

> **8 open.** Closed items are in `HUMAN-ACTIONS-DONE.md` — you never need it.
> To close one: reply `done` (or `skip <why>`) to its card in the project's human-action channel.
> Anything else you reply is forwarded to a thread on the card.

## #187 🟢 [UPGRADE] Let us read how Facebook reels do (~10 min)
<!-- ha filed=2026-12-13 -->

**Why:** Our Meta key may post to the Facebook Page but not read its numbers. Until it has `read_insights`, Facebook reels show only likes and comments, no reach and no watch time. Instagram is not affected. Nothing breaks if this waits.
**Steps:**
1. Open https://developers.facebook.com/tools/explorer and pick the Long Live app.
2. Under Permissions keep every permission already listed and add `read_insights`. Click Generate Access Token and approve.
3. Make it long-lived the same way as the last time (docs/social/pipeline.md, Facebook Page cross-posting).
4. Open https://github.com/JW-Incorporated/swift2/settings/secrets/actions and click `IG_ACCESS_TOKEN`.
5. Click Update secret, paste the key, click Update secret.
6. Reply `done` here.
**Worked if:** two days after the next Facebook reel, the weekly report shows its reach.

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
