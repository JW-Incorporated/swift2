# Facebook group posts

Code: `scripts/social/groups/`. Plan: `docs/specs/2026-12-13-social-growth-engine.md` section 6. Decision: `docs/decisions.md` 2026-12-13.

Facebook has no API for groups, so a person posts. This tool does everything before that press: it picks a group and a piece, checks them against that group's rules, our limits and the sources, and writes one card a day at most. It opens no Facebook page and sends nothing.

## What a post sounds like

Like a person typing in a group: one or two short casual lines in small letters, 180 characters at most, with one easy question that anyone can answer. No lists, no headings, no facts told as a lesson, hardly any emoji. Example: "ok which taylor christmas song is the best one? i'm going with christmas tree farm".

- **The first post in a group is a hello with a question**, and no other post says "new here". "First" means that the ledger has no used card for that group. The card tells the person to take those words out when they have posted there before.
- **Light opinions are fine**, because a real person reads, edits and posts every one: "i'm going with", "i'd pick", "my pick", "i can't decide" (`OPINION` in `text-rules.mjs` is the whole list). Any other "I", "me" or "my" is refused, so no text makes up a show, years as a fan, a family or a memory.
- **Never hide who is posting.** No "just a random fan", and the card says to answer yes when somebody asks about a fan site.
- **Nothing about family.** A question about somebody's mother can hurt.
- **The site is named rarely**: in a piece of its own that says openly that we made it, after three posts in that group without it, and once in 28 days over all groups. The rules of the group come first.

These are word patterns. They catch the usual ways to get it wrong, not every one, so the person's own look still counts.

## What runs

| Command (`node scripts/social/groups/cli.mjs ...`) | What it does |
|---|---|
| `plan --days 14 --out plan.md` | A sample plan that goes on from the ledger, if there is one. Writes nothing into it, needs no switch |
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
| More than one card a day in all, or one a week per group. A first post in a group less than three days from our first post in another | `limits.mjs` |
| The same piece twice on a day or within 28 days, the same words ever, or prose close to an earlier post | `limits.mjs`, `text-rules.mjs` |
| The site is named where the group does not allow it, where its rules were read only in part, before three posts there without it, within 28 days of the last time, or in words that are not on our list. "Saturdays only" means 08:00 to 22:00 UTC, when it is Saturday from the US West Coast to Central Europe | `limits.mjs`, `text-rules.mjs` |
| A source story is held, withdrawn, or its body does not say what we quote. A number, name, title or "first/most/only" that is not in the quotes | `facts.mjs` |
| A blocked topic, family, brand talk, bait, an order, a fake question, more or less than one question, a list, a "we", an "I" that is more than a light opinion, a made-up life, or "new here" in any post but the first | `text-rules.mjs`, `../links/topics.mjs` |
| The ledger is missing, empty, cut off or edited | `ledger.mjs` |
| The card, its steps or its messages are not letter by letter what the builder makes now | `recheck.mjs` |

A card without an answer counts as posted. `unused`, when a person says that nothing went out, gives its place back, and so does `unseen`, when its page was never on a screen.

**Posts are text only.** The photos in our archive belong to agencies and photographers, and a credit line is not permission to post them in a group.

**A lost ledger does not reset the limits.** `init` refuses while a ledger, a card or the mark beside the folder is left. `init --again` is the way out: it keeps the old files under another name, carries the saved cards over, holds everything for a week, and holds each group until `record resumed`. One run writes at a time (`lock.mjs`). The checks catch accidents and quick edits. They do not stop someone who rebuilds every file, or who deletes the folder and the mark.

## How the card reaches the person

A hidden Windows task starts `daily.mjs` at 9:00 and at 15:00, or when the PC is on again. It ends without a trace when the switch is off, nothing is due or the card has its answer. Otherwise it opens a page in the default browser: open the group and look, copy, paste and post, tell us. The answers go into the ledger. The shortcut "Long Live group post" on the desktop starts the same script and always shows something, also when nothing is due.

Everything is in `~/.longlive/group-page`:

| Name | What it is |
|---|---|
| `code` | A clone with the tool. It stays at the commit it was installed from and changes only when the installer is run again |
| `data` | A clone with nothing but `supabase/seed`, brought to `origin/main` before each card and each copy of the text. When that fails, a copy younger than two days is used, an older one is not |
| `opened.json` | The address of the page that is open. Only this Windows user may read it |
| `health.json`, `log.txt` | The last good start, trouble that nobody has been told about, and the log |

- **The archive is data, not our code.** Its files are `.mjs` and reach main without a person, so they never run in the tool. `seed-away.mjs` hands them to a second node process that may read their folder and nothing else: no other file, no writing, no program, none of our environment, 60 seconds. In there each file gets an empty world without process, fetch or node's modules (`seed-child.mjs`). JSON comes back, and its shape is checked. One odd file means no card.
- **Node 24 or newer**, which the installer checks: `--permission`, and `.ts` files without a build. Node 24 has no flag against the network. What keeps the files off it is the empty world, which node calls no security boundary by itself.
- **The page** (`page.mjs`, `page-server.mjs`) is on 127.0.0.1 with a free port and a new secret address each time. It checks host and origin, escapes every text and loads nothing from outside.
- **Copying is the check.** The copy button asks everything again and notes `pressing`. A no means no copy. "Not today" after a copy asks once more.
- **No card is lost.** A later start on the same day opens the live page again, or a new one when its process is gone. The page reports `seen` before it shows the text. A card without `seen` becomes `unseen` and is free again. One that was seen and got no answer becomes `unanswered`, counts as posted, and the next page asks.
- **It does not push in.** One card a day. While the screen is locked or an app is full screen it waits, and after 10 pm in New York it makes no card.
- **It ends by itself**, ten minutes after the answer or an hour after midnight in New York. A page without a card ends after half an hour without use.
- **Trouble is told.** A first failure is noted, because the next start may work. A second one, or more than two days without a good start, is shown in plain words, and the next page that works shows it too, until somebody has seen it. A broken sign-in to GitHub reads as that and not as a switch that is off. When a group was due on five days in a row and no text could be made, the page says that too.

**Setting it up, and updating the tool:** `powershell -ExecutionPolicy Bypass -File scripts/social/groups/install-task.ps1`. It can be run again at any time, also after a run that broke off. With `-Remove` it takes away the task, the shortcut and the folder without a word, and keeps `~/.longlive/groups` with the ledger and the list of groups.

After a removal or a warning, a person has to tell Claude when it is sorted out (`record resumed`, `record cleared`): no page opens while everything is stopped.

## Adding to it

- **A group or a rule:** read the group's own page in full, put the rules in our own words into the local `groups.json`, and set `rulesReadOn`. When some rules were only seen in short, `rulesRead` is `part`. Name no admin or member there either.
- **A piece:** the shape and the rules of writing one are at the top of `pieces.mjs`. Quote the body of a story, never its headline or lead. Run `check` afterwards. It reads words, not meaning, and finds names by their capitals, so write those; the post goes out in small letters. Then read it as a suspicious admin would: would a fan type this?
- **The site's permission:** `permission` becomes `asked` with the day, then `granted` or `refused` with the day.

## Not there yet

- **Nothing reaches a phone.** The card is also built as messages for the `tree-facebook` channel (`card.mjs`), but sending needs a bot token that only a workflow has, and a public repo is no place to hand the card over.
- **A task that does not start at all is silent** until the next start or a click on the shortcut. Nothing outside the PC watches it.
- **What we think of a photo** (`../links/photo-looks.json`) is part of the code, so it is as old as the last run of the installer.
- **Other uses of the same Facebook account** are not visible here, so the shared daily cap of the spec is a step, not a check in code.
- **A browser worker cannot press Post.** `steps.mjs` writes the card as steps that it can follow. The press, the last check before it and the look at the mood of the group are marked for a person. A worker needs an approval that code can read, and a decision entry.
- **Pictures and videos.** Only what we make ourselves, without photos of others, could go along. Nothing of that kind exists yet.
