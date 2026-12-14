# Facebook group posts

Code: `scripts/social/groups/`. Plan: `docs/specs/2026-12-13-social-growth-engine.md` section 6. Decision: `docs/decisions.md` 2026-12-13.

Facebook has no API for groups, so a person posts. This tool does everything before that press: it picks a group and a piece, checks them against that group's rules, our limits and the sources, and writes one card a day at most. It opens no Facebook page and sends nothing.

## What runs

| Command (`node scripts/social/groups/cli.mjs ...`) | What it does |
|---|---|
| `plan --days 14 --out plan.md` | A sample plan. Writes no ledger, needs no switch |
| `check` | Builds every wording of every piece against today's archive and names the ones that no longer hold. Needs no list of groups |
| `init` | Starts the ledger, once |
| `card` | Today's card, or the reasons for none. `--page` marks one that the page shows |
| `recheck` | Asks everything again. Exit code 1 means no |
| `record pressing --actor person` | Asks everything again, then notes that Post is about to be pressed |
| `record posted`, `pending` | What happened to the card. `pending` means it waits for an admin. Belongs to the last card, also after midnight; `--card ID` names another |
| `record unused`, `unanswered` | A person says nothing went out after all, which frees the card. Nobody answered, which does not |
| `record seen`, `unseen` | Written by the page: the card was on the screen, or it never was, which frees it |
| `record removed --group ID`, `resumed --group ID` | A group removed a post. A person has looked |
| `record warning --group ID --note "..."` | Facebook warned. Everything stops for 72 hours, and until `record cleared` |
| `record cleared` | A person has looked at the warning. Does not shorten the 72 hours |

## What is not in this repo

This repo is public. The names, addresses and rules of the real groups, every plan, the cards and the ledger are in `~/.longlive/groups` (or `GROUP_POSTS_DIR`) on one PC. Never write a group's name into code, docs, issues or a pull request.

`groups.json` there is the list of groups. `groups.example.json` shows its shape, with invented groups, and the tests run on it. `registry.mjs` checks every field and refuses a list that is missing, has an unknown field, or is still the example.

## What stops a post

| Protection | Where |
|---|---|
| `GROUP_POSTS_ENABLED` is not exactly `true`. `SOCIAL_FREEZE` is on, or cannot be read | `switches.mjs` |
| A Facebook warning in the last 72 hours, or one that no person has cleared | `limits.mjs` |
| The group is paused or closed, talks in another or an unchecked language, or its rules were read more than 30 days ago | `limits.mjs`, `build.mjs` |
| The group bans AI text, or may ban it. Our facts are written by a model as much as our sentences are, so it gets no card at all | `build.mjs` |
| A removal, a post that waits for approval or a question without an answer, in this group or in one with the same `sharedAdmin` | `limits.mjs` |
| More than one card a day in all, or one a week per group | `limits.mjs` |
| The same piece twice on a day or within 28 days, the same words ever, or prose close to an earlier post | `limits.mjs`, `text-rules.mjs` |
| The site is named where the group does not allow it, where its rules were read only in part, in our first post there, twice in a row, or in words that are not on our list. "Saturdays only" means 08:00 to 22:00 UTC, when it is Saturday from the US West Coast to Central Europe | `limits.mjs`, `text-rules.mjs` |
| A source story is held, withdrawn, or its body does not say what we quote. A number, name, title or "first/most/only" that is not in the quotes | `facts.mjs` |
| A blocked topic, brand talk, bait, an order, a fake question, an "I" or "we", or a feeling that nobody told us about | `text-rules.mjs`, `../links/topics.mjs` |
| The ledger is missing, empty, cut off or edited | `ledger.mjs` |
| The card, its steps or its messages are not letter by letter what the builder makes now | `recheck.mjs` |

A card without an answer counts as posted. `unused`, when a person says that nothing went out, gives its place back, and so does `unseen`, when its page was never on a screen.

**Posts are text only.** The photos in our archive belong to agencies and photographers, and a credit line is not permission to post them in a group.

**A lost ledger does not reset the limits.** `init` refuses while a ledger, a card or the mark beside the folder is left. `init --again` is the way out: it keeps the old files under another name, carries the saved cards over, holds everything for a week, and holds each group until `record resumed`. One run writes at a time (`lock.mjs`). The checks catch accidents and quick edits. They do not stop someone who rebuilds every file, or who deletes the folder and the mark.

## How the card reaches the person

Not at the moment. The owner stopped our own posts on 2026-12-14, and the daily page now shows comments for posts by others ([`group-comments.md`](group-comments.md)). `card` still makes a card in a terminal when the switch is on.

After a removal or a warning, a person has to tell Claude when it is sorted out (`record resumed`, `record cleared`): the comments page reads the same ledger and stops too.

## Adding to it

- **A group or a rule:** read the group's own page in full, put the rules in our own words into the local `groups.json`, and set `rulesReadOn`. When some rules were only seen in short, `rulesRead` is `part`. Name no admin or member there either.
- **A piece:** the shape and the rules of writing one are at the top of `pieces.mjs`. Quote the body of a story, never its headline or lead. Run `check` afterwards. It reads words, not meaning, so read the post as a member would.
- **The site's permission:** `permission` becomes `asked` with the day, then `granted` or `refused` with the day.

## Not there yet

- **Nothing reaches a phone.** The card is also built as messages for the `tree-facebook` channel (`card.mjs`), but sending needs a bot token that only a workflow has, and a public repo is no place to hand the card over.
- **What we think of a photo** (`../links/photo-looks.json`) is part of the code, so it is as old as the last run of the installer.
- **Other uses of the same Facebook account** are not visible here, so the shared daily cap of the spec is a step, not a check in code.
- **A browser worker cannot press Post.** `steps.mjs` writes the card as steps that it can follow. The press, the last check before it and the look at the mood of the group are marked for a person. A worker needs an approval that code can read, and a decision entry.
- **Pictures and videos.** Only what we make ourselves, without photos of others, could go along. Nothing of that kind exists yet.
