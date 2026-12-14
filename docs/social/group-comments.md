# Comments for the Facebook fan groups

Every morning a page with popular posts from the fan groups, and two comments to choose from under each. **A person posts.** Nothing here types, sends, likes or comments on Facebook. Our own group posts are off ([`group-posts.md`](group-posts.md)). Code: `scripts/social/groups/comments/`. Decision: `docs/decisions.md` 2026-12-14.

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

Everything else. `~/.longlive/groups/comments`: post text (deleted after two days, like the page), fingerprints of the posts he got with our own comments, and the newest post number of each export. The log has numbers and codes only. No post, name, group or address belongs in this repo, the database, a log or a pull request.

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
