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
