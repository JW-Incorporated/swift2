# The captions of automatic reels and carousels

The planners choose, draw and check by code. The caption is the one thing a model writes. Code: `scripts/social/captions/**`. It runs in the job `words` of `social-format-planner.yml`, after a piece is made and before it becomes a draft. It posts nothing, approves nothing and scores nothing: the judge and the approval stay as they are.

The planners still put a stand-in caption of fixed lines into each piece, so that a piece is whole and its memory works. It can never go out: `place.mjs put` refuses a reel or a carousel without the note `captionBy`, whose hash has to fit the words. A daily story has no caption and passes as it is.

## How a caption is made

1. **What the model gets** (`brief.mjs`): what kind of post it is, the text of the piece's own stories or clue, the words on screen, the last twelve captions, and the voice with good and bad examples (`WRITER_SYSTEM` in `write.mjs`). It has no tools.
2. **What it gives:** three captions of one to three short lines, the best first. Each line names the passage of a story it stands on, copied, or nothing when it is only an opinion.

   **The film as the viewer sees it.** A reel's queue item keeps `film`, its shots in order: from when to when, what is on screen (a photo, the card of a story, the page of a story opening, the page of an era), which story, what the picture shows (its caption on the site) and the words over it (`planner/film-beats.mjs`). The writer gets these shots. For a site cut, the story whose page the film opens comes first and the other stories are marked as support, with less of their text. A piece made before `film` was kept gets the words on screen and the headlines in order instead, and its first story counts as the one it opens. A web of clues has no page or headline of a story on screen (dots, a decoded clue, a trail), so all its sources count as shown and as the ones it opens; held to the shots alone, no caption could pass, and `site-web-clues-1` waited from 12-18 to 12-20 for that reason (2026-12-21). Its sources are what it shows and nothing else: the clues it opens, the dots it taps and the dots of its trail (`webSourceIds` in `lib/clue-source.mjs`). Until 2026-12-21 they were two stories behind the clues, which are never on screen, so the caption was about a chart story and the judge had no source for any fact in the frames (#7975).
3. **The gate** (`gate.mjs`, code) takes the first that passes. Refused are:
   - a line about somebody, or with a number, that names no passage; a passage that is not in a story, or that the line does not use;
   - a place, a time or company ("on a plane", "in her kitchen") in a line about her that no story has;
   - a caption of a site cut that touches neither an era it shows nor a headline on its cards;
   - a caption of a site cut or a carousel whose main detail the viewer never sees. The first line that names a passage has to use a word of what is on screen: the words over the film (not the planner's own frame words, and not the era's name), a headline shown, what a picture shows, or a slide. Its passage has to be in the story the film opens, or be itself on screen. Only site cuts and carousels are held to this: an anniversary, a clue film and a round-up are about one story or clue anyway, and get the shots in the prompt without the check. This came from the first live piece (PR #7785): its caption praised a costume of a story behind one card, and the judge said the caption and the video felt disconnected;
   - more than one opening on "i", or more than one "i'm" or "and i", in any five captions in a row;
   - a number, a name, a rank ("first", "biggest") or a "never" about her that no story of the piece says, and a number beside another story's name;
   - quoted words that are in no story, because they could be lyrics;
   - a past, a family or a ticket for the account ("i cried", "my sister");
   - news that is only reported, told without who reports it;
   - stock phrases, the planner's own old lines, and the words, opening or last line of a caption of the last 60 days;
   - the topics we leave alone, and everything `check-drafts.mjs` refuses in a caption. A carousel also meets its own fact check.
4. **Code adds the end:** the page the piece is about, then that fans made it, and the tags (`signOff` and `pageOf` in `brief.mjs`, 2026-12-18). The page is an era's own page (`/era/<id>`) for a site cut of one era or a carousel whose stories are all of one era, else the `/story/<slug>` page of the story the film opens, else of its first story that has one, else, for a clue film, the era page of its clue; live news alone has none, and then no page is named. One caption goes to every outlet: Facebook makes the page a link, Instagram and TikTok show it as text, as a photo post's link already is; the outlet's utm tag is added when it is sent (`lib/caption-links.mjs`). A carousel's fact check reads the caption without its links. A daily story has no caption, and Instagram takes no link on a story made by the API (`stories.md`).

When nothing passes, the model is told why and tries again, **three calls at most, once a day for each piece**. Then the piece **waits**: it gets no draft, the other pieces go on, and the run ends red with the reason in the summary of `words`. A reel is tried again after the next run of the reel planner, for four days, if its time is not over. A carousel is made again by the next run. When the model cannot be reached the same happens, and that does not count as the piece's tries of the day. Any other error in this step makes the captions wait, with the reason; stories always go on.

## When the judge refuses it

A planner's reel or carousel gets **one** new caption for the same pictures, written with the judge's reasons, two calls at most (`after-judge.mjs`). It gets the same film and the same checks as the first. This is the rewrite step that `social-draft-judge.yml` already has: the same run judges again, its bot commits to the draft branch as before, and no second judge run is needed. The bar does not move. A second refusal ends the draft as it always did. Nothing is written again when the judge refused the pictures, and `captionBy.afterJudge` keeps it to once: the rewrite deletes `critique`, so that note is the only record of the rewrite. A caption somebody edited on the PR (its `captionBy.bodyHash` no longer matches the body) or an item that carries an `approval` is never rewritten; `rewrite-drafts.mjs` then leaves it as it is. The rewrite step has only the Claude token and no `GH_TOKEN`, so it cannot list the open drafts: it avoids the captions of main (posted and queued) but not those of other open drafts. Giving it that would need a new token in that step, which was left out on purpose.

The judge reads a clue film's clue from `supabase/seed/lenses/clue-pairs.mjs` on main (`lib/clue-source.mjs`), confirmed clues only. A dot of the Clue Web (`egg-*`, `supabase/seed/lenses/egg-nodes.mjs`) is read the same way, confirmed dots only; the caption writer reads both through the same function. A clue's text gives the stored day next to the label the site shows (`April 2021; the day: 2021-04-02`), for the clue and for what it turned out to be. A clue film counts the days between the two ("one day later", `planner/formats/clue-file.mjs`, checked in code by `words-gate.mjs`), and with the two labels alone nobody can check that count: on 2026-12-23 the first such film was held on `specific` 1 because "the story only says April 2021 for both" (#8055). Seven of the eleven written clue films count days. The bar did not move; the reader now has the fact the film stands on.

## What it costs

- The model is Opus 5.5 with the judge's key. In a test over the same eight pieces its captions passed the judge six times, those of Sonnet 5.5 twice. With the final prompt it was 14 of 20 planned pieces, against none with the fixed lines (local runs, without the video frames), and 17 of 20 after the one rewrite, so about one piece in seven still ends refused. With the film shot by shot and the check on what is seen (2026-12-16, local, real judge prompt with the frames and slides, one run per caption, with the one rewrite): of ten pieces (the live Speak Now reel, six rendered reels of the next ten days, three carousels) the old writer passed 6 and the new 4. Two of the ten were refused for the film itself (a counter on screen, a "today" judged five days early). The new captions no longer drew the complaint that the caption is about something the video never shows; most of the refusals on both sides were on formula, often for the on-screen words, which no caption changes. One run is about a point of noise, so this does not show the new writer to be better at passing. A second round took the questions out of the planners' own words on screen (fixed lines, written teases, the last carousel slide; `asksOnScreen` in `planner/words-gate.mjs` now refuses one) and the lines about the post itself out of the captions. The same pieces, the films made again, the same judge: 8 of the 10 passed, against the 6 of the first round (and the versus reel, rendered this time, passed too). The two that did not are the live Speak Now reel, whose film still asks its old questions, and the 1989 clue, refused for a counter in its pictures. The anniversary reels were judged on the day before they go out this time, the first round on the day of the run.
- One call costs about $0.05 at list price. Five pieces a week with one to two calls each are **about $1 to $2 a month**. It is paid out of the Claude subscription, so the real price is room under its limit.
- **Hard cap: 12 calls a day**, all pieces and runs together, 12,000 tokens of input each. At the cap that is about $0.60 a day and $18 a month. Each run leaves the number of its calls and the pieces they were for in the name of an artifact (`caption-calls.<attempt>.<n>.<marks>`). If these cannot be read, nobody calls.
- **The true upper bound is 24 a day:** when the first token is at its limit, `callClaude` asks once more with the backup token, and that counts as one call here. At worst that is about $1.20 a day and $36 a month.
- **Not in this count:** the calls after a refusal, two for each draft in its whole life; a run that was cancelled or cut off before it could leave its artifact; and a run of an earlier day that somebody starts again by hand. A cancelled run opens no drafts either: the next run makes or finds the pieces again.

## What the gate cannot catch

Left to the judge, who has the stories, and to whoever approves:

- A sentence that uses the right words in a wrong way ("snuck a cobra into the film" for a film that was shot in secret), or a wrong verb on a right passage ("she hated writing it").
- A claim hidden in an opinion, or made without one of the listed words ("nobody noticed").
- A lyric, or a twist on one, without quotation marks. No lyric is kept in this repo, so code has nothing to compare with; it only stops the ones that sound like a memory or a fact without a passage.
- A joke that falls flat.

## Changing it

- **The voice:** the examples in `WRITER_SYSTEM`. Write new ones; do not copy a caption that went out.
- **A phrase that comes back too often:** one more entry in `STOCK` in `gate.mjs`.
- **Off:** set `MAX_CALLS_PER_DAY` to 0. Then reels and carousels wait and stories go on. Back to the fixed lines: revert the change (decision log, 2026-12-14).

Tests: `npx vitest run scripts/social/captions scripts/social/formats`.
