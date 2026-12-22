# A content PR that will not land

A content PR (label `automerge:content`, or a `vault/<date>` branch) is meant to merge by itself within minutes of
its checks going green. The watchdog opens the alert **"Watchdog: content update(s) stuck for 12 hours"** when one is
still open after 12 hours and cannot land (`scripts/watchdog/check-content-prs.mjs`, hourly). The stories in it are
not on the site until someone repairs it. No label silences the alert, and it closes itself when the list is empty.

Nothing here needs the owner. Two readers use this page, and they do different parts:

- **Marjorie's ops routine** (`docs/agents/runner-prompts/marjorie-ops.md`, handler `content-prs-stuck`) has no
  worktree and never edits content. She does the repairs marked **(Marjorie may)** below, comments what is wrong
  on every other PR, and the alert stays open for the owner to start a session.
- **A Swift2 session** (the prompt in the alert body) does every repair on this page.

## "conflicts with main" (session only)

Another PR changed the same lines first. Since 2026-12-21 a new story is its own file
(`docs/agents/content-shift.md`, "Where a new story goes"), so what is left are two PRs that changed the same
existing row, or the Clownbot lore file, where every sweep moves the same date line.

1. Work in a git worktree of the PR's branch (`gh pr view <n> --json headRefName`). Merge `origin/main` into it.
   Do not rebase and do not force-push.
2. **Keep both sides. Never drop a story, a source or a recheck note.** Two rows added at the same place: keep
   both, and close the first one's brackets before the second begins. One row changed by both: keep every fact
   and every source from both, the newer date where there is one date, and each source link once.
3. Git also joins some changes without telling you, and the result can be wrong. Run `npx eslint supabase`: a
   duplicate key (two `relatedIds` on one row) means the later one silently wins. Keep the longer list.
4. Run `npm run sync:content`, then `npm run validate:content`, `npm run check:voice -- --base-ref origin/main`,
   `npm run check:story-urls -- --base origin/main`, `npm run check:content-inert` and `npm run test:corpus`.
   Never stage `docs/audits/theory-resolutions.md`.
5. Commit the merge, push to the PR's branch, and write on the PR what conflicted and how both sides were kept.

## "still a draft, so nothing will merge it" (Marjorie may)

The Vault Run opens its PR as a draft and its publish job marks it ready. A run that tried to repair an older PR
and could not also turns that PR back into a draft. Read the last comment for why. When the cause is gone, mark
it ready (`gh pr ready <n>`), remove a `founder-decision` label that was only put there for that cause, and the
auto-merge gate picks it up.

## "parked with `<label>`, so auto-merge is off" and "auto-merge is off" (Marjorie may)

A content PR lands only through auto-merge, and `auto-merge-content.yml` will not arm one that carries `hold`,
`cie:escalate` or `founder-decision`. The Vault Run adds `founder-decision` to a PR it could not repair and
never looks at a parked PR again, so a parked PR waits for whoever reads this. Read the comment that parked it.
The cause is gone (a test that was red for every PR, say): remove the label, and the gate arms the PR on that
event. The cause is a real founder call: leave the label, and say in the alert which decision is waited for.
"auto-merge is off" with no such label: arm it, `gh pr merge <n> --squash --auto`; it still merges only when
`build` is green.

This is by design, not a false alarm: a `vault/*` PR that someone left unarmed on purpose (to look at it
first, say) is reported after 12 hours like any other. A content PR has no way to land but auto-merge, so one
that is held open by hand needs a person to come back to it, and the alert is what brings them. Arm it, close
it, or say on the alert what it waits for.

## "`build` is red" (Marjorie comments the failing step; a session fixes the content)

Open the failed step. `build-content` runs only what a content PR can break. Its corpus tests block only when
this PR's content causes the failure: a test that fails beside others but passes alone, or one that is red on
`main` too, is reported as a warning and does not hold the PR (`scripts/test-corpus.mjs`). So a red build here is
about the content: fix the content on the branch.

One message has its own repair. "`<era>.mjs` has N more row(s) than the base" (`check:story-urls`) means the
PR added a story to an era file. Move each new row, unchanged, into its own file beside it,
`<era>.<YYYY-MM-DD>-<name>.mjs` (`docs/agents/content-shift.md`, "Where a new story goes").

## "no `build` check ran on its last commit" (Marjorie may: `gh pr update-branch`)

A push made with the default Actions token starts no workflows. Push an empty commit to the branch from a
session, or use `gh pr update-branch <n>`.

## Two PRs that write the same generated file (session only)

The official-store sync (`merch-official-sync/*`) writes all of `supabase/seed/merch/official.mjs` each time, and
a sync PR younger than 3 days stops the next sync from opening one. So one stuck sync PR stops the store data.
Repair the newest one as a conflict above. Where a hand edit on `main` and the sync disagree about one product,
keep the one with the newer `verifiedAt`, with the stock state that belongs to it. Then close the older sync PRs
with a comment naming the newer one: each sync is a full reading of the store, so the newer one holds all of it.

## A PR that another PR has replaced (session only)

When a later run already carries the same stories (the Vault Run says so in a comment), close the older PR with
a comment that names the newer one. Check first that every story of the older one is in the newer one or on
`main`.
