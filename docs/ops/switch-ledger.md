# Switch ledger

Append-only log written by `scripts/ops/set-switch.mjs` (decisions.md 2026-10-06).
Every agent flip of a repo variable lands here: UTC time, name, old -> new, reason.
Freeze switches include `SOCIAL_FREEZE`, `CONTENT_AUTOMERGE_FREEZE`,
`TIDEWATCH_FREEZE`, and the database-backed `PUSH_FREEZE`. Agents may only set
these to `true`; only the owner may lift them.

| UTC time | Variable | Change | Reason |
|---|---|---|---|
| 2026-10-18T19:44:37.255Z | COMMUNITY_SCAN_ENABLED | true -> false | founder 2026-10-18: retire hot_thread daily scan |
| 2026-12-13T01:43:01.651Z | COMMUNITY_CRAWL_ENABLED | true -> false | paused until there is an audience (owner decision in chat 2026-12-12, decisions.md 2026-12-12) |
| 2026-12-13T19:18:15.521Z | GROUP_POSTS_ENABLED | (unset) -> true | owner 2026-12-13: group posts from his own profile are fine and the social engine should run; tool reviewed and merged (#7707, #7709); a person presses Post |
| 2026-12-14T03:10:06.222Z | GROUP_POSTS_ENABLED | true -> false | owner 2026-12-13: the first suggested post reads like a trivia card, not like a person new to the group; paused until the posts are rewritten |
| 2026-12-14T15:45:13.378Z | SOCIAL_VIDEO_ENABLED | (unset) -> true | owner 2026-12-14: reels, carousels and stories post automatically on their schedule; he approves the first 5/3/5 (decisions.md, #7769) |
| 2026-12-14T15:45:14.490Z | SOCIAL_CAROUSEL_ENABLED | (unset) -> true | owner 2026-12-14: reels, carousels and stories post automatically on their schedule; he approves the first 5/3/5 (decisions.md, #7769) |
| 2026-12-14T15:45:15.658Z | SOCIAL_STORIES_ENABLED | (unset) -> true | owner 2026-12-14: reels, carousels and stories post automatically on their schedule; he approves the first 5/3/5 (decisions.md, #7769) |
| 2026-12-14T15:45:16.834Z | SOCIAL_FORMAT_PLANNER_ENABLED | (unset) -> true | owner 2026-12-14: reels, carousels and stories post automatically on their schedule; he approves the first 5/3/5 (decisions.md, #7769) |
| 2026-12-14T15:45:17.946Z | SOCIAL_REEL_PLANNER_ENABLED | (unset) -> true | owner 2026-12-14: reels, carousels and stories post automatically on their schedule; he approves the first 5/3/5 (decisions.md, #7769) |
| 2026-12-20T23:33:51.522Z | YOUTUBE_ENABLED | (unset) -> true | owner chose direct YouTube upload 2026-12-20; channel Long Live Fan Timeline signed in, secrets set |
| 2026-12-22T17:24:45.009Z | YOUTUBE_ENABLED | true -> false | owner 2026-12-22: YouTube must post on Marjorie's Google account, not the owner's; off until her channel is signed in |
| 2026-12-22T18:39:38.304Z | YOUTUBE_ENABLED | false -> true | owner 2026-12-22: YouTube moved to Marjorie's Google account; new channel Long Live Fan Timeline UCnARvC4kh0mFUnsTSbgIeLw signed in, secrets replaced |
| 2026-12-23T18:45:53.455Z | SOCIAL_DAY_MATH_ENABLED | (unset) -> true | owner 2026-12-23: 'do cool stuff' - Day Math carousel (PR #8067, Opus-reviewed) goes live; weekly carousel cap unchanged at 1 |
