# Comments for the Facebook fan groups

Every morning a page with popular posts from the fan groups, and two comments to choose from under each. **Quen posts them** (owner, 2026-12-21): the owner's local agent session types each comment into the owner's own Facebook, see "Quen posts them". Nothing in this repo does it, and nothing likes, reacts or shares. Our own group posts are off ([`group-posts.md`](group-posts.md)). Code: `scripts/social/groups/comments/`. Decisions: `docs/decisions.md` 2026-12-14, 2026-12-21.

## The day

| Time | What | Where |
|---|---|---|
| 5:00 | The Facebook export opens five groups, one page load each. Before it uploads and deletes the local file, it keeps the posts of the last four days for the page | `scripts/knowledge/fb-export-run.mjs`, `fb-lively-posts.mjs` |
| 7:00 | The page is made, as soon as the export has reported (it waits up to three hours), and opened once: `Documents/Long Live to review/Facebook comments.html` | `make.mjs` |
| 12:00 | A second try, only when the first gave no comments | `make.mjs` |
| Sunday 23:30 | The other groups, for the site's own numbers only. None of them gets comments | `fb-export-task.ps1` |

All times are the PC's. "Copy and open post" copies the comment, opens the post in a new tab and marks it done in that browser. A page that is not from today says so at the top in red, with its date, whatever went wrong with the new one.

## How a post gets on the page

1. **The group** (`pick.mjs`): active, English, rules read in the last 30 days, and `aiText` is `no-rule-found`. A group that bans AI text, or may ban it, is out before its posts are even kept. So is one that removed something of ours, and everything stops after a Facebook warning or under `SOCIAL_FREEZE`.
2. **The post** (`pick.mjs`): at most 48 hours old, or four days where little is new, size against age, never one he got before. Code skips the sensitive topics, then a model in the house reads what is left and skips again (`screen.md`). It also lists the names of private people in the text, and code takes them out.
3. **The comments** (`claude.mjs`, `claude.md`): Claude gets all posts of the day in one question and gives five comments for each, or skips it. Code refuses (`rules.mjs`: links, our site, made-up life, unkind or brand words, numbers and people that are not in the post, too close to an earlier comment) and takes the best two of different kinds. When Claude does not answer twice, two local models write instead (`voice.md`, `judge.md`), and the page says so. Three posts for a lively group, two for a slow one, 15 in all, fewer when little is good.

Posts are written by strangers. The models get them as JSON data, have no tools, and can only answer in a fixed shape.

## What goes to Claude

The words of at most 40 posts a day, Facebook's description of their picture, their size, and a letter for the group. No name of a member, no address, no name of a group, and nothing that a check skipped. Also our own last comments. It goes through `claude -p` under the owner's own subscription: one call a day and one retry, no tools, no MCP, no settings, an empty folder, no saved session, and no API key, so nothing is billed. The task needs Claude Code signed in on this PC.

## What stays on the PC

Everything else. `~/.longlive/groups/comments`: post text (deleted after two days, like the page), fingerprints of the posts he got with our own comments, the newest post number of each export, and Quen's step and answer files (links and comments, gone after eight days). The Chrome profile kept for Quen is in `~/.longlive/groups/chrome-quen`. The log has numbers and codes only. No post, name, group or address belongs in this repo, the database, a log or a pull request. The one exception is the owner's own private Discord channel below, and the only thing that reaches the repo is the daily counts.

## Quen posts them

`quen.mjs` (task "Long Live Facebook Comments Quen", 7:50, 10:40 and 12:10, set up by `../install-quen-task.ps1` after `install-task.ps1`) has Quen, the owner's local agent session, post the comments, through agent-bridge. The program stays in charge for the whole run and gives Quen **one small step at a time**, never the day. It asks only the Quen window whose folder is exactly this project's (`~/Documents/Claude/Projects/Swift2`), never another project's and never a folder that only ends the same. One run a day posts; a start while a run is going does nothing, and one after it finds the day done.

1. **The profile** (`quen-chrome.mjs`). Quen comments in a Chrome profile of its own, `~/.longlive/groups/chrome-quen`, signed in to the owner's personal Facebook and to nothing else. It is never the owner's everyday Chrome, which holds mail, money and the watch business. Before Quen hears of the day, code reads the names of the profile's sign-in cookies (never a value) and refuses when the folder is missing, Facebook is not signed in, Facebook is acting as a Page (the `i_user` cookie, the same sign the export uses), or Google is signed in there. A Chrome left open on that folder is closed first. It then starts plain Chrome on the profile with a "door" tab served from this PC, and waits for Quen's own browser extension in that profile to connect. The door page gives its word once, to the first request, which is that Chrome opening the tab; anyone who opens the address later, in any browser, gets the page without it.
2. **The door** (step 1). Quen must give back a word that is only in the title of the door tab, and say which name is next to the comment box. The step does not say where the door is, and the word is in no file, so Quen can only read it in the tab list of the Chrome this program opened. A reload of the door tab loses the word, and the day is refused: the safe side. No word: the day is refused. A name that is not `expectedProfileName`, or a Page or the watch account: refused, with a warning in the ledger. Without `expectedProfileName` the run ends here, nothing is posted, and the log says `profile-name-reported`: the name is in `quen/<date>-step-1.json`, for `~/.longlive/groups/quen.json`.
3. **The look at earlier days**: one step per comment of the days before, at most 15 a run, see "Next-day look".
4. **The cards**: one step per card, best-ranked first, at most the day's cap (3 a day for the first 7 days of Quen posting, 6 for the next 7, then 15). The step holds one link and the exact words of one option with its id. Quen types them, reloads the page, and reads our comment back: the name shown on it and its comment number.
5. **Between two cards** the program, not Quen, waits 4 to 8 minutes, then reads `SOCIAL_FREEZE`, the ledger and the stop file again. Any of them ends the run there; the cards that never went stay unsent and may go another day.

**A refused day** posts nothing and tells the owner once, in one line in the private Discord channel ("Group comments did not run on <date>: the Chrome profile for Quen is not signed in to Facebook."). A refusal before the door writes nothing down, so the next start of the same day tries again.

**The stop file.** `~/.longlive/groups/quen.stop`: while a file of that name exists, no run starts and a run that is going ends before its next card. Any person or agent may make it; take it away to let the comments run again. Each card's step also tells Quen to post nothing when it is there.

**Every answer is checked by code** (`quen-result.mjs`). Quen answers each step with one small JSON file. Only fixed keys, a fixed word for every choice (`posted`, `skipped`, `stopped`; a reason from a short list), the option id it was handed, a name, a comment number and counts are allowed. Quen never gives the text of a comment: it names the option, and code knows the words. Any other key, a sentence, an address, another option or another card's id refuses the whole answer; the log names the step and a code, never what the answer said. What Quen replies in chat is never read.

| What happens | The run | Ledger |
|---|---|---|
| An answer that code refuses | ends | `warning` |
| A card's answer never comes (15 minutes) | ends; that card never goes again | `warning` |
| Quen reports `stopped` (a Facebook warning, "too fast", a block, a CAPTCHA, a login page, another account) | ends | `warning` |
| Quen reports `skipped` for anything but a post that is gone or comments that are off (the only two reasons to go on to the next card) | ends: the answer is refused | `warning` |
| The comment read back shows another name | ends | `warning` |
| The run died with a card out (PC off, task stopped); found by the next start after 30 minutes | over | `warning` |
| A freeze, the stop file, a Facebook warning from elsewhere, or the Quen session gone, between two cards | ends | none |
| A look whose answer never comes | ends; it is asked again | none |

A `warning` stops every part for 72 hours and until a person has cleared it, exactly as after a warning from Facebook.

**"Posted" gets a second look the same run, by Quen.** A card Quen reports `posted` counts as `pressed`, as before. It counts as `readBack` only when Quen says it found the comment again after the reload, under the expected name, with a comment number no other card of the day has. That is still Quen's word: code checks what the answer says, not the page. It catches a comment that was typed but never appeared; it does not catch a Quen that invents the second look. The separate check is the next-day look below, and a removal found there counts whatever was said the day before. The owner's daily line says both ("Quen posted 3 of 3 comments on <date>, 2 read back by Quen."), and so does the counts file.

**Slow start.** The cap ramps as above, counted from the first day cards went to Quen (`dailyCap`).

**Next-day look.** Each run first asks Quen, one step each, to open the comments it posted on the days before (link, our exact text, the comment number) and report `still-up`, `removed` or `unknown`, and for one that is still up how many reactions and replies it has. `removed` goes to the ledger as a `removed` event for that card's group, so the existing rule applies (that group and groups with the same admin are out until a person has looked) and the day's `removals` count goes up; `unknown` counts for nothing. What Quen posted is kept for this in `quen/<date>-checks.json` (link, our text, group, comment number; deleted after eight days like the step files), because counting a day empties its page file. An answered comment is never asked again, so a removal is recorded once; one with no answer is asked again at the next run until its day is more than eight days old (long enough to outlast a 72-hour stop). A day whose checks file is gone is let go. Each comment gets this one look.

**What the comments are worth.** The counts file of a day Quen posted also carries `readBack` (read back by Quen the same run), and from the next-day look `stillUp`, `reactions` and `replies` on our comments. Numbers only, like the other five keys (`counts.mjs`, `VALUE_KEYS`); the Thursday scorecard prints them. A day without them (before this, or a day nothing was posted by Quen) simply has the five. A look that comes only after its day was counted (two days, for example after a stop) is not in the file.

**How long a run lasts.** A usual day is short: 3 cards take about a quarter of an hour, 15 about two and a half hours. The task's time limit (9 hours) is above the longest a 15-card day can take when every step uses all its time (`worstRunMs`, a little over 7.5 hours), so the limit never cuts off a card; a test holds the two together.

The owner gets one line a day in the private Discord channel, no ping, nothing to do; without a webhook, none. The comments are not read by a person before they go out (`decisions.md` 2026-12-21 lists the risk).

### Signing in the Quen profile (once, the owner)

Claude opens the profile's window: `node scripts/social/groups/comments/quen-chrome.mjs --open`. In that window, and only there:

1. Facebook's sign-in page is showing. Sign in with the personal account. If Facebook offers to switch to a Page, stay on the personal profile.
2. Sign in to nothing else in this window: no Google account, no Chrome sync ("Turn on sync" → No thanks), no mail.
3. In the address bar type `chrome://extensions` and press Enter. Switch on "Developer mode" (top right). Click "Load unpacked", paste `%USERPROFILE%\.qwen\browser-use\chrome-extension\packages\chrome-extension\dist\extension` into the folder box (the same unpacked "Qwen Code" copy the everyday Chrome uses), and click "Select Folder".
4. Close the window.

Then the first run only reports the profile name (step 2 above), Claude puts it in `quen.json`, and the next start posts, the same day when there is one left. When Facebook signs the profile out, the daily line says so and step 1 is done again.

## On the phone, and the counts

`phone.mjs` (task "Long Live Facebook Comments Phone", 7:45, 10:30 and 12:30) used to send the cards of the page to a private Discord channel that only the owner sees, through that channel's webhook. Since 2026-12-21 its task only counts and sends the counts: cards go to Quen (above), and a card Quen posted counts as pressed. What follows describes the owner-marks path, which still counts any card that went out that way. Per post: one message with the group, the link and how to mark it, then one message per comment, so that "Copy Text" on the phone copies just the comment. The owner opens the link, pastes, presses Post, and reacts ✅ on the first message when they posted it, ❌ when they skipped it. No pings, no preview of the post. Each card goes out once.

Once a day is two days old (so a ✅ added that evening or the next day still counts), the next start reads those marks and keeps the counts of that day: comments offered, posted by the owner (✅), removals and warnings from the ledger. It then sends them to `social/metrics/groups/<YYYY-MM-DD>.json` in one pull request through the owner's own `gh` on this PC, with auto-merge on, the way `growth-snapshot.yml` lands `social/metrics`. There is one such pull request at a time: while one is open, the next start sets auto-merge on it again instead of opening a second, and a day counts as sent only once its pull request has auto-merge on. A branch whose pull request could not be opened is deleted again. `phone.mjs --probe` sends one test card, and run again prints only how many reactions it has: the way to prove the read-back once the channel exists. Only these keys can be in that file, all numbers: `date`, `offered`, `pressed`, `removals`, `warnings`, and on days Quen posted `readBack`, `stillUp`, `reactions`, `replies` (`counts.mjs`, `countsOnly`). The Thursday step reads them (`scripts/social/learning/collect.mjs`, `groupsBlock`).

A day gets no file, which Thursday shows as "no data", never as zero, when the PC did not make a page that day, when its cards never went out (no webhook), or when the marks could not be read within eight days. A day the PC was on with nothing to offer is a real zero. The cards with group names and comments stay in `~/.longlive/groups/comments/phone/` until the day is counted, at most eight days. A day that is counted but not on main yet is never deleted by that limit: it stays until its pull request lands, so a red build cannot make it "no data". Only after 30 days is it dropped, with one log line (`dropped <date>: counts never landed`). The webhook address is in `~/.longlive/groups/phone.env` (`GROUP_COMMENTS_WEBHOOK_URL`) and is never logged.

**Setting it up**, after `install-task.ps1`: in Discord, make a channel only the owner can see, then Edit Channel → Integrations → Webhooks → New Webhook → Copy Webhook URL. Then run `powershell -ExecutionPolicy Bypass -File scripts/social/groups/install-phone-task.ps1 -WebhookFromClipboard`, which takes the address from the clipboard and empties it (without the switch it asks for it, hidden). It needs `gh` signed in. `-NewWebhook` replaces the address, `-Remove` takes the task away.

## Setting it up, and updating it

**First pull main in the checkout that the export runs from** (`-ExportCheckout`, normally `Documents\Claude\Projects\Swift2`). The export task and the Chrome extension run from that checkout, not from the page's own copy, and the script stops when the new export is not there. Then run once, in that checkout:
`powershell -ExecutionPolicy Bypass -File scripts/social/groups/install-task.ps1`. It replaces the old group-post task and shortcut, moves the export to 5:00, and gives it the groups from the list on this PC. Run it again when that list changes. `-Remove` takes the page away again.

A trial without writing or opening anything: `node scripts/social/groups/comments/make.mjs --dry --out FILE`.

## Weak points

- **Only posts with an address.** Facebook fills in the address of a post only when a mouse is over its time, and since December the time is a picture without words. The export now finds that link by its place and hovers it (`blankTimeLink` in `fb-extension/harvest-core.js`). If Facebook moves it, only posts with a photo are left, about half.
- **The age is an estimate.** The time is hidden too, so it is worked out from the post numbers between two exports (`ageFrom`). The first time it takes older numbers from the collector's comment files (`olderMarks`).
- **No model sees the pictures**, only Facebook's short description of them.
- **Names are found by a model**, so one can slip through to Claude.
- **The checks read words, not meaning.** Code stops a number or a person that is not in the post. It does not stop a false claim without one, like "she wore it at the Eras opener". Only the prompt and the person who reads it do. A comment can also be flat or miss the joke.
- **A comment he made on his own** is not known here, so such a post can turn up.
- **A mark is a reaction**, read back through the webhook. One the owner forgets counts as offered, not posted. Anyone else in that channel would count too, so it must stay the owner's alone.
