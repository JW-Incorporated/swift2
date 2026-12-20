# Human actions — Swift2

<!-- ha-format: 2 -->

> **11 open.** Closed items are in `HUMAN-ACTIONS-DONE.md` — you never need it.
> To close one: reply `done` (or `skip <why>`) to its card in the project's human-action channel.
> Anything else you reply is forwarded to a thread on the card.

## #194 🟢 [UPGRADE] Open a free Buttondown account for the weekly email (~10 min)
<!-- ha filed=2026-12-20 -->
<!-- ha verify: secret-exists BUTTONDOWN_API_KEY -->

**Why:** You said yes to a "new on Long Live" weekly email. Buttondown handles sign-up confirmation, unsubscribes and the legal footer itself. Free up to 100 subscribers, then about $9/month. Only you can open the account.
**Steps:**
1. Go to https://buttondown.com and sign up with your email; name the newsletter `Long Live`.
2. In Buttondown → Settings → Basics, enter a postal address for the footer (the law requires one; a PO box is fine).
3. In Buttondown → Settings → API, copy the API key.
4. Go to https://github.com/JW-Incorporated/swift2/settings/secrets/actions/new, name `BUTTONDOWN_API_KEY`, paste the key, click Add secret.
**Worked if:** the repo secret `BUTTONDOWN_API_KEY` exists; this item then closes itself and Claude builds the sign-up box.

## #193 🟢 [UPGRADE] Connect a YouTube channel so reels also post as Shorts (~10 min)
<!-- ha filed=2026-12-20 -->
<!-- ha verify: variable-equals YOUTUBE_ENABLED true -->

**Why:** You said yes to YouTube Shorts. The code is built (PR #7919) and stays off until a channel is connected. Our posting service, Zernio, likely adds about $6/month for the extra account.
**Steps:**
1. On YouTube, create or pick the Long Live channel, then verify it at https://www.youtube.com/verify.
2. In the Zernio dashboard (https://zernio.com), click Connect YouTube and pick the identity that owns the channel (the Brand Account if it is one).
3. Reply `done` here; Claude then turns on `YOUTUBE_ENABLED` and watches the first Short.
**Worked if:** the repo variable `YOUTUBE_ENABLED` is `true` (Claude sets it after your reply); this item then closes itself.

## #192 🔴 [BLOCKING] Take down or correct two posts about a withdrawn story (~5 min)
<!-- ha filed=2026-12-19 -->
<!-- ha verify: issue-closed 7910 -->

**Why:** `clue-1989-elevator-eighteen` is no longer on the site, but a Facebook reel and an Instagram reel about it are still public and now inaccurate. Only the apps can delete or caption-correct them.
**Steps:**
1. Facebook app: open https://www.facebook.com/reel/1970679524342797 and delete it, or edit the caption to say the story was corrected/removed.
2. Instagram app: open https://www.instagram.com/reel/DhGl2KUns6m/ and delete it, or edit the caption to say the story was corrected/removed.
3. Reply here saying which you did (deleted or corrected) for each, so it can be logged.

**Worked if:** both posts are deleted or their captions say the story was corrected, and we know which so it can be logged in `social/withdrawn-handled.json`.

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
3. If TikTok shows no Website field: Settings and privacy → Account → Switch to Business account, then repeat step 2.
4. The Facebook Page link is already set (Claude did it in Chrome on 12-18). Both of these are phone-only.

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
