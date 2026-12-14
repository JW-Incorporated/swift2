# The captions of automatic reels and carousels

The planners choose, draw and check by code. The caption is the one thing a model writes. Code: `scripts/social/captions/**`. It runs in the job `words` of `social-format-planner.yml`, after a piece is made and before it becomes a draft. It posts nothing, approves nothing and scores nothing: the judge and the approval stay as they are.

The planners still put a stand-in caption of fixed lines into each piece, so that a piece is whole and its memory works. It can never go out: `place.mjs put` refuses a reel or a carousel without the note `captionBy`, whose hash has to fit the words. A daily story has no caption and passes as it is.

## How a caption is made

1. **What the model gets** (`brief.mjs`): what kind of post it is, the text of the piece's own stories or clue, the words on screen, the last twelve captions, and the voice with good and bad examples (`WRITER_SYSTEM` in `write.mjs`). It has no tools.
2. **What it gives:** three captions of one to three short lines, the best first. For each the story its detail comes from and the words of that story, copied.
3. **The gate** (`gate.mjs`, code) takes the first that passes. Refused are:
   - a quote that is not in its story, or a caption that does not use it;
   - a number, a name, a rank ("first", "biggest") or a "never" about her that no story of the piece says, and a number beside another story's name;
   - quoted words that are in no story, because they could be lyrics;
   - a past, a family or a ticket for the account ("i cried", "my sister");
   - news that is only reported, told without who reports it;
   - stock phrases, the planner's own old lines, and the words, opening or last line of a caption of the last 60 days;
   - the topics we leave alone, and everything `check-drafts.mjs` refuses in a caption. A carousel also meets its own fact check.
4. **Code adds the last line:** that fans made it, and the tags.

When nothing passes, the model is told why and tries again, **three calls at most**. Then the piece **waits**: it gets no draft, the other pieces go on, and the run ends red with the reason in the summary of `words`. A reel is tried again after the next run of the reel planner, for four days, if its time is not over. A carousel is made again by the next run. When the model cannot be reached the same happens.

## What it costs

- The model is Opus 5.5 with the judge's key. In a test over the same eight pieces its captions passed the judge six times, those of Sonnet 5.5 twice. With the final prompt it was 14 of 20 planned pieces, against none with the fixed lines (one local run, without the video frames), so about one piece in three is still refused.
- One call costs about $0.04 at list price. Five pieces a week with one to two calls each are **about $1 to $2 a month**. It is paid out of the Claude subscription, so the real price is room under its limit.
- **Hard cap: 12 calls a day**, all pieces and runs together, 12,000 tokens of input each. At the cap that is about $0.50 a day and $15 a month. Each run leaves the number of its calls in the name of an artifact (`caption-calls.<attempt>.<n>`). If these cannot be read, nobody calls. A run of an earlier day that somebody starts again by hand is not counted.

## What the gate cannot catch

- A sentence that uses the right words in a wrong way ("snuck a cobra into the film" for a film that was shot in secret). The judge has the stories and sees this.
- A claim made without one of the listed words ("nobody noticed").
- A joke that falls flat. The judge and whoever approves decide that.

## Changing it

- **The voice:** the examples in `WRITER_SYSTEM`. Write new ones; do not copy a caption that went out.
- **A phrase that comes back too often:** one more entry in `STOCK` in `gate.mjs`.
- **Off:** set `MAX_CALLS_PER_DAY` to 0. Then reels and carousels wait and stories go on. Back to the fixed lines: revert the change (decision log, 2026-12-14).

Tests: `npx vitest run scripts/social/captions scripts/social/formats`.
