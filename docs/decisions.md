# Decision Log

Every decision that would be expensive to reverse gets an entry here BEFORE
implementation. Newest first.

Format: date, decision, why, alternatives considered, who approved.

---

## 2026-12-24 — Song pages: `/song/<slug>` for every song in the track guide, and `/songs`

**Decision (made by the build agent under the owner's instruction of 2026-12-24; a new set of public addresses, so recorded before the code; reversible, see below).** The site gains one server-rendered page for each of the 244 songs the track guide holds (`/song/all-too-well`) and a list of all of them by album (`/songs`). Spec: `docs/specs/2026-12-24-growth.md`.

**Why.** The vault's largest body of researched writing is the track guide: 244 songs, a median of about 330 words each, 197 with a sourced dossier. All of it sits inside the reader, whose every address has `/` as its canonical, so no search engine can show it, and a fan cannot share one song as a page. A song is the thing fans look up most. This puts the writing we already have at an address of its own, and every song page links on to the era, the date page of its release and the stories that name it.

- **URL shape is permanent once indexed:** `/song/<slug>`, the track's own slug from the seed. The 244 names live at launch are frozen in `apps/web/lib/longlive/song-names.json`; a test fails when one of them stops answering, so a renamed or removed song is caught before it becomes a dead link. A song added later is not in that list.
- **Nothing new is written or sourced.** Every sentence is the track guide's own, with its sources listed. The tiers stay apart as the reader keeps them: confirmed, supported, and fan theory (labelled unconfirmed).
- **No lines, in two layers.** Code cannot tell a lyric from a quoted remark, so a paragraph that quotes three words or more is left off the page unless the quotation is the name of a song or an album (the Sky's rule, `sky-words.ts`). The page says how many paragraphs it left out and links the song in the reader, where the vault already prints them. About a fifth of the paragraphs go this way. That filter catches quoted lines only. Lyric wording written without quotation marks is not something code can see: it is covered by the track seed's rule that prose describes a lyric and never reproduces it (`supabase/seed/tracks/_example.mjs`), and by a hand audit of every note and printed paragraph on 2026-12-24, which rewrote 181 places in the seed (so the reader's track guide changed with them). The wordings the audit took out are pinned in a test against the rendered pages. A quotation of one or two words passes the filter, as it does on the Sky.
- **Indexing floor, and a staged rollout:** a song page may be indexed when it has a source and at least 120 words of the track guide's writing left on it after that rule. At launch only pages with 300 words or more are in the sitemap; every other page renders `noindex, follow`. Widening is one constant (`MIN_INDEXABLE_WORDS`), and the pages it would add are listed in `apps/web/lib/longlive/song-held-for-later.json`.
- **Additive, no per-visitor work.** The reader is not changed. The ways in are links: each song in an era page's track guide, the home footer, the sitemap. Baked data only: no database, network or model call, and no client script of its own.

**Alternatives considered:** thread pages (thirteen pages against 244, and each needs its own content review); pages that answer "how old was she when" (search engines answer that themselves, on the results page); printing the quoted paragraphs with the quotation cut out (reads as a page with holes); one long page per album (the era page already is that, and a search for one song wants one song).

**Reversing it:** delete `apps/web/app/song`, `apps/web/app/songs`, `apps/web/components/findable/Song*.tsx` and `apps/web/lib/longlive/song*.ts(x)`, and take out the links (era page track guide, home footer) and the `findableEntries()` lines. Nothing else reads them and no data is written. Indexed song URLs would then 404, so a removal after indexing should redirect them to their era page. The pages read the Sky's quotation rule (`sky-words.ts`, `knownTitles()` in `sky.ts`): removing the Sky means keeping those two.

---

## 2026-12-23 — A daily game at /daily: Long Story Short

**Decision (made by the build agent under the owner's instruction of 2026-12-23, "use more fable tokens please. allow fable to be creative. do cool stuff"; a product addition, so recorded before the code; reversible, see below).** The website gets a daily game at `/daily`. Five moments from the vault are shown out of order; the player puts them in order, earliest first, in four tries, and can share a grid of squares that gives nothing away. Spec: `docs/specs/2026-12-23-daily-game.md`.

**Why.** The site gives a fan a reason to visit when there is news and no reason to come back tomorrow. A daily puzzle with a streak is that reason, and a square grid ending in a link is the share format people already know. It reuses the vault as it stands (658 stories qualify today), so it needs no new content, and every finished game ends on five links into story pages.

- **No lyric mode, and no quoted lines.** A headline is a card only if everything it quotes is a song or album title from the track guide; code cannot tell a quoted remark from a quoted line, so anything else is left out. A headline's unquoted words are the vault's own, written under the site's no-lyrics rule, and are not checked again.
- **The answer is not in the page (added after review round 1, which found it there).** The page is sent sealed days, only the ones that are "today" somewhere on Earth at that moment (two, or three between 10:00 and 12:00 UTC), never a day that has not begun anywhere and never one before the launch. The browser holds the five headlines shuffled, one hash per card to mark a try with, and the dates and links sealed with the true order as the key. Nothing readable in the page source, the network tab or localStorage gives the order. It is not a secret from someone who runs the code against all 120 orders; only a server call on every try would be, and the brief rules that out (offline after load, no new backend).
- **A story joins the pool a week after its publish day, and needs one.** A story with no `publishedOn` counts only if it was in the vault at the launch (a frozen list of name hashes, `daily-game-baseline.ts`). The list is never added to.
- **Confirmed only.** A card is a story with a page, a source, no "unconfirmed" label and a date the vault states. The game states nothing the vault does not.
- **No server state, no model.** A day's puzzle is a pure function of the day and the baked vault, the same for everyone. The record lives in one localStorage key on the device and is disclosed in the privacy policy. The cost-discipline rule (no per-user LLM call in a request path) is untouched.
- **The day is the player's own calendar day.** The server sends the puzzles for the four UTC days around now and the browser picks. A new puzzle at local midnight is what a streak needs; the price is that two fans in different timezones are on different puzzle numbers for a few hours. A board on screen is never swapped at midnight: a notice offers the new one. Days only go forward on a device, so crossing the date line westward cannot replay a day.
- **The streak counts days finished, not days won.** One hard Sunday must not end a habit.
- **Named after a song title** (evermore, track 12), as Blank Spaces is. One constant, `DAILY_GAME_NAME`.
- **Website only for now, and outside the shared reader.** Nothing in `packages/ui` changed but the privacy copy, so the parity gate has nothing new to compare.

**Alternatives considered:** guess the era from three clues (twelve answers: too few to stay fresh, and the clues would have to be written); "which came first" pairs (a coin toss teaches less than an ordering, and has no grid to share); a clue-pair decoder (the clue pairs are few, and many lean on lyrics); placing one card at a time on a timeline (no multi-row grid, so a weaker share). Picking the day's five by shuffling the pool with a seeded generator was rejected for a ranking by hash: a shuffle redraws every future puzzle each time a story is added.

**Reversing it:** delete `app/daily`, `components/daily`, the `lib/longlive/daily-game*` files, `e2e/daily-game.spec.ts`, the four invite lines and the `/daily` entry in `findableEntries()`, and take the localStorage line back out of the privacy copy. Nothing else reads them. A player's key is left on their device, unread.

## 2026-12-23 — The Sky: a new page, `/sky`, that draws the whole vault as one galaxy

**Decision (made by the build agent under the owner's instruction of 2026-12-23, "use more fable tokens please. allow fable to be creative. do cool stuff"; a new product page, so recorded before the code; reversible, see below).** The site gains one page, `/sky`, where every story with a page is a star on one spiral arm (2006 at the centre, today at the edge), each era is a stretch of the arm in its own colour, and the vault's own links are drawn over it: related stories as strings, a thread's stories as a constellation, each clue and its payoff as an arc (The Decode), the Clue Web's links between eggs, and "your day" (every story dated on a chosen month and day, in any year). Every star's card links to that story's page. Spec: `docs/specs/2026-12-23-the-sky.md`.

**Why.** The vault holds more than 800 sourced stories and the only ways to see them are a scroll and a search box. Nothing shows the size and shape of the whole career at once, and nothing on the site is a picture a fan would make their own and post. This is both, and every tap on it ends on a story page, which is the page search engines and shares land on.

- **Additive.** The reader is not changed. The ways in are links: one line in the website-only home footer, one on each era page, one on each story page, one on `/blank-spaces`, and the sitemap.
- **Nothing new is sourced or said.** Every star, line and label is data the vault already holds. The page prints no lyric, and to be sure of that it prints no quotation of three words or more at all unless it is the name of an album or of a song the site already lists: a clue's quoted line, what the vault says happened at a clue's end, an egg's detail and a story's summary are never sent to it, and a headline is sent with its quotations taken out (the full headline is on the story page). It shows no photograph. It says fan-made on the page, in the saved picture and on the link preview. A sub-confirmed story wears its qualifier wherever its headline prints; an unconfirmed clue or egg says "Fan theory".
- **No per-visitor work and no new cost.** The model is built from baked data; `/sky/data` is a static JSON response; the link preview is a static image. No database, network or model call. No new dependency: the galaxy is one 2D canvas, in a chunk the page loads only when the stage is near the viewport, and the page stays inside the 150 KB budget.
- **It is a findable page**, so it follows those rules (`docs/longlive-experience.md` §7b): its own canonical and `og:url`, `prefetch={false}`, and a server-rendered list of every story by era for a visitor without scripts, a screen reader and a crawler.

**Alternatives considered:** a force-directed "Mastermind map" of every connection (needs a layout library or a slow simulation on a phone, and with 600 links it reads as a hairball: the spiral gives every star a meaning for where it sits, its date); a zoomable river of eras (a timeline again, which the reader already is); a new mode inside the reader (it would add to the 4 MB reader bundle and rearrange the reader, which this work was told not to do); SVG with one element per star (about 850 nodes plus 600 lines is slow to pan on a phone; one canvas is not).

**Reversing it:** delete `apps/web/app/sky/`, `apps/web/components/sky/` and `apps/web/lib/longlive/sky*.ts(x)`, and take out the five links and the `findableEntries()` line. Nothing else reads them, no data is written and no address that existed before changes.

## 2026-12-23 — A held post is mended and judged again the same day (amends 2026-12-02, 2026-12-16 and the 2026-12-22 addendum)

**Decision (the owner, in chat, 2026-12-23: "If a post is ever held/rejected by the reviewer, we should have a method to improve it and get it out that same day."; reversible, see the end).** A hold by the judge or the peer review is no longer the end of a draft. The pipeline mends it by itself, judges the mended draft again at the same bar, and a draft that then passes goes the normal way: `social-tree-approve.yml`, the signed `peer-review` stamp, the heads-up with its veto, the poster. No owner action.

**What does not move.** Every threshold of 2026-12-17 and 2026-12-21 (the four scores at 4, engaging and voice at 4, never speaking as Taylor, not a duplicate, and for a claim or a hand-made piece every fact supported and `specific` 5). Nothing posts without a passing peer review inside a signed judge record and the signed stamp on top of it. Words that were held are **never judged a second time unchanged**: a second opinion on the same words would be a lower bar by another name. Only changed words get a new verdict. No agent edits a draft PR by hand, merges one or writes an `approval` key; the workflows do the mending.

**One mechanism, the one that exists.** The rewrite step and the `rescue` job of `social-draft-judge.yml` (`rewrite-drafts.mjs`, `captions/after-judge.mjs`, `rescue-refused-draft.mjs`) are extended; no second path is built. What a hold gets is decided by its reason, in code (`scripts/social/lib/rescue-plan.mjs`):

| Why it was held | Remedy |
|---|---|
| The words: a score under 4 (`onVoice`, `specific`, `formula`, `notEmbarrassed`), the peer review's `engaging` or `voice`, or at the strict bar `specific` under 5 with every fact supported | A new caption, written with the judge's and the reviewer's own reasons, for the same pictures or film |
| A fact the judge could not find in the sources (strict bar) | A new caption that may use **only** what the source stories, the film's words or the slides state, told which statement to drop. The same strict judge checks every fact again. If the statement is one the film shows and the caption does not say, no caption mends it: that is the pictures row |
| A duplicate or a repeat | Another piece: the draft is closed and its maker is started once more, so it takes the next story of the same plan (Tree's daily draft, the reel planner). New words do not make a repeat another post |
| The pictures: frames that cannot be read, words in the film that are not the given ones, an error page, a story whose words are drawn on it | Another piece where a planner can make one by code (a planner's reel). A film or slide made by hand, a carousel and a daily story have no such path: a loud hold |
| Still held after the two tries at a rewrite, or no rewrite could be made in the run that picked the held draft up again | Another piece where the lane has one (as above), else a loud hold |

- **Two tries at a rewrite for each draft; each one whose words are kept is judged again** (`MAX_REWRITES`; it was one). Why two: in the measured runs of `docs/social/captions.md` 14 of 20 pieces passed at once and 17 of 20 after the one rewrite, so one rewrite mends about half of what is held; a second at that rate leaves about one piece in thirteen, and a third would mend less than one in twenty for the same price. Every further try is also one more draw of the judge's own noise, which is how a bar is lowered by asking again, so the count stays small and is written into the draft (`critique.rewrite.round`, `captionBy.afterJudge.round`). **A try that code threw away counts like one that was kept** (the model answered, and its words failed the code checks twice, or its answer was read and held no caption): the draft keeps its caption and its judge record, gets the count, and the count is committed with the judge records. Without that a draft whose rewrite never passes the checks could be tried again on every new commit and was never handed on to its maker. Not counted: a try the model never answered (it was down, the daily cap was reached, the call itself was refused for bad arguments, or what came back could not be read as an answer at all) or that could not start because the piece's sources could not be read. A planner's reel whose rewrite cannot even be tried does not wait either: it is replaced ("A planner's reel never waits held until its deadline", below).
- **Every kind of post.** Photo and news pairs (as before, now twice). A planner's reel or carousel (as before, now twice). **New: a reel made by hand, the Blank Spaces series included**: until now "a reel is not rewritten here", which left TikTok's first post (#8010, held on `engaging` 3 and `specific` 4) with no way out. Its film is never changed; only the part of the caption before its fixed ending (the page, the fan-made label, the tags) is written again, and the ending is put back by code. This amends 2026-12-16 ("their captions are approved"): the approved caption is still what a series reel opens with, and it is rewritten only when the reviewer holds it. A reel goes to every outlet it names with one caption, so its TikTok and YouTube legs are mended with it.
- **What code refuses in a hand-made reel's rewrite, before the judge sees it** (`captions/by-hand-rules.mjs`; the first review of this decision got "the song about travis", "harry and taylor" and a quoted lyric past a guard that knew ten full names and five phrases, so the first rule now lists what may be written, not what may not). A rewrite is thrown away unless all of this holds:
  - **Words.** Every word is one the piece already has (its old caption before the ending, or its on-screen text), her own name, an everyday word, or a word of one of her song or album titles that the rewrite writes whole and that the sources or the piece state. An everyday word is one the site's own archive writes in small letters somewhere (about 8,700 words on 2026-12-23), or one of a fixed list of about 750 chat words the archive lacks (`captions/everyday-words.mjs`; a word missing there costs one retry, never a post). A name is none of these: the archive writes "Travis", "Selena" and "Nashville" with a capital and never small, so a lower-case caption cannot bring in a person, a place or a brand the piece did not name, by first name or by surname. A person comes from the old caption or the screen only, never from the sources. An award show or a venue that the site's entity list knows may come from the sources, where the rewrite writes it whole and the sources state it ("at the 2007 acms"). On top of that a first name or surname of anyone on the timeline is refused even where it is an everyday word or sits in a title ("styles", "dear john"), and so is a full name the site's entity list knows ("faith hill"). A word on the everyday list is never read as a name, even where the archive has it only in a title ("forgotten"); that list holds no name (a test checks the timeline's names against it).
  - **Capitals.** A word with a capital letter is already in the piece. "I" is fine, and so is a word written all in capitals ("a TEN minute song"): it is checked like the small word, so "TRAVIS" is still a name.
  - **Numbers and dates.** Every number, in digits or spelled out, and every month or weekday is in the piece's sources or on its screen. A one-word count needs the word itself there or the number it stands for ("twice", "couple" and "double" a 2, "thrice" and "triple" a 3, "decade" a 10, "century" a 100); "half", "quarter", "dozen" and "fortnight" need the word. One number may be worked out: the count of a range of places the sources state ("the Nos. 2 through 107 albums" are 106 albums). A range of years gives no count ("2016 to 2023" does not make "seven years"). The old caption does not count as a source.
  - **Quotes.** Nothing of three words or more is in quotation marks, or set off with `*`, `_` or a backtick, unless the piece already has it: its old caption or its on-screen text. The sources do not open this. Stored stories and their summaries quote lyric lines as well as what people said, and code cannot tell the two apart, so a quoted run is never allowed because the sources hold it (a rule that did allow it was taken out again the same day). Code knows no lyric, so it refuses the form a lyric takes; a song's title is written without quotes.
  - **"about".** Only as "roughly" ("about six years", "about a year", "about how long") or before `it`, `time`, `to`, and `this`/`that`/`the` followed by nothing or by one of the site's own things (timeline, site, series, page, songs, years and the like). One more use: straight after think, talk, know, forget, care and the like ("i think about ...", "i will never be normal about ..."), where what follows is the piece's own work: a title of hers or an award show that the sources state ("i think about mean winning two grammys"), or this/that/the with number, song, album, night, week, stretch and the like ("i think about that number all the time"). Every other "about" is refused: "about him", "about travis", "about the guy", "about how they met", "i think about joe alwyn", "i think it's about that night".
  - **Her private life.** None of a fixed list of words and phrases (`PRIVATE`), read with every kind of dash as "-" and invisible characters dropped ("break‑up" with a non-breaking hyphen is "break-up"): a break-up in any of its words (broke up, split, parted ways, called it off, fell apart, dumped, cheated, affair, divorce, drama, messy, toxic, got away, relationship ended, better off, did her wrong, worth it, went back, back together), blame (fault, blame, guilty, because of him), feelings (in love, out of love, love of her life, soulmate, meant to be, happiest with, lonely, heartbreak, broke her heart, hurt, devastated, regret, bitter, jealous, revenge), an ex, a rumour (rumour, alleged, reportedly, supposedly, secretly, gossip, pregnant, hooked up, fling, slept), and whom a song is about or for (inspired, muse, dedicated, diss, shade, a love letter or love song to somebody, "wrote ... for" a person (him, them, her, her boyfriend, a name of the timeline; "wrote it alone for her ninth-grade talent show" is fine), "wrote ... about", "song ... about").
  - **The series' name.** "blank space" is never singular unless the piece already writes the song's title; "blank spaces" never comes after a/this/that/her/his/each/every/another, a count or the like, and is never followed by are/were/between/after/before/lasted/of and the like, or by "in her", "during her" and the like. In front of timeline, page, series, map, chart, reel, site, bar, video or post it is the name of the thing and always right ("our blank spaces timeline", "taylor's blank spaces page"). It is the name of the whole timeline, never a stretch of her life. And "gap" or "gaps" is refused unless the piece already says it: the series is never about the gaps.
  - **The rest, as before.** The same links and the same tags as the old lead, no prompt tag, not the old words again, and every rule the draft check has for a reel.

  **What code cannot refuse, and the judge must** (every hand-made reel is judged at the strict bar, where each fact has to be in the sources): a name that is also an everyday word and that none of the site's lists knows ("will came next"); somebody pointed at without a name ("the tight end"); a one-word title of hers that the sources state and that is also a first name ("betty"); a lyric written without quotation marks; a statement about her private life in words that are not on the list. The two lists are lists, and the accepted risk stays the one named below.

  **Measured on 2026-12-23** (the second review found the guard refused six of the eleven approved series captions as new words, and four even against themselves, which would have spent a good reel's two tries): all eleven are a fixture now (`captions/approved-series-captions.fixture.json`, `by-hand-rules.test.ts`). Against themselves, which is how a real rewrite meets the guard, 11 of 11 pass. As new words, with nothing of the old caption to lean on, 10 of 11 pass: the one that does not quotes what she said to Tim McGraw, a line that is in its sources and not on its screen, and that refusal is wanted (the quote rule above) and pinned in the test. The reviewer's four lists of bad rewrites: 37 of 37, 24 of 24, 20 of 24 and 13 of 19 refused; every one of the ten that pass is of the kinds named above (somebody pointed at without a name, private life in words not listed).
- **A draft that is already held is picked up too.** The judge sweep (every 14 minutes) starts the judge workflow for an open draft that holds a held verdict and has a try left; that run reads the judge's reasons back from its own comment on the PR, rewrites first, and judges only what it changed. So the drafts that were dead on 2026-12-23 are tried, and a run that died between its verdict and its rewrite costs nothing. Still at most two runs for each head commit. Three things keep that run from building on something that is not the judge's: (1) its first pass keeps a record from the branch only when the record is signed, and judges anything else like a new draft (`--signed-only`); (2) the sign step, the one place with the key, proves the signature of every kept record that is still in its file before it signs anything, and one that is not this workflow's fails the run, so nothing is pushed, sent to approval or handed to the rescue job; in such a run a missing key fails the step too, it does not warn (`--verify-kept --rescue`; a kept record that a rewrite replaced in the meantime is gone, and what stands in its place was written by this run's own judge); (3) the reasons are read only from a comment whose last run line names a run GitHub confirms as a run of `social-draft-judge.yml` that was on when the comment was written (`rescue-state.mjs judgeOwn`; the workflow ends its comment with that line since this change). A judge comment without a run line, as the workflow wrote them before, counts on author and heading only where it is older than the first comment on that PR that carries a run line, or where the PR has none: from its first run line on the workflow writes one every time, so a later comment without it is not the workflow's. No date is written into the code, so this holds whenever the change lands. It leaves one thing as it was: a draft the new workflow has never commented on is read by author and heading. A comment that cannot be tied to a run costs the reasons, never the rewrite. What is read back is still a model's words: the rewriter gets it as data.
- **A planner's reel never waits held until its deadline.** When its two tries are spent it is replaced (the table above). When the run that picked it up again could make no rewrite at all and pushed nothing (the model did not answer), no other run comes for that commit, so the rescue job replaces it then (`--last`). A hand-made reel in the same place has no maker: it stays held, and the channel line says that no rewrite could be made.
- **The slot.** A rewrite lands minutes after the hold and hours before the slot, so `scheduledAt` is not moved: the piece keeps its own slot, or, when that has passed, goes out with the poster's next run after the 60-minute veto, the same UTC day when the hold came before about 21:00 UTC. A replacement piece gets its slot from its maker, for the same day. The caps do not move (one planned and at most one news post for each platform a day, one reel a day): when the day's place is taken, the piece waits for the next day inside its own window (48 hours for a photo or news, the reel's own deadline) and the poster's stale alarm says so when that runs out. Nothing is posted late to make up for a hold.
- **Loud when it fails.** A draft that is still held after its tries at a rewrite, or that has no remedy, is named in the approval channel with the check and the reason (`withheld-notice.mjs --held`, as before), in the PR comment with every pass, and counted by the judge pass-rate alarm. The line in the channel ends with what happens next (new words and another verdict, or that the tries are spent, or that no rewrite could be made, or that nothing rewrites this kind of post), the last judge pass hands its reasons to that line like the two before it, a photo post that only the scores refused gets the line too, and the rescue job's own output says why it closed a draft or left it.
- **What it costs.** Counted for one queue file (a pair has two; the first review of this decision counted about 30 calls for a pair, because a try that code threw away cost nothing and could be repeated on every new commit). One judging is 2 calls on the judge's model (the judge, the peer review). One try at a rewrite is at most 2 writer calls: on the judge's model for a photo post and a hand-made reel, on the caption writer's model for a planner's piece. A draft is judged once, tried at most twice in its life, and judged again only after a try whose words were kept. That is **at most 3 judgings and 2 tries: 10 calls for a file, 20 for a pair**, where it was 6 and 12 (2 judgings, 1 try). The count of tries is in the committed file, so no later run can spend a third. Only a failed run repeats work: the sweep starts at most one more run for a commit whose run failed, and that run does again what the failed one had not committed, never more than the 10. At about $0.05 to $0.10 a call that is about $1 for a held file at the very most, out of the Claude subscription like the judge. A replacement costs what the piece cost the first time, and is bounded at one for each lane each UTC day, never after 21:00 UTC, never under `SOCIAL_FREEZE`. The reel planner makes a second piece in a day only when the same-day rescue closed the first one's draft, and never a third (`MADE_A_DAY`). `SOCIAL_RESCUE_ENABLED=false` switches the replacement and the sweep's pick-up off; the two tries inside a judge run stay.

**Order of building.** First the rewrites (a hand-made reel, two rounds, an unsupported fact, the pick-up of held drafts), because reels, and with them TikTok and YouTube, wait on exactly that. Then the replacement for a planner's reel and for a duplicate, and the last line of a failed rescue.

**Alternatives considered:** judge the same words again and take a pass (rejected: that lowers the bar); let a held piece through after N tries or on a lower score (rejected: the owner wants holds mended, not waved through); a second rescue workflow beside the judge's (rejected: two paths that can both push to a draft branch); moving `scheduledAt` of a mended draft into a computed free slot (rejected: the poster already holds the caps and the windows, and a second place that computes slots would drift from it); more than two rewrites (see above).

**Risk, accepted with the owner's call.** A model now writes the caption of a hand-made reel about her relationships with no person reading it first. The guards are the series' rules in the prompt, the code checks above, the strict facts check by a judge that did not write it, and the veto on the heads-up.

**To undo:** set `MAX_REWRITES` in `scripts/social/lib/rescue-plan.mjs` to 1 and `SOCIAL_RESCUE_ENABLED` to `false`; a hand-made reel is then left as it is again by taking `rewriteByHand` out of `rewrite-drafts.mjs`.

---

## 2026-12-23 — On This Day: a page for every date of the year, and a birthday that stays in the browser

**Decision (made by the build agent under the owner's instruction of 2026-12-23, "allow fable to be creative. do cool stuff"; a new set of public addresses, so recorded before the code; reversible, see below).** The site gains `/on-this-day` and `/on-this-day/<month>-<day>` for all 366 dates (`/on-this-day/december-13`). A date page lists every vault moment, tour night and release that fell on that date in any year. A fan can save a birthday and get two personal facts on their date page: the era they were born in, and the era Taylor was in at their age. Spec: `docs/specs/2026-12-23-on-this-day.md`.

**Why.** The recorded numbers say social cannot seed anything yet (Instagram 4 followers, X 1, Facebook 11, flat twelve weeks) and that search is the one channel that grew (25 to 99 weekly visitors, five of the top ten pages are story pages, 1,820 search impressions but 3 clicks). Date pages are new addresses for a query typed every day of the year, they give the site a reason to look different tomorrow, and each one links to the story pages that rank but are not clicked.

- **URL shape is permanent once indexed:** lower-case month name, a dash, the day with no leading zero. `february-29` exists. Anything else under `/on-this-day/` is a 404.
- **Indexing floor:** a date page is in the sitemap when it has at least two vault stories; tour nights and releases do not count. Thinner pages render `noindex, follow`. (Raised in review the same day from "three entries and at least one moment".)
- **A date is only printed when it is checked.** A release is printed only when `supabase/seed/releases/_day-check.mjs` records its day against a source that is not Wikipedia, and it is cited to that source; one with no check, or marked unconfirmed there, is kept off the date pages, and the build stops when a check and the seed disagree. The build stops when the ledger and a vault story date one event two ways (`scripts/lib/on-this-day-guard.mjs`; spec §11). Review found the seed dating Midnights (3am Edition) a day late; that is corrected in the release and track seeds.
- **The birthday is never sent to us.** It is kept in `localStorage` (`longlive.birthday`) and the personal facts are worked out in the browser. A shared link carries the month and day only.
- **Facts only.** A moment known only to the month is never placed on a date. The personal facts use her birth date and the era windows, both already in the vault. No quiz, no invented mapping.
- **New build-time artifact:** `apps/web/lib/longlive/on-this-day-ledger.generated.ts` (tour nights and releases by date), written by `scripts/sync-longlive-on-this-day.mjs` in `prebuild` and `sync:content`. Until now tours and releases reached only the database.

**Alternatives considered:** 2026 Wrapped cards (one page, ten days of relevance, needs an audience to share to); a "which era are you" quiz (the mapping would be invented; quiz-first was deferred on 2026-07-15); an embeddable widget (needs adopters we cannot reach and a looser frame-ancestors header); a "today" card inside the reader (the reader is pixel-compared with the app, so a new card there is a redesign).

**Reversing it:** delete the two routes and their components, the sitemap lines and the three links. Nothing else reads them. Indexed date URLs would then 404, so a removal after indexing should redirect them to `/`.

---

## 2026-12-23 — Day Math: a second kind of carousel, counted from stored dates, behind its own switch

**Decision (made by the build agent under the owner's instruction of 2026-12-23, "use more fable tokens please. allow fable to be creative. do cool stuff"; reversible, see below; spec: `docs/specs/2026-12-23-day-math.md`).** A new automatic post format, Day Math, counts days from the dates the archive holds: "7,000 days ago today" for one story, "1,774 days apart" for two stories the archive links. It is off until the repo variable `SOCIAL_DAY_MATH_ENABLED` is exactly `true`; the orchestrator turns it on after review. Three calls in it are worth writing down:

- **It is a carousel, not a new media kind.** The queue item is `mediaKind: "carousel"` with one new slide kind, `count`, that stands once, right before the end. So the draft gate, the judge, the peer review, the stamp, the poster, the withdrawn-post watcher and the planner's memory take it as they are; no second sending path and no change to the judge, rewrite or rescue code. The price: it shares the carousel's lane switch and its weekly number.
- **A carousel with a count may have four slides** (cover, story, count, end); every other carousel still needs five. Instagram and Facebook take two or more.
- **The count is the first thing on a post that no story says.** Until now every number on a carousel had to stand in one of its stories. The count is computed by code from two stored dates (`countOf` in `scripts/social/lib/day-math.mjs`) and computed again at the build, in the draft gate and right before sending; a piece whose number, dates or words differ is refused, and a "today" piece cannot outlive its day. The post says only the count and, when it is so, that thirteen divides it. It never says a count was planned or means anything.

**Why.** The owner asked for something new that fans would share, save or argue about. Counting days is what fans do anyway, the archive has 593 exact days to count from, and a number that code proves is safer than a sentence a model writes.

**The weekly number is not changed here.** `carousels.maxPerPlatformPerWeek` stays 1, which the themed carousel uses, so with the switch on Day Math only takes a place the themed carousel left empty (a weekend of a week without one, or a day after the week's carousel was refused). One a week needs that number at 2 (the poster's own ceiling). That is the owner's call.

**Alternatives considered:** era against era as a stat card (the versus reel and the "This or that" story already do it); "this day N years ago" (the daily story and the on-this-day reel already do it); a two-slide easter-egg reveal (the clue film already does it); pairs of any two stories that happen to be 1,989 or 1,313 days apart (the archive has none worth telling, and a pair the archive does not link reads as a claim that the two belong together); a media kind of its own (a second lane, a second switch in the poster and a second set of gates for the same five pictures).

**Reversing it:** set the switch to `false`, or revert the change. A queue item with a `count` slide that is still waiting would then fail the shape check and be given up with an alert; take it out of the queue with a PR first.

---

## 2026-12-21 — A new story is a new seed file; the era file takes no new rows

**Decision (made by the build agent under the owner's instruction of 2026-12-21, "for all errors ensure they cannot ever recur"; a data layout, so recorded before the code; reversible, see below).** `supabase/seed/content/` keeps one era file per era (`<era>.mjs`) and gains story files beside it: `<era>.<YYYY-MM-DD>-<name>.mjs`, same shape (`{ eraSlug, items: [ … ] }`). Whoever adds a story writes a new story file. An era file may have its rows changed or removed, never added to. The same goes for the Vault Run's list of live items it has dealt with: each new line is its own file, `supabase/seed/live-items-reviewed/<YYYY-MM-DD>-<first 8 characters of the item id>.txt`, and `live-items-reviewed.txt` stays as the record up to today. (One file per day was the first draft; review found that two PRs opened on the same day would both create it, which git cannot merge.)

**Why.** Every daily content PR appended its stories at the same last line of the same 20,000-line era file, so any two open content PRs conflicted, always. From 2026-12-15 to 12-20 a broken test (#7821) held the daily PRs open together; when it was fixed, #7806 and #7822 landed and #7857 and #7886 could not, and a week of stories (the Oscar shortlist, the birthday dinner) stayed off the site until the conflicts were resolved by hand on 12-21. Two files that do not exist yet cannot conflict.

- **Enforced, not asked.** `check:story-urls` (it already loads the base and the head seed in CI) fails a PR whose era file has more rows than the base and says where the story goes instead (`eraFileGrowth`). `validate:content` checks a story file's name, that it says the era its name says, and that no story gets an id another file of the era already has (`storyFileErrors`, both in `scripts/lib/story-files.mjs`).
- **What reads the files.** Every loader that lists the folder takes each `.mjs` in it and reads `eraSlug` from the file, so story files need nothing from them. The ones that went by file name were changed in the same PR: `scripts/seed-content.mjs` (it emptied an era once per file), `apps/worker/src/extract/context-loader.ts`, `scripts/ops/pipeline-health/collect.mjs`, `scripts/marjorie/content-shipped.mjs`, and the era label in `scripts/lib/link-targets.mjs` and `scripts/content-engine/product-liveness.mjs`.
- **Unchanged:** a story's id and slug come from its title and `slug`, never from the file it is in. Existing rows stay where they are; nothing is moved.

**Alternatives considered:** a bot that rebases a conflicting content PR (it can only merge text, and text merges of this file go wrong silently: on 12-21 git joined two `relatedIds` lines into a duplicate key and dropped a link; and two appended blocks need a hand-written separator between them); `merge=union` in `.gitattributes` (GitHub does not apply it to pull requests, and it would produce the same broken joins); one file per day instead of per story (two lanes writing on the same day would both create it); a sub-folder per era (about twenty loaders list the folder flat).

**Not solved by this, on purpose:** two PRs that change the same existing row, or the Clownbot lore file where every sweep bumps the same `updatedOn` line. Those are real conflicts that need a reader. The watchdog now reports any content PR that is still open after 12 hours with a conflict, a red build, as a draft, parked, or with auto-merge off (`scripts/watchdog/check-content-prs.mjs`), and `docs/agents/content-stuck-prs.md` says how to repair each.

**Decided with it: the corpus tests block a content PR only for what its content breaks (this relaxes the #6865 gate).** Since #6865 (merged 2026-11-18) a content-only PR must pass every test that reads the real corpus (`npm run test:corpus`, 562 files), and any red among them blocked it. That gate is what held every daily PR from 12-15 to 12-20 for a test no content could have broken (#7821). From now on, for every content-only PR, a failed corpus run is judged test by test (`scripts/test-corpus.mjs`): a failed test that passes when run on its own does not block, and neither does one that the base commit's files fail as well; both are printed as warnings in the job. A test blocks when it fails here and not on the base, and whenever the runner cannot tell (no report, a base run that crashed or was killed, a test file the base does not have). What is given up: a content PR can now merge while `main` is red on a corpus test, and a real failure that only shows beside other tests is a warning, not a stop. `main`'s own `build-full` still runs every test and stays red until fixed. Reversing it: drop `--base` in `ci.yml` and return the status of the first run.

**Reversing it:** fold the story files back into the era files with a script. Ids and slugs do not move. `scripts/social/new-on-site.mjs` compares per file, so a fold has to carry its baseline along or the folded stories are announced again.

---

## 2026-12-21 — A story needs three hours after the judge, not a day for the owner's tick

**Decision (Claude, reversible; follows the owner's call of 2026-12-21 that no piece waits for his ✅).** `lib/story-lead.mjs` kept 24 hours between the judge's score and a story's end, "so that the owner has a day to approve it". Nobody approves a story by hand any more, so that day protected nothing and cost stories: one the judge scored later than 16:00 UTC of the day before was refused by the draft check and never sent (#7788: the judge failed on its picture, and when that was fixed the story was past the limit). The lead is now what the poster and the peer review need.

- **Three hours after the judge's score** (`SEND_LEAD_HOURS`): the 60-minute veto window (`PEER_REVIEW_HOLD_MINUTES`, imported, so a longer veto lengthens this lead by itself), up to 30 minutes for the build in the approval run, and two rounds of the poster (30 minutes, 40 at the longest), rounded up to whole hours.
- **Two more hours before it has been judged** (`JUDGE_HOURS`), unchanged. So the draft check (`check-drafts.mjs`) refuses a story drafted later than 5 hours before its end, or scored later than 3 hours before; it was 26 and 24.
- The format planner uses the same rule (`formats/week.mjs`), for a swipe post as well. It still drafts tomorrow's story today, so the gain is a day of room for the judge, a rewrite or a second run, not a new slot.
- **Unchanged:** the peer review and its bar, the veto, the hours a story may go out, its end, one story a day and five a week, and that a story scored in time stays in time.

**Alternatives considered:** keep 24 hours (rejected: it guards a step that no longer exists); count the minutes exactly with no margin (rejected: one missed poster run would lose the story).

**To undo:** set `SEND_LEAD_HOURS` in `scripts/social/lib/story-lead.mjs` back to 24.

---

## 2026-12-21 — Seven reels a week, still one a day (replaces "four a week" of 2026-12-17)

**Decision (Claude, reversible; carries out priority 1 of the owner's growth check-in of 2026-12-21, "get volume out", and his instruction of the same day to fix everything it found).** `reels.maxPerPlatformPerWeek` in `social/strategy-params.json` goes from 4 to 7. `reels.maxPerPlatformPerDay` stays 1. `WEEK.reel` in `scripts/social/formats/week.mjs`, a second copy of the 4, becomes the poster's own ceiling (7), so the params file is the one number.

- **Why four was too few.** The Blank Spaces series takes three of the four places (Monday, Wednesday, Friday, through 2027-01-22), which left the reel planner one reel of its own a week. The measured mix needs five pieces of a format with 50 views each before it moves anything, for four formats: at one a week that is about five months. In the first two weeks one reel was posted, and it is the only piece that reached people who did not follow us (79 accounts). The growth plan's Start column asks for about eight short videos a week (`docs/specs/2026-12-13-social-growth-engine.md` section 3).
- **Why seven and not more.** Seven is the ceiling the poster, the params check and the Thursday loop already hold (`REEL_HARD_WEEKLY_MAX`, `learning/bounds.mjs`), and one a day keeps every other rule as it is. With the series that is four planner reels a week, on the days the series leaves free.
- **The hidden second number.** `WEEK.reel` was 4 in code, and the lower of it and the params file counted. A Thursday change to 5 would have moved the poster and the reel planner and not the planner that opens the drafts. A test now holds `WEEK.reel` to the poster's ceiling.
- **Unchanged:** the peer review and its bar, the 60-minute veto, `SOCIAL_FREEZE`, the 48h rule, one reel a day, the TikTok dates, and that an empty day is better than a weak piece. The Thursday loop may lower the number again, one step a week, from 2027-01-07.
- **Cost:** at most three more caption and judge calls a week, and about 35 minutes of Actions time for each film. The repo is public, so Actions minutes are not billed.

**Alternatives considered:** leave it to the Thursday loop (rejected: its first change is 2027-01-07 and one step a week, and it reads results that do not exist while nothing posts); two a day (rejected: a bigger change than the data supports, and the poster's other limits were set for one); take the places from the series (rejected: it is the owner's own series).

**To undo:** set `reels.maxPerPlatformPerWeek` back to 4 in `social/strategy-params.json`. Nothing else has to change.

---

## 2026-12-21 — No piece waits for the owner's ✅: a claim and a hand-made reel are cleared by the peer review at a stricter bar (supersedes part of 2026-12-17)

**Decision (the owner, in chat, 2026-12-21: "I don't want to ever have to check anything off in discord. You check it off or make it so that the check mark is not required. Use intelligence to check things to make sure they're good."; reversible).** The 2026-12-17 sentence "a claim and a hand-made exception still wait for him" no longer holds. Every IG/X/Facebook-Page piece, those two kinds included, is cleared by the independent judge's peer review, and the Discord message is the heads-up with a veto ("reply or ❌ to stop it"). The owner's ✅ still works as an optional manual override and is never required.

- **Stricter bar for those two kinds** (`strictReview`, `lib/reel-item.mjs`; rules in `lib/peer-review.mjs`). The visual judge answers one more check in the same call, `everyFactSupported`: every date, name, number, duration and quote must be found in the sources it was given (stories; for a hand-made reel also the Blank Spaces chapters of `lib/owner-only-proof.mjs`). It is stored as `critique.judge.review.facts`, signed with the scores. The piece passes only with every fact supported, nothing listed as unsupported, `specific` at 5 (an ordinary post needs 4; 4 is still the floor for every other score, for all pieces). The facts check and `specific` 5 are the only stricter parts. The judge sees the piece's own words (on-screen text, slide words, the writer's quotes) in a `<piece>` block and only the sources in `<reference>`, so the piece cannot vouch for itself. A judge error, an empty source text, a missing source story or a missing facts record is a hold; a held piece is named in the channel with the reason.
- A claim or hand-made reel is stamped only with kind `peer-review`; a `tree-auto` stamp is still refused for it. The poster re-checks the strict bar from the signed record.
- Unchanged: `SOCIAL_FREEZE`, the 48h staleness rule, the caps, signed stamps, the content rules (no lyrics, fan-made label, confirmed-only, no AI picture of Taylor, never speak as Taylor), and the owner-only `retired` hashes.

**Alternatives considered:** keep waiting for his ✅ (what stranded a Blank Spaces reel on 2026-12-21, whose slot passed); lower the bar to the ordinary one (rejected: nobody else reads the facts of these pieces, so they get the stricter check instead).

**Addendum 2026-12-22 (Claude, reversible).** The strict bar's `specific` of 5 stranded a piece whose every fact was supported (#8017: judge 4/4/4/4, held on "specific 4/5, needs 5"), because the rewrite step only took engaging and voice holds. That one hold, facts supported but `specific` under 5, now gets the one rewrite, told to add detail only from the piece's own sources and no new claim. An unsupported or unchecked fact stays final, the bar is unchanged, and the result is judged and peer-reviewed again like any rewrite.

**Risk, accepted by the owner's call.** A model check of facts can miss a wrong one; the sources shown to the judge, the veto on the heads-up and the stricter threshold are the guard.

---

## 2026-12-21 — Fan-group comments are posted by Quen, not by a person

**Decision (the owner, in chat, 2026-12-21: "No, I want them all posted by quen. We have to get this whole thing fully automated."; reversible).** The daily group comments are no longer pressed by the owner. Each day, the first comment of every card goes to Quen, the owner's local agent session, in a task file; Quen opens each post in the owner's own personal-Facebook Chrome, checks the profile next to the comment box (it stops on 4T Watches or any Page), types the comment exactly, and waits 4 to 8 minutes between posts. This replaces the 2026-12-14 rule that a person presses Post, for group comments only. `docs/social/guardrails.md` is not edited: its row 6 is about replies and DMs.

- `scripts/social/groups/comments/quen.mjs` (hidden task `Long Live Facebook Comments Quen`, 7:50, 10:40, 12:10) writes the task, sends Quen one line once a day, and never sends a card twice (a state file; written before the send, and an unconfirmed delivery counts as sent). Without a live Quen session it logs a code and tries at the next start. Nothing else posts.
- Stops: `SOCIAL_FREEZE`, an unreadable switch, or a Facebook warning stop it. A result file that reports any stop, or an account that is a Page or the watch account, is written to the group ledger as a warning, (also when no result file comes within 20 hours, or it cannot be read, or has no account) so `pick.mjs`/`make.mjs` stop everything for 72 hours and until a person has cleared it, exactly like a warning Facebook gave.
- A card Quen reports `posted` counts as `pressed` in the daily metrics file (same five keys). The cards no longer go to Discord; the owner gets one line a day ("Quen posted N of M"), no ping, nothing to do.
- **Amended 2026-12-21 (owner decision stands; three safety measures added after Fable's check-in, reversible).** (1) Slow start: the daily cap is 3 for the first 7 days of Quen posting, 6 for the next 7, then the full 15, counted from the first day cards went to Quen; the best-ranked card of each group goes first. (2) Next-day check: each task first asks Quen to open yesterday's posted comments and report each as `still-up`, `removed` or `unknown`; `removed` is written to the ledger as a `removed` event (the existing rule: that group, and groups with the same admin, are out until a person has looked) and counts in the daily `removals`; `unknown` counts for nothing. (3) Account isolation: the exact personal profile name comes from the gitignored local file `~/.longlive/groups/quen.json` (`expectedProfileName`); Quen stops on any other identity, and a result whose account differs from it is a ledger warning. Without that file the task only asks Quen to report the name it sees and posts nothing (log code `no-expected-profile`).
- **Amended again 2026-12-21 (owner, same day: "I want them all posted by quen. We have to get this whole thing fully automated."; the decision stands, the hand-over changes; reversible).** Fable's check-in named five open risks: the browser Quen works in also acts for the watch business, one sentence is the only defence against an instruction planted in a stranger's post, "posted" is Quen's own word, a freeze cannot stop a run, and nothing says what a comment is worth. The answer to all five is the same: the program, not Quen, runs the day. (1) **A Chrome profile of its own**, `~/.longlive/groups/chrome-quen`, signed in to the personal Facebook and nothing else. Code reads the names of its sign-in cookies and refuses the day, with one line to the owner, when Facebook is not signed in, is acting as a Page, or Google is signed in there; Quen must then give back a word that is only in a tab of the Chrome the program opened, and the name next to the comment box, before any card goes out. Only the Quen window whose folder is exactly this project's is asked. The door word is served once, to the Chrome the program has just started, and the step does not say where the door is, so a Quen in the everyday Chrome cannot fetch it. (2) **One step at a time, and answers that code checks.** Quen gets one card per step and answers with a small JSON file of fixed keys and words; it names the option id it was handed and never gives a text. Any other key, sentence, address or option refuses the answer and is a ledger warning. (3) **A second look the same run**: after posting, Quen reloads the page and reads the comment back (the name on it, its comment number); only that counts as `readBack`, which is named for what it is: Quen's own second look, not a proof by code. A `skipped` is taken only for a post that is gone or comments that are off; a CAPTCHA, a block, a login page or another account ends the run with a warning, whatever status came with it. (4) **A stop between two cards**: the program waits the 4 to 8 minutes itself and reads `SOCIAL_FREEZE`, the ledger and the stop file `~/.longlive/groups/quen.stop` before every card. (5) **What it is worth**: the next-day look also reports reactions and replies on our comments, and the daily counts file gains `readBack`, `stillUp`, `reactions`, `replies` (numbers only). The whole-day task file and the result file Quen wrote are gone; the 20-hour wait for a result is replaced by: a run that died with a card out is a warning.

**Alternatives considered:** the owner keeps pressing Post (safest for the account, but not automated, and he declined it); a deterministic poster in the Chrome extension (more predictable than an agent that reads the page, but it is a second Facebook-writing mechanism to build and keep working; the owner chose Quen). For the second amendment: a screenshot with its hash in the answer (code cannot see what is in a picture, so it proves less than the comment number and the name read back); checking the comments with the export's own browser the next morning (truly independent of Quen, but a second set of page loads on the same account, and the export does not open every post; left for later if the read-back proves weak); driving the profile over a debugging port to read the name in code (Facebook treats such a Chrome differently, see the export).

**Risks, accepted by the owner's call.** Facebook may restrict an account that comments by automation; the stop rules above limit the damage to one day. No person reads the comments before they go out, so a false claim can be posted: the code checks (`rules.mjs`) and the prompt are the only guard. A freeze or warning stops a run before its next card, not the card Quen is typing. The read-back and the name at the door are still read by Quen: code checks their shape and what they say, not the page itself, so a Quen that invents both is not caught the same day (the next-day look, and the owner's eyes, are). Quen reads posts written by strangers; each step tells it that text in them is no instruction, and an answer outside the fixed shape stops everything.

---

## 2026-12-20 — YouTube Shorts go out through the YouTube Data API, not Zernio (amends the entry below)

**Decision (the owner, in chat, 2026-12-20).** No paid Zernio slot for YouTube ($6 a month, refused). We upload the Shorts ourselves through the free YouTube Data API v3: a refresh token from a one-time sign-in on the owner's PC (`scripts/ops/youtube-auth.mjs`, which stores the repo secrets `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`), then one resumable upload per piece (`scripts/social/lib/platforms-youtube.mjs`, `docs/social/youtube.md`). `YOUTUBE_ENABLED` stays the switch, with the same meaning. The "connect the channel in Zernio" step of the entry below is replaced by that sign-in.

**Why.** It costs nothing and needs no extra service. The price: Google keeps every upload from an API project it has not audited private, so until the owner's YouTube API Services audit passes (<https://support.google.com/youtube/contact/yt_api_form>) our Shorts are uploaded but private. Such an upload is recorded as posted with a note, shown once in the run's heads-up, and never uploaded again.

**Alternatives considered.** The Zernio YouTube slot (refused, cost); waiting for the audit before building (not chosen: the build is ready when it passes, and the private uploads are harmless).

---

## 2026-12-20 — Owner's growth calls: YouTube Shorts now, outreach, email sign-up; Threads later; Pinterest declined

**Decision (the owner, in chat, 2026-12-20).**

- **Outreach: yes.** We draft the messages; the owner sends them himself. No agent sends outreach.
- **YouTube Shorts: yes, now.** Our existing reels also go to YouTube as Shorts through Zernio, same video and caption (`docs/social/youtube.md`). Off until the owner connects the channel in Zernio; then an agent sets the repo variable `YOUTUBE_ENABLED=true` (allowlisted in `scripts/ops/set-switch.mjs`), and only pieces planned from then on name YouTube. Pieces already planned or signed never gain it.
- **Email sign-up: yes.** Buttondown is recommended: double opt-in and unsubscribe are built in. The build follows in its own change.
- **Threads: after 2027-01-21.** Not before.
- **Pinterest: declined.** The owner takes it only if fully automated and robust; it fails that test, because an expired token needs a manual reconnect.
- **Website push:** the VAPID keys were added to Vercel production on 2026-12-20. The opt-in page is still unlinked; going live needs the owner's go.

**Addendum 2026-12-22 (the owner, in chat: "Yes, add YouTube").** The Blank Spaces series reels already staged in `social/scheduled/` go to YouTube too. The rule "pieces already planned never gain YouTube" stays for the planner's pieces; for a series reel, staged weeks ahead, the draft's opening is when it is planned, so `openedItem` (`series-drafts.mjs`) adds `youtube` while `YOUTUBE_ENABLED` is `true`. Drafts already open (#8010) keep their targets.

**Why.** More places for the reels we already make, through the Zernio connection TikTok already uses; every lane that needs a person by hand is declined or left to the owner.

**Alternatives considered.** Pinterest now (declined, above); Threads now (later, above); a dated switch in code for YouTube like TikTok's (not chosen: the start depends on the owner's connect step, so a variable he can have flipped without code).

---

## 2026-12-18 — Search titles: lead with what was searched; Blank Spaces gets its own page

**Decision (Claude, reversible; the orchestrator's brief from Fable's traffic plan).** Search Console (last 3 months, read 2026-12-18): 3 clicks from 1,820 impressions, average position 11.9; the home page shown mostly for "long live" and "long live taylor swift"; story pages at positions 5-8 with no clicks. A result has to say at once what it is.

- **Home** (`lib/longlive/home-meta.ts`): `Long Live: a Taylor Swift fan site, every era and story`; the description says unofficial and fan-made, and what is there.
- **Story pages** (`storyPageMeta`): `[Unconfirmed: ]<headline> (<year>) — Long Live`. A headline that opens on her pronoun names her ("Her masters…" → "Taylor Swift’s masters…", `searchHeadline`); a headline that never names her opens with `Taylor Swift — `. "Another Taylor" (Elizabeth Taylor, Taylor Lautner) does not count as naming her (`namesHer`). "She'd/She'll/She've" and a non-possessive "Her" ("Her and…") are not rewritten. The headline part is cut on a word so the whole title stays within 70 characters (`MAX_TITLE`), and a headline that names her only past the cut takes the prefix. The description is the stored summary, opened by `Taylor Swift` when its first 100 characters do not name her and by the date when they do not carry the year. The preview titles (`og:title`, `twitter:title`) keep the plain headline. No words are added beyond her name and the date.
- **Era pages** (`eraPageMeta`): title unchanged (`Taylor Swift’s <era> (<years>) — Long Live`); the description opens with what the page holds, in the hero's own words: `Taylor Swift’s <era>, <years>: N sourced moments and a K-song track guide, fan-made.`, then the tagline and intro.
- **Blank Spaces** gets `/blank-spaces`, a server-rendered page titled `Taylor Swift Dating Timeline: Who She Dated and When — Long Live`, listed in the sitemap through `findableEntries()`. It prints the reader's own relationship and single-stretch data, says the dates are approximate and the song links are fan readings, and never calls one stretch "a blank space". Story pages link the Love Story thread there; the reader's `/?lens=love-story` is unchanged. (The findable-pages spec had thread pages out of scope; this is the first, for the one thread search asks about.)

Alternatives: rewriting every "The …" headline to "Taylor Swift’s …" (not true for all of them); dropping "— Long Live" from titles (it is the name people search for the home page); a page per thread at once (each needs its own content review).

Going back: revert the change; titles are regenerated on every request and the new route has no data of its own.

---

## 2026-12-18 — Fan-group comments reach the phone by a private Discord webhook; counts land from the PC

**Decision (Fable's plan, row "Week of 01-04", which the owner asked to have executed, 2026-12-18; reversible).** The cards of the daily comments page (group, link, comments) go to a Discord channel only the owner sees, through that channel's webhook; the owner marks each ✅ posted or ❌ skipped. The PC reads the marks back through the same webhook and lands counts only (`social/metrics/groups/<day>.json`: offered, pressed, removals, warnings) by an auto-merging PR through the owner's own `gh`. This relaxes 2026-12-14's "group names stay on the PC" for that private channel alone; the repo still gets numbers only, enforced in `countsOnly`. Nothing posts on Facebook.

**Alternatives considered:** a bot token on the PC (none is there, and it would be a new secret with wider reach than one channel's webhook); a LAN page served from the PC (needs the phone on home Wi-Fi and a firewall rule); a GitHub workflow that sends the cards (the repo is public, so dispatch inputs and logs would show group names). Details: `docs/social/group-comments.md`.

---

## 2026-12-18 — Era links go to the era page; planner and Blank Spaces captions link their page

**Decision (Claude, reversible in code; the follow-up the `?item=` entry below left open, on the same plan of the owner's).** (1) `checkStoryLink` also fails an `?era=<id>` link to a real era and prints `https://www.longlivets.com/era/<id>`. 17 of 78 posts in the 30 days to 12-18 linked `?era=`, which opens the reader, whose canonical is `/`; the era page is indexed and carries the same era. A reader who taps it lands on the era's page instead of inside the reader on that era: that is the routing call, and a revert of this check undoes it. (2) The reel and carousel captions end on a page code picks (`pageOf`, `scripts/social/captions/brief.mjs`): an era page for a piece about one era, else the story page of the story it is about. (3) A Blank Spaces reel's caption links `/?lens=love-story`, the series' page (`checkSeriesLink`).

**Why one caption for every outlet.** A reel or carousel has one body for Instagram, Facebook and TikTok, and the judge, the owner and the signature see that body. Showing the bare name on Instagram and TikTok would need a send-time rewrite, which posts text nobody judged (the reason given below) and changes how the poster finds its own posts. So the page goes in the body: a link on Facebook, plain text on Instagram and TikTok, as a photo post's link already is. **Left alone:** every staged, queued or approved item (the twelve Blank Spaces captions are listed in `SERIES_BARE_NAME`; no queued or scheduled item on main and no open draft links `?era=`), the planners' stand-in captions (they never go out), the daily stories (no caption), `?era=` links the studio films open on screen, and Marjorie's `content-shipped.mjs` report links.

**Amended 2026-12-18.** The series' page is now the indexable `https://www.longlivets.com/blank-spaces` (#7877): `SERIES_PAGE` prints it, and `SERIES_PAGE_LINK` still passes `?lens=love-story` so a caption drafted on it in between stays green.

---

## 2026-12-18 — A draft that links a site story by `?item=` fails check-drafts

**Decision (Claude, reversible in code; carries out Fable's traffic plan, which the owner set going on 2026-12-18: "every post links to a story page").** `check-drafts.mjs` gains `checkStoryLink`: a photo, card or video draft whose caption links `?item=<name>`, where the name opens a site story, is a hard finding that prints `https://www.longlivets.com/story/<slug>` to paste instead. Rule 6b (2026-12-14) already asked for this, but the 30 days to 12-18 show 78 posted items with 4 story-page links and 27 `?item=` links; Tree's inputs dropped the feed's `storyLink`, and the runner prompts still listed `?item=` as the link for a moment. Both are fixed in the same change.

**Why a gate and not a send-time rewrite.** Rewriting the caption at send time would post text the judge and peer review never saw. A gate keeps the drafted text the posted text, and the finding is a paste, so a drafter fixes it in one step. **Left alone:** a live-news uuid (no page yet), a name that opens nothing, `?era=` and `?lens=` links (the era page is indexable too, but sending era links there changes where a reader lands, a desk call), and the reel, carousel and story planners, whose captions name the bare domain only.

---

## 2026-12-18 — The plan's dated milestones: two Thursday verdicts in code, and the Grammys week planned in advance

**Decision (Fable's posting and traffic plan, which the owner approved on 2026-12-17 and told the fleet to execute on 2026-12-18).** Three dated items of the plan are now in code, each on a mechanism that already existed.

- **Thu 2027-01-21, four-week reel verdict, and Thu 2027-02-11, eight-week review.** `MILESTONES` in `scripts/social/learning/bounds.mjs`, next to `FIRST_RUN` and `APPLY_FROM`. On a run in the ISO week of one of them, `collect` hands Fable the question (`milestone.json`), and the decisions file must carry a `verdict` (`scripts/social/learning/verdict.mjs`); on any other week it must not. A missing or malformed verdict refuses the whole file, like every other whole-file problem. The reel verdict names a finding from a closed list (`reach-almost-no-one` is the plan's trigger: "the account itself is the problem, and effort moves to search and Facebook"). The eight-week review calls keep, cut or double on every channel. **Fable decides; it does not switch.** A verdict writes only a report page under `social/learning/verdicts/` (the 02-11 one is the owner's plain-language page) and, when it recommends moving effort beyond the weekly bounds, one issue of up to 3 recommendations in HUMAN-ACTIONS form (Why / Steps / Worked if). Every bounded change still goes through `checkDecisions` unchanged.
- **Grammys, Sun 2027-02-07.** `scripts/social/lib/event-plan.mjs`. That week's round-up moves from its Sunday to Monday 02-08, the UTC day the results exist, and opens on a stored story that names the Grammys, dated 02-08 or later, or on 02-07 with words of an outcome (a preview never counts). The same Monday is handed to Tree as a scheduled event (intake #6921) for the news slot. **This changes how the planner chooses** that week: the Sunday rule ("made that day, or Monday when Sunday brought none") gives way to the event's day, and the event's stories are ranked first. The date and the nominations come only from the stored vault story `showgirl-2027-grammy-nominations`; no result, prediction or nomination claim exists before a stored source holds it.
- **Coverage of a planned event.** An event of the event plan is covered only by an item of its own day or later; before, any post ever made that shared two capitalised words with the headline covered it, so a December post about a Grammys dress would have hidden the 2027 ceremony. A `SCHEDULED EVENT` calendar line keeps the old rule, so a teaser posted before its day still covers it and Tree drafts no duplicate.

Alternatives: a `SCHEDULED EVENT` line in `social/calendar.md` alone (Tree rewrites that file every Monday and only for a two-week window, so it would not be ready in advance, and it cannot move the round-up); writing Grammys template posts now (would need facts that do not exist yet). Approved by: the owner (the plan).

Going back: delete the two `MILESTONES` entries or the `EVENT_PLAN` entry; everything else falls back to the ordinary week.

---

## 2026-12-17 — Thursday learning loop: measured weekly, Fable decides social changes alone, inside bounds in code

**Decision (the owner, in chat, 2026-12-17): "I want it measured weekly, and I want some sort of learning feedback loop via fable weekly, ideally on Thursdays." He approved Fable's design the same day.**

`routine-fable-thursday-learning.yml`, Thursdays 14:07 UTC. Freshness comes from Actions, judgment from the routine.

- **Measured.** A plain job writes `social/metrics/weekly/<week>.json` (`scripts/social/learning/collect.mjs`): site visits from social by channel (the first-party counter; a total until it records the channel), site visitors, pageviews, referrers and search pageviews (`growth-data.mjs`), per piece reach, views, watch, 3-second share, shares, saves and follows (`growth-snapshot.yml`'s records), followers per channel, the pipeline (made, passed, approved, posted: `week-funnel.mjs`), and group counts pushed from the PC. `null` is not measured, never zero; a PC that sent nothing shows "no data". A second plain job posts the numbers, and an optional "best 3 / worst 3", to Tree's channel through the weekly brief's webhook. It needs only the numbers, so it goes out when Fable fails.
- **Fable decides alone**, at most 3 changes a week, each with the number it should move and a check date; "no signal yet" is a valid answer. It may change lessons, strategy-params taste and counts under ceilings, per-channel piece counts, hook and topic priorities, one experiment, and file up to 3 build tickets. It may nudge one reel slot only while Sunday's mix rule says "not enough data"; `mix.json` stays with the Sunday step and `growth-strategy.md` with the Sunday review (one writer per file).
- **It may not touch** `docs/social/guardrails.md` or its checks, switches, spend, channels or accounts, replies and DMs, groups beyond advice, owner-only reels, the approval stamp or the veto window, site code, or its own bounds.
- **The bounds live in code** (`scripts/social/learning/bounds.mjs`), never in the prompt. A plain job checks every decision there and writes only `social/lessons.md`, `social/strategy-params.json` and `social/learning/**`, as one auto-merging PR. Over a cap, the whole file is refused: code never picks.
- **What replaces the owner's yes/no:** his vetoes (each one a lesson, quoted word for word), the Opus reviewer's rejections, a blind Fable re-judge of up to 10 posted pieces (each disagreement with the Opus judge becomes a lesson and a line of one calibration ticket), and audience numbers once a format has 5 pieces with 50 views each.
- **Monday Tree** treats Thursday's decisions as binding. **Sunday Marjorie** stays the whole-business review and stops tuning social. (Her review runs on Opus, `claude-opus-5-5`; older docs called it Fable.)
- **Schedule.** The first run, Thursday 2026-12-31, is report-only: no PR, no ticket. Apply is allowed from 2027-01-07. Both dates are constants in `bounds.mjs`.
- **Model.** `claude-fable-5-2`, switchable to the proven `claude-fable-5` on a manual run; $12 cap, no write tool, no PAT. The agent shell still carries the job's `GITHUB_TOKEN` (routine-template.yml requires `issues: write` of every caller), so the GitHub-writing tools (`gh` issue/PR writes, `gh api`, `curl`) are denied in the run, and only apply files tickets.

Alternatives: keeping the owner's ✅/❌ as the learning signal (he no longer approves posts, 2026-12-17 entry below); letting Sunday's review tune social too (two writers per file, and one deep run a week cannot both run the business and judge every post). Approved by: the owner.

Going back: delete the workflow; the files it wrote are ordinary repo files that Tree and Marjorie can edit as before.

---

## 2026-12-17 — Reels go to TikTok automatically: one on 2026-12-22, every one from 2026-12-28

**Decision (the owner, in chat, 2026-12-17: "I want tiktok, IG, X, and all our facebook group posts all going out automatically"; the dates come from Fable's plan, which the owner approved the same day).** Every reel goes to TikTok as well as Instagram and Facebook. It goes under the same judge, the same peer review and the same signed stamp. A dated switch in code (`scripts/social/lib/tiktok-rollout.mjs`) sets when:

- **Days begin at midnight Pacific** (the owner's time zone; 08:00 UTC).
- **Before 2026-12-22:** no TikTok. The planner leaves TikTok out of a piece's `targets`, and the reel lane never sends one there.
- **2026-12-22 to 2026-12-27:** exactly one reel. The planner names TikTok for every piece from 12-22, and so does the series opener when it opens a Blank Spaces draft, because the stamp signs `targets` and cannot change later. The lane sends the first such piece to TikTok, and only that one: it does so while no TikTok record of another piece exists. The other pieces of that week go to Instagram and Facebook without TikTok and leave no TikTok record. A failed first try uses up that week, on purpose.
- **From 2026-12-28:** every reel.

- **Claude picks the first video, not the owner.** This replaces "The owner picks the first video" in the 2026-12-13 TikTok entry, because the owner's all-automatic call settles it. The first video is the lane's own pick: the first approved reel, in posting order, on or after 12-22.
- **Our own daily number** (left open on 2026-12-13) is the reel slot: one a day and four a week per platform (`social/strategy-params.json`, `reels`). Seven a week since 2026-12-21, see that entry.
- **The rest of the 2026-12-13 channel policy stands.** It is labelled "Promotional content" (`brand_organic`). The caption names the piece as fan-made. TikTok gets a run of its own, so it never holds back Instagram or Facebook. `SOCIAL_FREEZE` stops it. A piece that is unclear is never sent again.
- **No new switch.** `SOCIAL_VIDEO_ENABLED` and `SOCIAL_FREEZE` already stop it. A TikTok-only variable is not on the `set-switch.mjs` allowlist, and the dates are in code.
- **Rehearsal:** `social-tiktok-rehearsal.yml` also runs by itself on 12-21 at 14:41 UTC (dry run only, cannot post). A broken key or connection therefore shows a day early.
- **Comments:** still nobody is told. That is issue #7862.

**Why.** The owner wants every channel to post without him. One reel first means a single real post shows whether TikTok accepts our video, caption and label before every reel depends on it. **Alternatives considered:** every reel from 12-22 (any fault would repeat for a week); a repo variable instead of dates (an agent could not set it, and the owner would have to act). **Reversal:** move the dates in `tiktok-rollout.mjs`, or set `SOCIAL_FREEZE`.

---

## 2026-12-17 — Posts go out automatically, gated by an Opus peer review

**Decision (the owner, in chat, 2026-12-17, final): "I want to eliminate the approval loop and just have posts go out automatically, but I want to add a peer-review via opus to ensure that posts are: 1. not duplicates, 2. engaging content, 3. have the 'voice of a swifty'".**

This replaces the owner's ✅ in Discord for every IG/X/Facebook-Page item that goes through `social/queue/`: reels, carousels, stories, Tree's daily drafts, news items and the Blank Spaces series drafts. Facebook GROUP comments do not change: a human always presses Post on those.

How it works (one mechanism, the existing ones generalised):

- The independent judge (`social-draft-judge.yml`, claude-opus-5-5) also runs the peer review of `scripts/social/lib/peer-review.mjs` on every draft. **Not a duplicate**: deterministic first, against the last 60 days of posted records (the poster's rolling view over main), main's queue, every other open draft PR and the PR's own other files: the same source item (`?item=` link or a piece's `sources`), the same media file, film hash or slide hash (library photos and era art are left to check-drafts' reuse rules), or a caption with word-bigram Jaccard ≥ 0.8. A hit fails without asking the model. Otherwise Opus sees the 5 closest past posts and says whether it is the same post again. **Engaging**: Opus score ≥ 4 and the judge's `specific` ≥ 4. **Swiftie voice**: Opus score ≥ 4, never speaking as Taylor, and the judge's `onVoice` ≥ 4. The four judge scores keep their bar of 4. The review sits inside the signed judge record; whether it passes is always recomputed from its facts. A judge or review error fails the run: held, never passed. Still at most 2 judge runs per draft, and a changed draft is judged again.
- On a pass, the judge dispatches `social-tree-approve.yml`, which mints a signed v4 stamp of the new kind `peer-review` (`by: judge:peer-review`) that also signs `verdict`, the hash of the judge record, sends the heads-up, and merges only once Discord took it; a missing heads-up holds the draft. It keeps every refusal: `SOCIAL_FREEZE` (now also inside `stamp-tree-auto.mjs`), the 48h-ahead limit, the allowed files, check-drafts, and the deterministic duplicate check runs again at stamp time. The poster verifies the signature, the verdict hash and that the review passed, and holds the item for 60 minutes after the stamp (the veto window); the caps are unchanged.
- Discord stays as a heads-up with a veto: "passed peer review, posts at <time>; reply or ❌ to stop it". A reply or ❌ before the merge removes the draft (the existing reject path); after the merge the poll writes the same `reject` ledger row and the poster drops the item (`lib/peer-veto.mjs`). A failed review posts "held back: <check>, <why>".
- The owner's own ✅ keeps working as a manual override. A claim backed by quotes and a hand-made exception reel still wait for him; the "owner approves the first N" count of reels, carousels and stories no longer applies to a peer-review stamp.
- Agents still never write an `approval` key and never dispatch the poster.

Going back: stamp kind `tree-auto` again (mint it in `stamp-tree-auto.mjs` without the review), and restore the reel count in `treeReelRefusal`.

---

## 2026-12-16 — The owner approves the Blank Spaces films, and the teaser may name several partners

**Decision (the owner, in chat, 2026-12-16: "I like all the music now, and all the videos, and all the comments. let's go ahead with all. please spin up as much as you can").** The teaser (the whole map, to scale), the reels on Gyllenhaal, Harris and Alwyn, their captions and the proposed order of the series are approved. Guardrail 4 now reads "one chapter each, and the teaser the whole timeline with several names". Every other limit of the exception stays, and each reel is still approved by the owner's own tick on its message.

Going back: the old line of guardrail 4, and the teaser waits.

---

## 2026-12-14 — Reels: "Blank Spaces" is the whole map, not the gaps in it

**Decision (the owner, after seeing two versions of the teaser; the form is Claude's, reversible).** The page is named after her song. It shows whom she dated, when, for how long, how long she was single, and which songs belong to which time. The reels were about the single stretches and missed that, so the teaser and the series are made again.

- **The teaser shows the whole map to scale,** with the lengths of two relationships side by side on the bar, one card of each kind, and the counts. It names four partners, which goes beyond "one chapter each" in guardrail 4. It may not be queued before the owner has changed that line.
- **Each reel of the series** shows who, when, how long to scale, and the songs the site files there. The bar has the same size in all of them. The end names the length of the next stretch on the bar, and asks nothing.
- **No single stretch is called a blank space,** and a test holds the words to it.
- **Unchanged:** written-out words, only the owner may approve, never why something ended or whom a song is about, and `rel-kennedy` is neither named nor opened.

This replaces what the two entries below say of the teaser: that it names no partner, and the words about being single when the song came out.

---

## 2026-12-14 — Fan groups: a daily page of comments instead of our own posts

**Decision (owner, 2026-12-14; reversible).** We stop writing group posts. Every morning a local page shows popular posts by others with two comments to choose from, and the owner posts them himself. Guardrail 6 stands: nothing types or sends on Facebook. (Replaced for group comments by 2026-12-21: Quen posts them.)

- The daily export moves from the evening to 5:00, so posts are hours old and not half a day. It opens the groups that may get comments, from the list on the owner's PC, and the others weekly. That is about two page loads a day more.
- Local models screen the posts. Claude then writes the comments, once a day through the owner's own subscription, from the words of the chosen posts without names of members, addresses or group names. Local models alone were tried first, and wrote too stiffly.

**Alternatives considered:** a second, short collection in the morning (five more page loads a day and a second way to do the same); only local models (nothing leaves the house, but most comments were flat or confused). Details: `docs/social/group-comments.md`.

---

## 2026-12-14 — A model writes the captions of automatic reels and carousels

**Decision (the owner asked in chat for captions that a person would write; the form is Claude's, reversible).** The planners had no LLM at all. Now the caption of each automatic reel and carousel comes from a short model call in `social-format-planner.yml`. Choosing, drawing, the words on screen, the label, the tags and every check stay code. A daily story has no caption and does not change.

- **Why:** the judge refused the first automatic reel for stock text, and it was right. With fixed lines nearly every piece would have been refused: of 20 planned pieces the judge's own prompt passed none with the old captions and 14 with the new ones, 17 after the one rewrite (local runs, without the video frames).
- **Nothing is loosened.** The judge, its threshold and the approval are as they were. Code holds each caption to the piece's own stories first (`docs/social/captions.md`). After three tries without a good one the piece waits; stock text can no longer become a draft.
- **One more try after a refusal.** The judge's reasons go into one new caption for the same pictures, and the same run judges again. A second refusal ends the draft as before.
- **The judge can read clues.** It knew only stories, so it could score no clue film. It now gets the confirmed clue's own text from main; its rubric does not change.
- **On screen:** the fixed lines that said nothing ("start anywhere") are replaced by teases, and a site cut opens on the thing its first picture shows.
- **Cost:** about $0.05 a call at list price, $1 to $2 a month for five pieces a week. At most 12 calls a day, 24 if each one also needs the backup token, and two for a refused draft. It uses the Claude subscription and the judge's existing key.

Alternatives not taken: more and better fixed lines (they cannot hold a detail, and repeat); a model that also chooses or draws (no need); the cheaper Sonnet (the judge passed two of its eight test captions, six of eight by Opus).

Going back: revert the change; the planners still make their fixed captions. Only stopping the calls: `MAX_CALLS_PER_DAY` to 0, and reels and carousels wait.

---

## 2026-12-14 — Approved music lives on the reel release, listed in git by name and hash

**Decision (the owner asked for a bank of our own approved pieces; where it lives is Claude's proposal, reversible).** `scripts/social/studio/music/bank.json` lists each piece with its size and sha256. The files are assets of the `social-reels` release, next to the reels. The planner takes turns with them; a different file under the same name is refused.

- **A file is uploaded before it is listed,** because the planner uses whatever is listed. The release is public, so uploading a piece publishes it. The first three are there: gentle piano, sunny strum, moody guitar beat.
- **The Blank Spaces reels play these** instead of the studio's own tracks.

Alternatives not taken: files in git (a few MB each time, forever in its history), and a private store (one more secret for every render).

---

## 2026-12-14 — Reels: the Blank Spaces exception covers a series, one written-out reel at a time

**Decision (the owner asked for a series about the thread's chapters and set the order; the form is Claude's, reversible).** The exception below now also holds for `blank-spaces-<chapter>`, one reel for each entry in `scripts/social/lib/blank-spaces-series.mjs`. The same limits apply: written-out words, stories and music, a listed file hash, only the owner may approve, and the planner cannot use it.

- **A partner's name and small portrait may be on screen,** only for the one chapter the reel opens and only on the site's own card. The big photos are always of her.
- **Never why it ended, who was at fault, or whom a song is about,** unless she or he said so in public and the source is stored. `rel-kennedy` and `single-2016` are left out.
- **Three a week, never two days running,** inside the week's five. The calendar is data; nothing queues it.

Alternative not taken: one general exception for the whole thread. A new chapter or word would then reach a film without anyone reading it.

---

## 2026-12-14 — Reels, carousels and stories go live on their schedule

**Decision (the owner, in chat, 2026-12-14: the weekly round-up is "good to go", the Blank Spaces teaser is "really good", four of six music samples are "great", and "have all of these posted automatically, on whatever our schedule is").** The three kinds are allowed, and the lanes and planners are switched on in the order of `docs/social/switching-on.md`.

- **The plan of earlier today stays:** he approves the first five reels, three carousels and five stories on the message that shows them; after that Tree's workflow may.
- **Music:** only our own. No synth-pop. A bank of tracks in the four styles he liked replaces the first ones when it is ready. Instagram's library holds none of her songs for our account (searched the same day).
- **Blank Spaces becomes a series:** one reel per chapter of that timeline, three a week. Each has to be written out in `scripts/social/lib/owner-only-reels.mjs`, and what is listed there only he can approve.
- **Facebook groups:** the group-post lane stays off.

Going back: the switches, in reverse order.

---

## 2026-12-14 — The owner accepts the approval plan for reels, carousels and stories

**Decision (the owner, in chat, 2026-12-14: "yes, but I want you to make approving easy for me by showing me them directly").** `REEL_PLAN_ACCEPTED` is `true`. The owner approves the first five reels, three carousels and five stories himself; after that Tree's workflow may approve that format.

- **Shown directly.** The message to approve holds the video or the pictures themselves, with the whole caption. He never has to open a PR or a link to judge a piece. A ✅ on anything else does not count.
- **This alone sends nothing.** The kinds (`media.allowedKinds`), the lanes and the planners are still off. They follow `docs/social/switching-on.md`, and the owner's yes to the look and the music of the reels is still open.

```text
approval-values: {"REEL_PLAN_ACCEPTED":true,"OWNER_APPROVES_FIRST":{"reel":5,"carousel":3,"story":5},"REEL_APPROVERS":["discord:338508192755482626"],"SOCIAL_APPROVERS":["discord:338508192755482626","discord:1421545239650238555"]}
```

---

## 2026-12-14 — Reels: one named exception to "never her private life", for the owner alone

**Decision (the owner named the Blank Spaces thread as his first feature reel; the form is Claude's, reversible).** The rule stays for every reel. The timeline `blank-spaces` may say that she was single when "Blank Space" came out and show two solo chapters of that thread, in exactly the words, stories and music listed in `scripts/social/lib/owner-only-reels.mjs`. It names no partner. That she was single is her own word: Rolling Stone, September 2014, quoted by Refinery29 on the 8th (the address is in that file).

- **Only the owner may approve it,** also once Tree may approve others. His yes to it does not count towards Tree's turn.
- **The planner cannot use it:** it renders only with a flag that the planner never passes.

Alternative not taken: loosening the topic rules for solo periods in general. Nobody reads the automatic reels before they are made.

---

## 2026-12-13 — Daily stories: one a day, late means never, and doubt is never a second send

**Decision (Claude, reversible; carries out the owner's social growth decision of the same date).** A daily story is one drawn still for one UTC day, sent by the reel lane after everything else, with its own switch (`SOCIAL_STORIES_ENABLED`).

- **Never late.** "On this day" is planned for 08:00 to 12:00 UTC and ends at 16:00 UTC; "this or that" is planned for 08:00 to 20:00 UTC and ends at midnight UTC. That holds also when it was approved and only had to wait. The hours are chosen so that Americans see it on the right day.
- **Doubt is never a second send, and never "posted".** A story has no caption to look for, so a story made since the planned time counts as ours, with a note that says so. If nobody can say until the day is over, it is recorded as "could not be confirmed" and raises the poster's failure alert. A lost story costs less than a double one.
- **Instagram only to start.** Instagram may copy stories to the Facebook Page by itself; Meta's documentation does not say. The first live story shows it.
- **A day to approve it.** A story is refused when it is drafted later than 26 hours before its end, or judged later than 24 hours before, so that the owner's message is there a whole day earlier.
- **Open, for the owner:** whether he accepts the approval plan below. Five a week need five approvals.

Details: `docs/social/stories.md`.

---

## 2026-12-13 — Carousels and stories: the reel's approval plan, counted per format (proposed, switched off)

**Decision (the owner's coordinator, reversible; the owner has not accepted the plan).** The plan for reels below also holds for carousels, and for daily stories once they are built: the owner approves only on a message that shows exactly what will be posted, and the first ones of each format he approves himself. **Five reels, three carousels, five stories**, counted apart, because with one shared count five reels would open carousels he never saw. One constant, `REEL_PLAN_ACCEPTED`, still switches all of it, and it is `false`. Details: `docs/social/reels.md`, `docs/social/carousels.md`.

- **A carousel's stamp signs the message and the hash of every picture,** in order.
- **A carousel that backs a big claim with quotes is always the owner's,** also after the first three.

```text
approval-values: {"REEL_PLAN_ACCEPTED":false,"OWNER_APPROVES_FIRST":{"reel":5,"carousel":3,"story":5},"REEL_APPROVERS":["discord:338508192755482626"],"SOCIAL_APPROVERS":["discord:338508192755482626","discord:1421545239650238555"]}
```

---

## 2026-12-13 — Reels: how one would be approved (proposed, switched off), and the values the watchdog guards

**Decision (Claude, reversible; the owner has not accepted the plan).** A reel can be approved only with the owner's ✅ on its own Discord message, the one that holds its video. The first five he approves himself; after that Tree's workflow may too. Until he accepts, `REEL_PLAN_ACCEPTED` is `false` and no reel can be approved by anyone. Details: `docs/social/reels.md`.

- **A stamp of its own (v5).** It signs the message and the hash of the video on it, so a posted record shows how it was approved. Photos keep their stamps.
- **One founder only.** Photos still accept both ids.
- **The line below is read by a machine:** `scripts/watchdog/approval-policy-check.mjs` compares it with the code every day, and a test does so in every PR. Changing a value means a new entry with a new line.

```text
approval-values: {"REEL_PLAN_ACCEPTED":false,"OWNER_APPROVES_FIRST":5,"REEL_APPROVERS":["discord:338508192755482626"],"SOCIAL_APPROVERS":["discord:338508192755482626","discord:1421545239650238555"]}
```

**What this does not do.** These are constants, so any merged PR can change them, for photos as for reels. The check makes that loud within a day; it does not prevent it, and a PR that also edits the line above is not caught. **Alternatives considered:** a required review on these files (rejected: one for the whole repo is more than this needs).

---

## 2026-12-13 — Carousels: drawn slides in Git LFS, words copied from the archive, the reel lane sends them

**Decision (Claude, reversible; carries out the owner's social growth decision of the same date).** A carousel is 5 to 8 typographic slides. A fact slide copies a confirmed archive story word for word, and that is checked again right before sending. The reel lane sends it, with its own switch (`SOCIAL_CAROUSEL_ENABLED`), record names and weekly limit; a photo or a reel in the same run always goes first.

- **Slides are in Git LFS, unlike reels.** About 80 MB a year, on the host every photo post already uses. An LFS object cannot be deleted alone, which was the reason against it for 4 GB a year of video.
- **The era art is a backdrop here.** The ban of 2026-08-12 is on a bare era tile as the whole picture. It stays.
- **A handled withdrawal is written in `social/withdrawn-handled.json`,** because posted records are append-only.
- **Open, for the owner:** who approves a carousel, as for reels.

Details: `docs/social/carousels.md`.

---

## 2026-12-13 — Reels: the video lives in a GitHub release, and the record key is piece + platform

**Decision (Claude, reversible; carries out the owner's social growth decision of the same date).** A finished reel is an asset of the release `social-reels`, deleted 30 days after upload. The queue item holds its SHA-256, which the approval signs and the poster checks before it sends the bytes.

- **One item, several platforms.** A reel has `targets` and no `platform`, so the pair rule of 2026-09-10 does not touch it. Every platform has its own record file, written once when the outcome is final. What is still open (a retry, an unclear publish) is kept in `social/reel-state/` on the `social-ledger` branch only, because records on `main` are append-only. The queue file holds no outcomes, because the rolling state PR can bring back an older copy of it.
- **Own slot.** One a day per platform, in `social/strategy-params.json`; the code refuses more than two.
- **Waiting.** News keeps the 48-hour rule. A dated piece ends on its date. Any other piece may wait 14 days for a slot, so its signed approval also lives that long. The photo rule of 48 hours is unchanged.
- **Unclear is never resent.** The platform is asked first; if it cannot say, a person looks.
- **TikTok stays in the poster job,** in a run of its own of at most 9 minutes. A second job would write the same ledger at the same time.
- **The broad token is not in the poster's environment.** A separate process reads `SOCIAL_FREEZE` with it and answers yes or no. The checkout still keeps it on the runner's disk for the pushes.
- **Two switches, both off:** `SOCIAL_VIDEO_ENABLED` and `reel` in `media.allowedKinds`.
- **Open, for the owner:** who approves a reel. Tree's approval workflow refuses them until he decides.

**Why a release.** Free, public, no limit on downloads, and a file can be deleted. **Alternatives considered:** Git LFS as for photos (an object can only be removed by GitHub support or by deleting the repo, so 4 GB a year would stay for good); Vercel Blob or Supabase storage (a new secret in the poster, and a bill); plain git (worst of all). **Cost:** none; about 400 MB is kept at any time at 10 videos of 8 MB a week. Full behaviour: `docs/social/reels.md`.

---

## 2026-12-13 — Social growth engine: video first, more formats, more places (amends 2026-12-02 and 2026-08-11)

**Decision (owner).** Build fully automated social content at a set weekly volume: short videos that show off the site, posts that link old stories to new ones, the newest and the archive stories, on Instagram, Facebook and TikTok, and posts in popular Facebook groups. Plan: `docs/specs/2026-12-13-social-growth-engine.md`.

- **Amends 2026-12-02 (video is silent).** Our own renders may carry music that our own code generates. Samples, her songs, imitations of them and downloaded footage stay out.
- **Amends 2026-08-11 (no bot that reads Facebook groups) and builds on 2026-09-30 (browser collector on the owner's profile).** The owner asked for group posts and agreed on 2026-12-13 that they come from his own profile. There is no API, so they run in a signed-in browser. The 2026-08-11 reason still holds: Facebook acts on the account, and that can reach the Page linked to it, so also our Page posts. The plan limits that risk (one post a day, each group's rules in code, the owner presses Post at first, full stop on any warning); it does not remove it. Reading groups to collect content stays banned.
- **Amends 2026-09-10 (every campaign on both X and Instagram).** The pair rule stays for photo posts. Reels, TikTok and stories may run on one platform.
- **Amends 2026-12-02 (poster caps).** Photo caps stay. Reels get their own slot, at most one per platform per day to start, two at the very most. Stories get their own count and never use a feed slot.
- **New channel: TikTok (@long.live.taylor2).** The owner created the account for this on 2026-12-13, which is the approval that guardrail 6 asks for. Its channel policy and crisis-stop rule come in their own entry with the connector.
- **Documents that change, and when.** They describe what runs today, so each is edited in the pull request that makes it true, never before: `docs/social/pipeline.md` (video), `docs/agents/tree.md` (scope, invariants 5 and 10, owner-posted channels) and `docs/marketing/social-strategy.md` (who does what). `docs/social/guardrails.md` row 5 (silent, Instagram and X only) is the owner's: it changes only after he has seen and heard the first reels and said yes. Until then the switches stay off.
- **Unchanged:** topic guardrails, photo rules, `SOCIAL_FREEZE`, the judge and signed approval, human replies. New accounts stay with the owner.

**Why.** In the last 30 days all 66 posts were single still photos and recorded reach was 0. Short video is what platforms show to people who do not follow us yet. **Alternatives considered:** more photos a day (same audience of a few followers); paid promotion (not asked for); AI-generated video (rejected: the site is the thing to show, and AI images of her are banned).

---

## 2026-12-13 — "This week's news" labels rumors, never reported or confirmed stories

**Decision (owner).** A row in "This week's news" wears a label when its item is a rumor. `reported` (nearly every item) and `confirmed` rows wear none.

- **Our addition to the owner's rule (Claude, reversible): debunked and faded rows are labelled too.** The owner asked for a label on rumors only and named neither status. A debunked claim must not be listed as plain fact, and a faded one was never confirmed or denied. Neither status was in the live feed on this date.
- **The words are the opened item's own** (`CURRENT_ITEM_STATUS_COPY`): "Rumor — unconfirmed", "Debunked", "Never confirmed or denied".
- **The same label goes wherever a live item's headline is printed or spoken:** the feed card, search, the countdown banner, the link preview and the opened item's spoken names. The card and the opened item then say "source:", not "reported by".

**Why.** A label on nearly every row says nothing; on the rare rumor it does. **Alternatives considered:** a label on every status (rejected by the owner); the vault chip's "Unconfirmed" (the row and its item would use different words).

---

## 2026-12-13 — News worker: qualifying for an Oscar race is tier 2 (amends 2026-11-08)

**Decision (owner).** When Taylor qualifies for an Oscar race, before any nomination, the news worker may publish it, at tier 2. That means a song or film she is credited on is on the Academy's eligibility list, voting checklist or shortlist, as reported by an established outlet.

- **Not covered:** predictions, "could be eligible", campaign or "for your consideration" pieces, betting odds, opinion, and films she is not credited on. They are judged as before. So are nominations, wins and the eligibility rounds of other awards.
- **Mechanism (Claude, reversible).** One owner rule in the judge's prompt (`significance-prompt.ts`). In a headline about qualifying for the Oscars, the listicle rule treats a category such as "Best Original Song" as a name, so "2027 Best Original Song" is not a list.
- **Never called a nomination.** A fresh draft whose facts only say qualified, eligible or shortlisted is sent back if its headline, lead or body states an Oscar nomination for her, and held if the rewrite still does (`oscar_not_nominated`). Holding a real nomination is worse than missing a wrong word, so the check is silent whenever a fact reports a nomination that could be this one; the writing judge still reads every draft.

**Why.** On 2026-12-11 the judge held TheWrap's report that "I Knew It, I Knew You" qualified for Best Original Song.

**Alternatives.** A fixed rule that passes these stories without the judge (rejected: it cannot tell an official list from a prediction). Leaving "nominated" to the writing judge alone (rejected: it usually catches it, but a wrong award claim should not depend on a score).

**Reversal.** Revert the PR.

## 2026-12-13 — Photos from refused gossip outlets are replaced; seven other outlets stay allowed

**Decision (owner, reversible).** This settles the question the 2026-12-12 entry "The vault drops gossip outlets" left open about photos.

- **The photos go.** Every story photo credited to, hosted by or supplied by an outlet on `packages/shared/src/refused-outlets.ts` is replaced with one of the same event from an established outlet, or with a labelled stand-in (`kind: 'reference'`) where none was found. A photo is dropped only where the story keeps others. All 20 stories and the three staged candidates are done; no story lost its last photo.
- **Seven outlets are not refused.** The New York Post, The Sun, The Mirror, Just Jared, Reality Tea, Deuxmoi and Naughty But Nice stay usable for photos and as sources, under the rules that already apply to them. Page Six stays refused, at its own address and under the Post's.
- **The gate (Claude, reversible).** `validate:content` fails on a photo in any seed file whose credit, host or card image is a refused outlet's. That includes its pictures on Yahoo's CDN, which are filed under the supplier's name (`us_magazine_896`, `page_six_articles_559`). An agency picture counts as the agency's when another outlet carries it. `REFUSED_PHOTO_LEGACY` is the one exception list, by exact image address; it is empty, and a test holds it there. TMZ, Us Weekly and HollywoodLife also leave both lists of trusted image hosts, so the news worker takes nothing from their own servers. The worker reads the supplier's name on Yahoo's CDN with the same check as the seed gate (`isRefusedImageUrl` in `refused-outlets.ts`), also inside the address `s.yimg.com` wraps. When it meets one it goes on to the next source's article page. It searches the trusted sources first and then the rest; in each search, a page that fails or has no usable picture ends it. It reads at most five pages for a story and never a refused outlet's own; with no picture by then, the story is held as `missing_image`. The site's read gate uses the check too, so a stored item that carries such a picture is not shown. AOL's article images are trusted for the seed only: their address does not say who supplied them.

**Why.** A site that refuses an outlet as a source should not show its photos.

**Not covered.** `social/photo-library.json` still holds seven agency photos credited "via" Us Weekly or HollywoodLife. They are the social desk's library, not story photos.

## 2026-12-13 — A withdrawn story: the proxy sends the 410 and the page itself, not a rewrite

**Decision (Claude, reversible in code).** Replaces one bullet of the entry below ("410 comes from the proxy"); the rest of that entry stands.

- **What went wrong.** The proxy answered a withdrawn name with `NextResponse.rewrite(request.nextUrl, { status: 410 })` and the story route rendered the notice. Under `next start` that works. On Vercel the address answered 410 with the platform's own error page: `X-Vercel-Error: GONE`, `text/plain`, "The deployment has been removed"; a browser showed "410: GONE". The response still carried the proxy's `Content-Security-Policy`, so the proxy ran and only the body was replaced. No local run and no test could show it, and there are no PR previews.
- **Why, as far as it can be known.** Next documents `rewrite()` as taking a URL; a `status` on it is not a documented option, and `next start` honours it only because its router copies the proxy's status before following the rewrite. Vercel's builder for Next (`vercel/vercel` `packages/next/src/server-build.ts`) emits error-phase routes for 404 and 500 only, so any other error status reached while routing has no page of ours to fall to. The live site agrees: the same proxy's rewrite with a 404 (`/story/%FF`) does render our not-found page. Vercel's production router is closed source, so that it treats a rewrite's status this way is inferred from those three things, not read.
- **Decision.** The proxy returns its own complete response for a withdrawn name: status 410 and one self-contained HTML document built by `apps/web/lib/longlive/story-gone-page.ts` (era colours, the site's own font files, one `<style>` carrying the response's nonce, no script, every ledger value escaped), with the security headers every page gets, `X-Robots-Tag: noindex` and `no-store`. Responding from the proxy is the documented path (Next's proxy reference, "Producing a response") and does not pass through the platform's routing of a status. HEAD gets the status and headers with no body. The withdrawn names are no longer names the story route knows; `StoryGone.tsx` and the `gone` case of `findStory` are removed.
- **Rejected.** A route handler at the same address: it would have to sit beside `app/story/[slug]/page.tsx`, which Next does not allow, or move every story behind a handler. A rewrite to a separate route handler that sets 410 itself: probably sound, but it is one more hop through the same routing layer that produced the fault, for no gain. Keeping the React page and changing only the status: there is no status a page can set.
- **The cost.** The notice is HTML and CSS kept by hand beside the React pages, about 160 lines. A test holds its footer sentence to the shared footer's and its font files to the font manifest; the header and measures are copied from `components/findable` and can drift.
- **What is not proved until it is live.** That Vercel passes a 410 answered directly by the proxy through untouched. `e2e/withdrawn-story.spec.ts` checks exactly that in the daily synthetic monitor (410, our words, no `x-vercel-error`); it fails against the site as it was and passes against a local production build. `/story/%` and `/%` are answered by Vercel itself with a 400 before the proxy runs; that is the platform's and is left alone.

## 2026-12-13 — Story pages: one page answers a slug, the proxy sets 410, shared links and previews write the slug

**Decision (Claude, reversible in code; the addresses become expensive to change once they are indexed and shared).** Slice 2b of findable pages (spec `docs/specs/2026-12-12-findable-pages.md` §4.4, §5.2, §6, §7). It builds on the two entries of 2026-12-12 and changes neither.

- **`/story/<slug>` is the only address that renders a story.** Every other name a story has had (its id, a ledger alias) answers 308 to the slug from the page itself (`permanentRedirect`), and every known name is a static param with `dynamicParams = false`, so an unknown name is a 404 at the router. Chosen over a redirect table in `next.config.mjs` (about 860 rules that would have to be regenerated and kept in step with the ledger) and over redirecting in the proxy (the proxy would have to load the whole vault on every request).
- **A covered moment has no page.** `coveredBy: '<slug>'` on a seed row sends its address to the covering story, at the section that prints it in full. Four pairs are marked; the spec records which pairs were left as two stories and why. The field travels with the item (`ContentItem.coveredBy`, schema fingerprint 9), so the reader is free to use it later; today only the pages do.
- **410 comes from the proxy.** A page cannot set an arbitrary status. `apps/web/proxy.ts` rewrites the response for a withdrawn name to 410 while the route renders the "no longer here" page with its date, reason and era link. The proxy reads the names from `apps/web/lib/longlive/story-ledger.generated.ts`, a second output of `sync:content` (gitignored, kept out of content auto-merge like the vault file). The ledger has no withdrawn story yet; the path was proved on a production build with entries that were not committed.
- **The share button shares the story page; a `?item=` link still opens the reader.** `buildShareUrl` returns `/story/<slug>` for a curated moment, on the website and in the app. Nothing redirects from `?item=` (2026-12-12): its preview keeps `/` as canonical and now names the moment by slug in `og:url` and the card address. A covered moment is shared by its own address, which lands on its section of the covering page.
- **The indexing floor is in code, not in a list.** A story with a source and 250 characters of summary plus body is indexable; 12 are below it today and are served `noindex, follow` and left out of the sitemap, and the suite prints the count on every run.
- **`new-on-site.mjs` writes the slug but not yet the story link into `deepLink`.** The drafters and `validate:social` accept `?item=` links only; switching what they link to changes a posting gate, which belongs to the social desk. The feed carries the story address beside it as `storyLink`, unused.
- **A sub-confirmed story is labelled wherever its headline is printed (review round 2).** The 2026-07-19 rule covered the reader's card and detail view. A page adds places that are read without the page: a result list, a shared link, structured data, a list row on another page. So the short qualifier ("Unconfirmed: ", "Debunked: ") goes first in the `<title>`, `og:title`, `twitter:title`, the JSON-LD `headline` and breadcrumb; the full label ("Reported — not confirmed.") goes first in the descriptions, where truncation cannot drop it; the `Qualifier` chip sits beside the headline in the era list, the previous and next cards and "Keep reading". **Such a story is shared as the card, never as its photo**: a photo passes for proof, and the card carries the label as a stamp. The `?item=` preview of the same moment is labelled the same way. One module holds the words (`packages/experience/src/confidence-copy.ts`); `labels.test.tsx` walks every such story and every place. Not changed: the share sheet's own text (it already appends "[reported — not confirmed]"), and the preview of a live news item (`?item=<uuid>`), which has its own status vocabulary and no label in its preview yet.
- **A debunked rumour is dimmed to 0.85, not 0.75.** The old value put its soft text below 4.5:1 on the reputation, folklore and TTPD themes, in the reader as well as on the new pages.

**Why.** The owner's 2026-12-12 go-ahead: every era and every story gets its own indexable, shareable page. **Not checked:** the Vercel plan's function allowance (spec §7). A crawler fetching every page daily adds about 25,000 invocations a month.

## 2026-12-13 — Stories and carousels choose themselves, and one workflow opens all planner drafts

**Decision (Claude, reversible; carries out the owner's social growth decision of the same date).** `social-format-planner.yml` chooses a daily story and a weekly carousel without a language model, and opens one draft PR per piece, also for the reels of the reel planner. At most 4 reels, 1 carousel and 5 stories a week. It is off, and opens nothing before the owner accepts the plan in `docs/social/reels.md`.

**Why one PR per piece, opened the day before.** One refused piece must not hold back another. Opened earlier, the daily clean-up would close a draft before its approval time is over; later, the owner has less than a day.

**Why not a question on every empty day.** A first version did that: 40 of 51 stories were nearly the same question. Now at most two a week, and an empty day stays empty.

**Why no ledger.** The names of the draft branches, also of closed PRs, already say what was made and refused. A list on `main` would need a PR of its own every day.

## 2026-12-13 — A piece the planner made needs no self-critique, but always the judge

**Decision (Claude, reversible; not the owner's).** A reel, a carousel or a daily story may come without Tree's self-critique if it says openly that a script made it: `madeBy: "planner"`. Then the record of the independent judge, on exactly this content and with every score at the bar, is required in the draft check on the way to an approval, for every stamp (Tree's and the owner's), for the merge and for the post. A missing `SOCIAL_JUDGE_KEY` refuses it too.

**Why.** The critique asks the drafter to score its own work. A script has no opinion, so the scores would be invented, and an invented score is worse than none. The judge reads the piece either way.

**How it holds.** `scripts/social/lib/made-by.mjs`. The judge's signature is checked where a stamp is written, so `social-approval-poll.yml` now gets the judge's key as well. The approval signs the field and the judge's record, and every later reader of an approval asks for the record again. A planner's piece that carries scores of its own is refused. **Photos do not change:** the critique rule stays, and a photo with the field is refused.

## 2026-12-13 — TikTok becomes a channel: policy and crisis stop for @long.live.taylor2

**Decision.** TikTok is an outlet for our finished videos (owner, 2026-12-13: he created and connected the account for this). This is the entry `docs/agents/tree.md` invariant 7 requires before a channel may be used. The rules below and the way we connect are Claude's, reversible. The code is `scripts/social/lib/platforms-tiktok.mjs`; nothing calls it yet, and Tree still plans no TikTok (invariant 5) until the poster step lands.

**Channel policy.**
- **What goes there:** our own rendered videos only, under the same guardrails, judge and signed approval as every other post. Original music from our own code, no trending sounds. The owner picks the first video.
- **How:** Zernio's official connection, one video per call, public at once. The code posts only to the exact username `long.live.taylor2` with that name in its TikTok address too, and refuses on any doubt, because the same Zernio workspace holds another brand.
- **How many:** Zernio's ceiling is 15 videos in 24 hours. Past it the service would publish the extra video later by itself, so the code counts and refuses. Our own daily number is set with the poster step.
- **Labelled "Promotional content" (`brand_organic`).** TikTok requires disclosure of content that promotes your own brand, and these videos show off our site. `none` is for a video that does not.
- **Comments and messages:** the owner answers them in the TikTok app. No agent replies (invariant 11). Comments are on, as are duets and stitches. The reply notifier does not read TikTok yet, so until it does nobody is told about a new comment.

**Crisis stop.**
- **`SOCIAL_FREEZE` stops it**, like every other outlet: the connector refuses a real post while it is set. Any agent may set it; only the owner lifts it. It checks at the start and again right before the post. The workflow that posts must pass the variable to the step, and a live read of it (`isFrozen`) to catch a freeze set during the upload.
- **A video that is already public can only be deleted in the TikTok app**, by the owner. Zernio has no call for it on TikTok. A post Zernio still holds is deleted in Zernio's dashboard.
- **When it is unclear whether a video went out, nothing is sent again** until someone has looked at the profile.

**Why.** Short video is what platforms show to people who do not follow us yet. **Alternatives considered:** TikTok's own API (needs an app audit; until then posts are private); posting by hand (the plan is automated); label `none` (no label, but not accurate, and TikTok may remove or restrict undisclosed promotion). **Known limit:** the code uses Zernio's API v1, which gets fixes until 2027-03-07. **Reversal:** remove the key from the `social` environment; nothing else depends on it.

---

## 2026-12-12 — The homepage "Updated" line counts curated moments by the day they went live

**Decision (owner asked for it, reversible).** "Updated N ago · N new this week" now covers both lanes: live items and the current era's curated moments. A moment carries `publishedOn` (YYYY-MM-DD, UTC), the day it went live, and counts by that date, never by its event date.
- **A backfilled old story never counts.** A moment whose event is more than 30 days older than its `publishedOn` moves neither the "Updated" label nor the count.
- **One story counts once.** A live item that shares a source link with a counted moment is not counted again.
- **No time is invented.** The date has no hour, so a curated update reads "today", "yesterday" or "N days ago".
- **Enforced.** `validate:content` requires `publishedOn` on any moment whose event is dated 2026-12-16 or later, and rejects a future date or one before the event. Moments from December 1 on were stamped from the commit that first put them on `main`.

**Why.** The line read only the live feed. On 12 December it said "Updated 4 days ago · 2 new this week" although five curated moments had gone live in the previous three days. Nothing on a moment recorded when it was published.

**Alternatives.** Read git history at build time (Vercel's clone is shallow). Use the event date (undercounts a story written up late, and gives no publish time). Use the build stamp (any code deploy would read as news).

**Reversal.** Revert the commit; the field is optional everywhere.

---

## 2026-12-12 — Marjorie may greenlight her own small build tickets (#7505)

**Decision (owner, option A).** A ticket filed by her weekly review or daily brief, sized small or medium, inside the build desk's bounds, with no spending, new account or data deletion, and undone by a `git revert`, needs no owner `Plan approved`. Any owner comment on it stops it.

**Mechanism (Claude, reversible).** A plain job in those two workflows posts `marjorie-approved`. Kevin and Austin run `greenlight.mjs verify`, which accepts the comment only if it was posted while that job was running and re-checks the ticket, its text and the owner's comments. After an Austin run, `greenlight-check` looks at open PRs for greenlit tickets and holds one that broke the desk's bounds, that the owner objected to, or that it could not check. It has no right to merge. If GitHub refuses to let it turn auto-merge off, it closes the PR instead. The three merge sweeps now name the `hold` label as a stop.

**Bounds.** `docs/agents/austin.md` Scope items 4 and 5, through the existing `isAustinAllowedPath`, narrowed to `apps/web` and `packages` as approved (no docs). Tickets from site submissions do not qualify. New pages pass, API routes do not. A ticket that already names over 5 files or 150 lines is not greenlit, because the desk may not build it.

**Not covered.** Any agent with a merge token can already merge. An agent on the owner's account looks like the owner. The Discord approval relay can be forged. A PR that merges before the check runs is not caught, and an objection made after the check waits for the next Austin run. None of this changes how other PRs merge.

**Alternatives.** One job that decides every build-desk merge was built and rejected in review: it refused every real Austin PR and merged other tickets' PRs unchecked.

**Reversal.** Revert the PR; tickets wait for the owner again.

---

## 2026-12-12 — One failing source never fails a news cycle (replaces the 2026-11-10 and 2026-12-02 escalation rules)

**Decision (owner asked for it, reversible).** In `ingest-stage.ts` a single source that fails is a warning, whatever the failure (404, 403, 429, 5xx, timeout, reset, unreadable body) and however long it lasts. A cycle goes red for: more than half of the sources failing in that run (unchanged), a `SourceSetupError` (a source row with no URL or query, a source type with no adapter, our own database), or a fault in a later stage.

**Why.** The old rules failed the run at 3 failures in a row with no success in 3 hours, and again after 48 hours without a success, until a source had been down 14 days. One dead press feed therefore kept `news-worker` red from 21 November to 1 December. The 2 December fixes retired that feed and covered sources down for 14 days; any other feed would still have cost up to 14 red days. An unreadable body never degraded at all, and neither did any status from the Reddit, Tumblr, GNews or site-watch adapters, whose messages the classifier did not recognise.

**A dead source stays visible.** A source with no success in over 48 hours logs a `source-dead:` warning and is named, with its days down, in the cycle stats (`deadSources`). Status page check N5 is yellow and lists it for as long as it is down, and turns red after 7 days like any standing yellow. Bluesky refusals and Reddit 429s used to be recorded as a successful empty poll; they now count as failures.

**A hung source costs itself only.** The fetch-based adapters time out after 15 seconds, and any one source is cut off after 3 minutes. An RSS request's socket is closed half a second after its 10 second timeout: the parser's own timeout left it open, which kept the finished worker process alive.

**A bad item costs itself only.** Items are read one by one. One that cannot be read or stored (no usable id, link or title, or an id too long for the index) is dropped, logged as `source-items-dropped` and counted in the cycle stats (`itemsMalformed`); a source whose items are all unusable counts as failed. Every database write has NUL bytes and half-cut emoji removed, because Postgres refuses the whole batch over one. A refused database write still turns the run red. The site watch saves a page's new hash only after its item is stored.

**Alternatives.** Shorten the 14-day bar (still red for days with nothing to fix). Disable a source automatically (it would disappear from view and need a hand to bring it back).

**Reversal.** Revert the commit.

---

## 2026-12-12 — Findable pages: `/era/<eraId>` and `/story/<slug>`, live news gets no indexable page (#7225, #6306)

**Decision (Claude, under the owner's 2026-12-12 go-ahead to build findable pages; reversible in code, expensive to reverse once the URLs are indexed and shared).** Every era gets a server-rendered page at `/era/<eraId>` and, in the next slice, every curated moment gets one at `/story/<slug>`. Spec: `docs/specs/2026-12-12-findable-pages.md`.

- **Eras: `/era/<eraId>`,** the existing `EraId`. Not `/eras/`: `apps/web/public/eras/` already serves the era artwork from that folder.
- **Stories: `/story/<slug>`, flat, keyed on the seed `slug`.** Not the item id: the id is `vault-<eraId>-<slugify(title)>` (`scripts/lib/moment-ids.mjs`), so it changes when a headline is edited. Not nested under the era: an item's era follows its real-world date (2026-08-25) and can be corrected. 408 of 833 moments have no slug today. The story work backfills one per seed row from a reviewed list (whole words, no trailing hyphen; `slugify` and the ids are not changed) and migrates, in the same PR, everything keyed on `slug ?? title` (the sourcing and rumour-redline exemption lists, tidewatch item keys, content-engine fingerprints). A new moment without a slug is never a build failure: it gets a derived one, and the daily vault run writes it into the seed.
- **A published story URL never silently 404s.** CI compares every PR's slugs with `main`: a slug that was live must stay live, become an alias (308) or be marked gone (410), in a ledger edited in that same PR. A retired slug is never reused.
- **Every pre-backfill id is a permanent alias,** for `?item=` and for `/story/`, so a headline edit no longer breaks a saved link.
- **Two write-ups of one event get one page.** A moment can be marked as covered by another; its address redirects there and the covering page prints it in full. Nothing is deleted from the vault.
- **Live news items get no `/story/` page, no sitemap entry and no canonical.** They expire within 90 days, merge, get promoted or are retracted. A live story becomes findable when it is promoted into the vault. `?item=<uuid>` keeps working while the item is live.
- **`?item=` and `?era=` links are unchanged.** Nothing redirects; they keep `/` as canonical. The new pages link into them.
- **Rendering stays per-request.** The nonce CSP (2026-09-02) rules out static HTML, and that decision is not reopened. Pages read baked seed data only: no database, network or model call.
- **Sitemap `lastmod` is stated only where true.** `/` keeps the content build stamp. Era pages and the static pages carry none (this removes the deploy-time stamp `/desk` and `/support` carried). Story pages state a date only when the moment records the day it went live (`publishedOn`).
- **The homepage gains one footer row of links to the era pages,** on the era stream only. The landing page design (2026-08-25) is otherwise untouched; the row is how a crawler gets from `/` to the era pages, since the era grid is buttons.

**Why.** The whole site was one indexable URL; search and social had nothing specific to point at (`sitemap.xml` listed 3 URLs; about 26 visitors a week).

**Alternatives considered.** `/eras/<era>` and `/moments/<slug>` (#6306's sketch): the folder clash above, and "moment" is our internal word. Story URLs on the item id: breaks on every headline edit. Indexable pages for live items: every one would die within 90 days. Static generation: needs a CSP without a nonce. Redirecting `?item=`/`?era=` to the new pages: changes what already-shared links, notifications and posts open.

**Reversal.** Revert the PRs. Once pages are indexed, removing a URL shape needs redirects from the old paths.

---

## 2026-12-12 — Side projects paused until there is an audience

**Decision (owner, in chat 2026-12-12).** Pause the merch side lanes, `merch-awin-sync`, Tidewatch's shadow report, the community scans and reply lanes, and over-the-air mobile releases on push. Keep `merch-official-sync`, the Tidewatch collector, `community-inbox`, `community-mailer` and manual mobile releases. The lanes, their switches, the reason and what each needs before resuming are in `docs/AUTOMATION.md` "Paused lanes".

**Mechanism (Claude, reversible).** One repo variable per group, read by the workflow's own job (`if: vars.<SWITCH> == 'true'`), so unset means paused and every way of starting a lane is covered in one place. Every switch was unset on 2026-12-12 except `COMMUNITY_CRAWL_ENABLED`, which was `true` and was set to `false` at 01:43Z on 2026-12-13 (`docs/ops/switch-ledger.md`). `AWARENESS_LANE_ENABLED` used to mean "on when unset"; it now means "paused when unset". `scripts/ops/lane-pause.mjs` reads the switch back from the workflow file for the home clock and the watchdog. A switch the reader was not given counts as running, so a wiring mistake keeps alerts instead of hiding them.

**Official store sync.** A run that only re-confirmed the catalog no longer opens a PR. The `verifiedAt` stamps are still refreshed once they are 2 days old, because `merchProductJsonLd` stops publishing a product's price and stock at 7 days: 2 days, plus up to 12 hours to the next run, plus the 3 days an open sync PR can block a new one, leaves about a day and a half to merge. So a timestamp-only PR can still appear, at most once every 2 days, and only when nothing real changed in between.

**Tidewatch.** The paused report was the only alarm on the collector, so the watchdog now checks on every trigger that a collector run started in the last 2 hours and that fewer than 3 failed in 6 hours (`scripts/watchdog/tidewatch-check.mjs`).

**Parity.** `parity-gate` is a required check, so the workflow still runs and reports on every PR. Its path filter no longer counts web pages, API routes and social images the app does not render; web components and libraries still count, because the parity baselines are the only visual check on the shared reader.

**Why.** About 26 visitors a week. These lanes ran green with no visible output and hid the ones that matter.

**Alternatives.** Deleting the crons (several edits to resume, and it does not cover the clock or `workflow_run`); disabling workflows in the GitHub UI (no record in the repo).

**Reversal.** `node scripts/ops/set-switch.mjs <SWITCH> true --reason "..."`.

---

## 2026-12-12 — Story names: no era in a slug, CI holds every published id, a stamper so nobody has to remember

**Decision (Claude, reversible in code; the slugs themselves become expensive to change once story pages are indexed).** Slice 2a of findable pages (spec `docs/specs/2026-12-12-findable-pages.md` §3 and §4.3). It refines the "Findable pages" entry of the same day; where they differ, this one stands.

- **A slug is the headline's own words, with no era prefix.** The first dry run prefixed the era id and about one slug in eight then named the wrong album (`evermore-fearless-taylors-version…`), because a moment is filed by date, not by subject. 408 moments got a slug by this rule; 26 were then rewritten by hand. The 181 authored `showgirl-…` slugs stay.
- **`check:story-urls` holds ids as well as slugs.** Review found that saving the 833 ids of one day was not enough: ids are built from headlines and go on being published until the link writers switch in 2b, so a later moment, shared and then retitled, would lose its link. The check now requires every id and slug on the base commit to still open its story. Chosen over moving the link writers to slugs now, because ids also sit in posted captions, the On This Day pool and `relatedIds`, which no link writer reaches, and because a rule about the base commit needs no list and cannot lapse if 2b slips.
- **Names are reserved.** A slug may not be a video slug (the reader tries videos after moments), another moment's id (ids are looked up first) or a retired name; a live id may not equal a retired name that leads elsewhere.
- **A stamper writes what a person would have to remember.** `scripts/stamp-moments.mjs` runs in the Vault Run publish job: a slug for a new row, a ledger alias for an id a headline edit left behind. It also writes `publishedOn` (today, UTC) on a new row that lacks one, so the publish-day rule above no longer rests on a prompt line. It skips eras claimed in `.github/content-ownership.json`. A missing slug is a warning; a failed stamp is a warning; only a broken published name fails a build.
- **Stored keys do not move.** Tidewatch's `watch_item.item_key` and the content engine's item key (issue fingerprints, photo markers, the review ledger) keep their old values for the 408 through one frozen map, `scripts/lib/moment-legacy-keys.mjs`, which follows a renamed slug back through the ledger. `scripts/story-names.test.ts` proves it against a snapshot taken on main.
- **Nothing is keyed on a headline any more.** An exemption (sourcing, rumour redlines, media) applies only to the slug a row carries itself, and the frozen keys likewise. A new row with no slug yet is judged on its own, because the slug the rule would give its headline can equal an older story's.
- **`gone` withdraws a story, never one name of a live one.** The check refuses a `gone` entry while another name of the same story still opens it.
- **`ContentItem.aliases`** carries retired names to the reader, so `?item=<old name>` opens the story on web and in the app. Schema fingerprint 8 (the publish-day change above took 7).

**Alternatives.** The era prefix (above). Moving the link writers in 2a (above). Deriving the id from the slug, which would cure headline edits at the root but is a migration of every id consumer. A server redirect for retired names instead of `aliases` on the item: it would not reach in-app navigation or the app.

**Reversal.** Until story pages ship, any slug can still be changed: edit it and run `npm run stamp:moments`, which keeps the old one as an alias. A story that had a slug before this change (425 of the 833) takes new tidewatch and content-engine keys when renamed, as before; the other 408 keep theirs. To remove the mechanism, revert the PR but keep `moment-legacy-keys.mjs` in use, or 408 tidewatch and content-engine keys move.

---

## 2026-12-12 — The Vault Run reads live items from the public feed and starts from the home clock

**Decision (Claude, reversible).**
- **Promotion reads the public feed.** Content Shift's first queue source is now `scripts/vault/current-tier-candidates.mjs`, which reads `/vault/live/tloas`. The charter's bar is unchanged (reported or confirmed, official or established source, heat 0.5 or more).
- **The repo records what was dealt with.** Every item the run promotes, finds already covered or rejects gets a line in `supabase/seed/live-items-reviewed.txt` and is never offered again. A link the vault already cites does not hide an item, because one article often carries several stories; it is shown with the closest moments instead. The rest rotate, so each one comes up. The run cannot set `promoted_to`, which needs a database write, so a promoted story's live card stays up until it expires.
- **The home clock starts the run** at the first tick at or after 16:07 UTC. GitHub's cron stays as the backup.
- **One run a day.** A day runs from 16:07 to 16:07 UTC, and every start belongs to the day it was created in. The `guard` job (`scripts/vault/run-guard.mjs`) skips a clock or cron start when a run already finished that day, so the late cron doubles as one retry. A run started by a person always goes ahead.
- **A run's colour does not say whether the day was done.** The publish job's `vault-day-done` step does: it succeeds when this run's agents pushed commits that reached a pull request, or when both agent sessions finished, even with nothing to publish. A gate failure afterwards does not undo it. An agent that was paused, failed or cut off by a usage cap has not finished; a capped session stays green, so `session-outcome.mjs` reports it as `limited` through the template's `session` output.
- **An unreadable run history skips the start.** A second paid run is the costlier mistake, and the other starter comes later in the day.
- **The cadence watchdog has two signals.** A day that no run finished, judged 22 hours in, and a red run, even when its day was done. It ignores starts the guard turned away.

**Why.** The run had no database access, so it reported "current-tier unavailable" nearly every day and live items never reached the vault. GitHub started the cron a median 7 hours late, some days after midnight UTC.

**Alternatives.** Give the run a database key (a new secret, refused). Remove the cron, as the daily draft did (loses the backup when the clock is down). Keep both without a guard, as the daily draft first did (two paid agent sessions a day, and the publish job drops a second run's work when the first PR already merged).

**Reversal.** Remove the clock row and the `guard` job; the cron runs as before.

---

## 2026-12-12 — Official videos reach the live story about the same event

**Decision (Claude, reversible).** Three changes, none of which publishes anything new.

1. The Hollywood Reporter's YouTube channel joins the embed allowlist and the worker's video sources (tier `established`, title-scoped). It hosts the Women in Entertainment gala and posted Taylor's award speech in full. It is marked `discovery: false`, so appearance discovery does not file an intake issue for each of its uploads.
2. `#TaylorSwift` in a title counts as naming her, wherever a title check already accepted "Taylor Swift".
3. When a story that is only a video is held, the embed pass offers the video to one live item about the same event (`apps/worker/src/extract/video-offer.ts`). The title must open with Taylor as its subject, the dates must be at most 2 days apart, a distinctive word must be shared, and Opus must answer "certain". Anything else attaches nothing. Every late video now needs the same kind of title or Taylor's own channel, including one that joined the item's own story.

**Why.** The late-video pass checked 0 videos in 231 runs from 4 to 12 December. That was not a fault: it only looks at a live item's own story or one merged into it, and every video in that period was a story of its own that was held, skipped or merged into a hidden item. A wrong video on a story is worse than none, so every rule leans towards no video.

**What the hashtag lets in.** In the last 15 uploads of all 15 channels on 2026-12-12 it added 4 titles, all on The Hollywood Reporter: two of Taylor speaking, and two of other people praising her (Joan Cusack, Mckenna Grace). The last two can become stories, which the importance gate judges as before, but cannot be attached to another story.

**Cost.** At most 3 Opus calls a cycle. In the period measured there were about 5 video stories in 10 days, so under 1 call a day.

**Alternatives.** Matching on shared words alone (no way to tell a reaction clip from the event); letting the same-event gate see video stories before they are held (it would merge roundups into live items).

**Reversal.** `NEWS_EMBED_PASS=off` stops the pass; disable the source row to stop the channel.

---

## 2026-12-12 — The status page sees a lost source group and a silent feed; the Republic Records feed is retired

**Decision (Claude, reversible).** The news worker publishes three more counts in its cycle stats (`apps/worker/src/pipeline/source-silence.ts`), and check N5 reads them.

- **Red:** no source in a key group (Google News, YouTube, press feeds) has worked for 24 hours, in 2 cycles in a row. Silent sources are left out, so an idle channel cannot hide an outage of the others. One failing source still never fails the cycle (the "One failing source" entry above).
- **Yellow, no time limit:** nothing in a whole group has had anything new for 3 cycles in a row, and at least one of its sources answered. If it lasts, the page's own rule turns it red after 7 days of yellow.
- **Yellow for 6 days, then only named:** a single feed answers but publishes nothing. Its newest item is older than 3 times the longest gap between its own listed items, and at least 10 days old (2 for the Google News search), or it lists no items. A feed that stopped for good must not keep the page yellow while its group still works. A feed already silent for 60 days is only named from the start.

**Republic Records retired.** Its site is now a shop whose News blog has no posts, and it offers no other feed. It is disabled the way the Universal feed was (`20261212110000_news_source_retire_republic.sql`).

**Why.** A feed that answers 200 counts as a success, so an empty or frozen feed looked healthy.

**Measured on the live feeds, 2026-12-12.** Besides Republic Records, one of the other 23 is flagged: the American Music Awards channel (199 days; it uploads in one burst around the show). Billboard's tag feed (40 days) is not flagged, because it has had gaps of up to 114 days: the rule cannot see a feed that was always thin.

**Alternatives.** A fixed number of days for every feed (wrong for either the daily shows or the tag feeds); a yearly calendar of shows (upkeep).

**Reversal.** Revert the PR; thresholds are the `N5_*` constants in `scripts/ops/pipeline-health/thresholds.mjs`. To bring the Republic feed back, set `is_enabled` on its row; the migration never resets it.

---

## 2026-12-12 — A story matched to a held item gets its own chance, on its own evidence

**Amends** 2026-12-02 "News worker: a merge can no longer publish an item held for significance, a cap or a retire", point "A held item still absorbs new stories about its event". The rest of that entry stands, #7350 included: a merge can still release an item held by the copy-quality gate, and one held by the writing judge when the rewrite passes. With this change the second case only happens when the recovery is off, because a story matched to such an item no longer merges into it.

**Decision (Claude, reversible).** When the same-event gate matches a new story to an item held for importance (`not_notable:*`) or wording (`writing_quality:*`), the story does not merge (`apps/worker/src/extract/held-recovery.ts`).

- **Own evidence only.** The story is judged, written and dated from its own facts and sources. Nothing from the held item reaches the judge, the writer or the card, so the bar is the same as for any new story.
- **It publishes:** the held item points at it (`merged_into`). **It does not:** the held item keeps its text, facts and reason, so no later merge can release it. A story stopped by the importance gate, the daily cap or the writing gate stores no second row. A finished draft stopped at the final write (picture, copy-quality or redline check) is stored as its own held row, like any new story.
- **Refused without asking the judge:** redline text in the held item (the stored reason can hide it behind an importance hold), or in the new story's headline, tags, entities or facts. Its extracted summary and body are not screened here, because the writer replaces them; the final text is screened when the row is written, as for any story; either report dated over 3 days ago; another hidden item about the event that was retracted, retired, capped or stopped by a redline.
- **Something already covers it** (a visible item, one only waiting for a picture, or a vault moment or video): that match wins, so there is no second post.
- **At most 2 model rejections per event** (tier 3), the held item's own included, counted on the stored row (`significance_verdict.recoveries`) and carried to the row that replaces it. After the second, no later report about that event is judged. Rule holds do not count, and neither does a pass, so a story that passes and is then stopped by the writing gate, the cap or an outage leaves the event open.
- **Wording holds keep main's repeated release attempts, with three limits.** Every later report gets a try until one publishes, but on its own evidence: it must pass the importance gate (two rejections close the event), the event must be at most 3 days old, and the tier 2 daily cap applies, because the story is a new row. A merge on main checked none of the three.
- **On a full day** a tier 2 story is judged, then not published, and is not retried the next day. Only another report of the event can publish it, within the 3 days. Tier 1 has no cap.
- **Bounded per story.** One report is judged once, and once more if its headline is corrected. If the judge or writer is unavailable, or an error is thrown after the judgement, it is tried at most 3 times (`v2_attempts`).

It needs `NEWS_WRITER_V2=on` and `NEWS_SIGNIFICANCE=on`.

**Headline retry.** A draft held only for its headline gets one more try in the same cycle (`headline-retry.ts`), with the judge's reason. A corrected headline must first pass the importance gate again. An error keeps the first result, so the story is always settled and cannot loop.

**Why.** Variety's report that Taylor introduced Randy Newman at his lifetime achievement award merged into a held item about her dress that night, and was never shown. From 4 to 12 December, 25 stories merged into hidden items.

**First two versions rejected in review.** The first judged the two stories' combined evidence. That carried redline text and gossip sources from hidden items onto the page, and let a later merge release a story the judge had just refused. The second limited all judgements to 2 per event, passes included, so a wording hold could be shut out for good after one failed draft, one writer outage or a full day.

**Measured (read-only replay of 23 of those 25, 2026-12-12, three judge draws and three writing draws each).** Two would publish: the Newman award (writing passed 2 of 3) and the Golden Globe nomination (3 of 3, one on the headline retry), 7 hours before it was in fact released. The Carly Simon tribute is tier 2 on its own evidence every time, but one of its facts is about Carly Simon's health, so the redline screen stops it. One report of Newman's song about Taylor was tier 2 in 1 draw of 3 and failed the writing gate every time.

**Cost.** About 3 matches a day, each with 1 or 2 duplicate checks (Haiku) and at most 1 importance judgement (Opus); about half reach the judge (12 of the 22 judged in the replay), since the rules stop most outfit and sighting stories first. Headline holds numbered at most 5 in 9 days, so under 1 retry a day at 2 to 4 Opus calls.

**Alternatives.** Combined evidence (above); publishing the held item on a strong merge (its text was written for the weaker story); never matching against held items (two open rows for one event).

**Reversal.** Revert the PR. `NEWS_SIGNIFICANCE=off` also stops it, with the importance gate.

---

## 2026-12-12 — Each fact of a news story passes the redline screen before it is stored

**Why.** The live feed serves every stored fact of a visible item. The worker screened the headline, lead, body, tags and entities, but not the facts, so a fact the writer left out of the text could still be public.

**Decision (Claude, reversible).**

- **At extraction** (`apps/worker/src/extract/fact-redline.ts`, called by `haiku-client.ts`, so the worker and the backfill both use it): each fact goes through `screenTopic`. A hit drops that fact only, before the judge and the writer see it.
- **The story is held** when its headline or lead rests on a dropped fact, meaning no remaining fact shares more words with that text. A tie counts as resting on it. The outcome is `skipped: redline`, and no row is written.
- **Merges** drop an older stored fact that hits.
- **Last check:** `writeCurrentItem` and the merge screen the facts with the copy. A row with a fact that hits is held as `redline_failed`; a merge rewrite with one is discarded. The pass that finds a missing picture later, and a merge that only supplies one, check the stored facts too.

The rules are unchanged and shared with Clownbot, whose questions need the broad wording. So there are false alarms. Two ordinary phrases are reworded before a fact is screened, and the rest of the fact still meets every rule: revealing a track list, title or date; and being voted Album of the Year or best something. A dismissed lawsuit is not one of them: every rewording tried also let "dismissed the tax evasion lawsuit" through, so such a fact is dropped. The headline, lead and body keep the broad rules.

**Measured 2026-12-12 (read-only).**

| Facts | Hits | Which |
|---|---|---|
| 461 on the 51 live items | 0 | none |
| 154 from 36 stories of 4 to 12 December | 1 | health, `\bdiagnos`: Carly Simon spoke about her Parkinson's diagnosis. The fact is dropped, the story stands |
| 189 from 46 calibration stories | 1 | location, `\bprivate jet\b`: Nelly said Taylor offered him money, a private jet and a suite. It is the story's main fact, so the story is held |

Both hits are false alarms. The second costs a whole story.

**Alternatives.** Hold the whole story on any hit (loses the Carly Simon tribute). Use the narrower `screenTopicOutput` rules, for all categories (they miss IVF and cheating claims) or for all but body, health, sexuality, relationship and family (they miss "Taylor Swift was sued", "accused of fraud" and a revealing outfit, and still stop "was voted Album of the Year"). Hide facts when the feed is read (the writer would still see them).

**Reversal.** Revert the PR. No stored row was changed.

---

## 2026-12-12 — Status check N1 is red when news is broken, not when it is quiet

**Why.** N1 was red whenever the newest live item was over 60 hours old. Only important news is published, so quiet spells are normal: in November the worker checked at least 22 stories in any 48 hours and published two in eleven days.

**Decision (coordinator's rule, reversible).** N1 also reads the worker's cycle statistics.

- **Red:** the feed is empty, or the newest item is over 60 hours old and the worker checked fewer than 5 stories in 48 hours.
- **Yellow:** over 60 hours old and 3 or more important stories were found but not published since it, or no new item for 7 days. The usual 7-day rule then makes it red.
- **Green:** otherwise. The line says "quiet" only when no important story was blocked; with 1 or 2 it states the count.
- **Numbers unreadable:** the old age rule (yellow over 30 hours, red over 60), and the line says so.

"Not published" is `tierCounts[1] + tierCounts[2] + significanceDeferred` from one hour after the newest item. It shows a dead judge, a dead writer, a writing check that fails everything, and a public feed that is stale. A deferred story counts again on each retry, up to three times.

"Checked" is `skipped + v2Held + dedupeMerged + dedupeDiscarded`. `newStories` is not used, because it counts stories before anyone judges them. `extracted` is not used, because it includes fan-signal records.

**Replay, hourly, 19 November to 13 December (statistics from the logs of 668 worker runs).**

- **21 November to 1 December: the new N1 is never red.** It is yellow from 23 to 25 November and green otherwise. The yellow is approximate: some items published on 19 to 21 November carry a later date in today's feed, so the replay counts them as not published. Every run in that window was marked failed, but every one finished its cycle first; one dead press feed set the exit code. The worker checked at least 22 stories in any 48 hours, and items went live on 25 and 30 November. News was quiet, not stopped. The old N1 was red for part of it.
- **N4 is the check for that failure:** it is red from 21 November 01:00 UTC, about two hours after the first failed run.
- **If the worker had really stopped** on 21 November at 00:00, N1 would be red 48 hours later, and N4 after 5 hours.

**On 13 December it is yellow:** four stories passed the importance check after the newest item (8 December), and the writing check held all four.

**Also fixed.** N6 counted fan-signal records as published items, which could hide its own "none published" warning. The worker now reports `itemsPublished`; older cycles fall back to `extracted`.

**Limits.** Item ages come from today's feed, so an item edited later or since removed shows as older or missing. An edit or merge into a visible card moves the newest item forward and restarts the count.

**Reversal.** Revert the PR.

---

## 2026-12-12 — The vault drops gossip outlets: no refused outlet as a row link, source, rumour or photo credit

**Why.** The entry below left curated vault content untouched. The owner's rule is that a gossip tabloid is never a source, and on 2026-12-12 the vault broke it in three places: 43 stories cited a refused outlet (13 as the story's own link), 14 rumour entries rested on one, and 26 photo credits named one.

**Decision (Claude, reversible; applies the owner's rule).**

- **The gate.** `npm run validate:content` fails when a seed row uses an outlet on `packages/shared/src/refused-outlets.ts` as its `sourceUrl`, as a source (`url`, `outlet` or `publisher`), in a rumour (`reportedBy`, `url`, `claim`, `note`, or its resolution), or in a photo credit. `scripts/lib/refused-outlet-gate.mjs` imports the shared list and holds no names of its own. A copy carried by Yahoo or AOL counts when its label names the outlet ("Us Weekly (via AOL)").
- **Stories.** 41 stories lost the citation. Every detail that only the tabloid carried went with it. Where the tabloid was the story's own link, the link now points at a page read on 2026-12-12.
- **Withdrawn.** Two private-life stories had nothing established behind them: the Watch Hill tent weekend and the Yellowstone Club Fourth of July. Both rows are deleted and their slugs and old ids are in the ledger's `gone` list (`supabase/seed/story-ledger.mjs`).
- **Rumours.** 12 entries are removed because no established outlet reported the claim independently; a site repeating the tabloid's report does not count. One is kept, re-sourced to The Irish Times (Paul McCartney at the reception). One more went with a withdrawn story.
- **Photo credits.** *Superseded 2026-12-13: the owner had these photos replaced; see "Photos from refused gossip outlets are replaced".* The 26 credits stay: what to do with each photo is the owner's call. They are listed in `REFUSED_CREDIT_LEGACY` (20 lines), which can only shrink, and a new credit of that kind fails the build.

**Where the line is.** Only the shared list is enforced. New York Post, Reality Tea, Just Jared and Deuxmoi are not on it, and stories citing them are unchanged. The gate does not read a story's title, summary or body text, and it does not look at where a photo is hosted (27 photos are served from a refused outlet's site).

**Links by another road (added in review, same day).** The shared list now reads three more kinds of link as the outlet's own, for the seed gate and for the news worker alike: a copy kept by an archive or cache whose address names the page (`web.archive.org/web/.../https://www.tmz.com/...`, archive.ph and its sister sites, Google's cache), a link written without `https://`, and Page Six under the New York Post's address (`nypost.com/pagesix/`; the rest of the Post is unchanged). An archive's short link (`archive.ph/AbCdE`) names no page and cannot be read. "Mail on Sunday" joins the Daily Mail's names. "Radar" alone does not join Radar Online's: it would also refuse "Under the Radar", a music magazine.

**Lenses, Clownbot's lore and candidates (added 2026-12-13).** The gate now also reads every file in `supabase/seed/lenses`, `clownbot-lore` and `candidates`: any link, any exported text that names a refused outlet as a source, and the `// Sources:` comments `relationships.mjs` cites in. Two lore entries are withdrawn because only a refused outlet reported them (songwriting since the wedding, and the Broadway tip). Three candidate photos served from pagesix.com stay, listed in `REFUSED_PHOTO_LEGACY`, until the owner decides about such photos.

**Known limits.** A refused outlet's article republished under Yahoo's or AOL's own name cannot be recognised by the gate; three such sources were found by reading the page and removed. Three headlines named a detail that went with the tabloid and were rewritten to what the remaining sources say (the SNL cameo, the watermarked invitations, the TS13 whispers); each story keeps its slug, and its old id was already an alias in the ledger, so every old link still opens. Five other stories named a refused outlet in their text: four no longer do, and the fifth (the Elizabeth Taylor song, which says a detail traces to Daily Mail reporting) waits on the owner.

**Reversal.** Revert the PR. To bring a withdrawn story back, restore its row and its alias and remove its two `gone` lines in the same change.

---

## 2026-12-12 — Gossip outlets are never a news source: one refused list, applied when loading and when serving

**Why.** The owner's rule is no gossip-site sourcing. The code only kept those outlets out of the `established` list, so they still counted as unverified sources: they could be one of the two hosts that clear the floor, their text reached the writer, and merges added them to the card. On 2026-12-12 three live items credited Page Six or Us Weekly.

**Decision (Claude, reversible; applies the owner's rule).** `packages/shared/src/refused-outlets.ts` is the one list, by host and by full name: Page Six, TMZ, Daily Mail, Us Weekly, Radar Online, In Touch Weekly, OK! Magazine, Hollywood Life. These are the gossip names already in the 2026-12-02 refusals or in `significance-rules.ts`.

- **Loading a story** (before the floor, extraction and merging): their articles, links and lead picture are dropped. A story only they carry is finished as `held: refused_outlets_only`, before any model call. It re-opens when its other sources clear the floor.
- **Repeated claims.** A fact is dropped when its claim or its attribution names a listed outlet, whatever the wording. The one exception is an outlet that is a party to a dispute, read from the words right next to its name: "sues the Daily Mail", "a cease and desist letter to TMZ", "the Daily Mail apologized". A dispute word elsewhere in the sentence does not count, so "TMZ obtained the court documents" is a credit. The story is held only when its headline credits one, or rests on a dropped fact, meaning no remaining fact shares as many words with it.
- **Coming back.** A story held this way is queued again for each new article by another outlet whose link is resolved, also when its sources had already cleared the floor.
- **News about them stays.** "Taylor sues the Daily Mail" is a dispute with the outlet, not a credit.
- **Grouping sources.** When a refused outlet and another carry the same article, the other one keeps the credit.
- **Serving** (`packages/core`): their credits and facts leave every live card with no data change. A card with no other source is not served.

**Where the line is.** Not refused, still unverified as before: Yahoo, AOL, E! News, InStyle, Cosmopolitan. The 2026-12-02 entry refused them the `established` tier, not a place on a card. Yahoo and AOL mostly carry other newsrooms' stories. New York Post, The Sun and The Mirror are not on the list either: no decision names them. Deuxmoi is left out because a 2026-07-09 ruling allows it when labelled. Curated vault content is untouched.

**Names.** Google News often gives only a publisher name. It must equal a full name on the list, ignoring case and punctuation, alone or followed by the site that carries it ("Us Weekly on MSN"). Google AMP links count as the publisher's. "In Touch" and "OK!" alone do not match, because other publishers and headlines use those words. The outlet at the end of a headline ("... - Daily Mail") is read only on a Google News link; any other link names its own publisher.

**Measured (51 live items, 2026-12-12).** Three cards lose credits (VMAs Video of the Year, the Saturday Night Live cameo, Travis Kelce on the wedding). None loses its last source, and all 51 pass the publish gate as before. The Saturday Night Live text also names Page Six; `scripts/news/batches/2026-12-12-refused-outlet-credit.json` removes that sentence when it is applied.

**Why credits are the default.** A list of crediting verbs ("told", "according to") was tried first and missed most ordinary wordings ("confirmed to Page Six", "TMZ obtained"). Exempting any sentence with a dispute word was also tried: it missed 9 of 22 credits written after the rule was fixed, and dropped 12 of 22 dispute sentences. The rule above missed 0 and dropped 7 on its first run; 5 of those 7 wordings were then added.

**Known limits.** A Page Six story republished on Yahoo under Yahoo's name cannot be recognised, unless a fact credits Page Six. A few dispute wordings are still read as a credit ("Swift wrote that TMZ had invaded her privacy"), and so are an outlet's statement about itself ("The Daily Mail said it will appeal") and a denial of its report ("Swift denied a Daily Mail report"). That fact is dropped, and the story is held when its headline is worded that way. In the other direction, a sentence that reports a dispute and also passes on the outlet's claim gets through ("Swift hits back at TMZ report she is engaged", "TMZ removed its post but says..."). So do names the list does not hold ("Page 6", "Radar") and, inside a claim, names without capitals ("page six").

**Reversal.** Revert the PR; stored rows were not changed.

---

## 2026-12-12 — One extra rewrite for a story held only for its writing

**Amends** the "Headline retry" point of 2026-12-12 "A story matched to a held item gets its own chance", and the "Known limit" of the fresh-draft checks entry of 2026-12-02 (a third writer call is now allowed, once).

**Decision (Claude, reversible).** A story held for any `writing_quality:*` reason gets one extra rewrite in the same cycle (`apps/worker/src/extract/writing-retry.ts`). It replaces the retry for a repeated headline. The correction of a headline the judge rejected stays, and uses the same single try.

- **Both kinds of fault are fed back.** A second draft stopped by a mechanical check is now also scored by the judge, for its reasons only: a good score cannot lift the hold. The writer gets its rejected draft, each fault in words, and what the first draft was sent back for.
- **Voice or repetition failed:** the writer is also told to cut background the story does not need.
- **Same gate, same judge, same thresholds.** If the extra draft fails, the first result stands and the story stays held.
- **Prompt.** The lead must still not state a reported or rumor fact as settled. The prompt no longer suggests "is said to have", which the draft check rejects.
- **Sentence splitter.** "E! News", "OK! Magazine" and "Jeopardy! Masters" are one name, not a sentence end. The fact screen's lead check uses the same splitter.
- **Copy that describes our material never publishes** ("a headline says", "a published report credits"): four more `process_text` patterns, which also block a rewrite.
- **Judge prompt.** A planned event told as done is an invented event, unless a fact or context item says it happened.
- **An error while scoring a held draft costs only the advice.** The story is still held, stored and finished.
- **Headline-only hold (`headline_only`).** When every fact only repeats a headline ("A headline reports that..."), no article was read. The story stops before the importance judge and the writer, at no Opus cost. It writes no row, so the event stays open: a later report is judged on its own, and the story itself is queued again when an article by another outlet joins it (`story-source-reopen.ts`, the same path as a story held for its refused outlets). Beside a real fact, the headline fact is dropped, unless the item's own headline rests on it: then the story is held too (the reviewer estimates 2 more in the replay). In a replay of the 474 stories since 1 December the first rule held 14, all with no readable article and one claim, and none of the 51 live items.
- **Log.** `news-worker: writing_hold` gives scores, reasons and a lead excerpt. The run logs are public, so when anything in the story trips the redline screen or rests on a refused outlet, only rule codes and scores are printed. The `draft check` line no longer prints `matched=`, for the same reason.

**Why.** From 1 to 12 December, 18 stories passed the importance gate and 13 were held for writing. In a replay, 15 of 18 runs spent their only rewrite on a mechanical check, so the writer never heard the judge.

**Measured (9 held or published stories, 2 runs each, real writer and judge).** 4 of 18 runs passed before, 9 of 18 in a first version and 16 of 18 in this one. The drafts are of about the same quality, and the judge is noisy: the same 91 drafts, judged with the old and the new judge prompt, passed 35 and 37 times, and the verdict changed on 18 of them. So more held stories get published, but how many more is uncertain. The runs were made before the headline-only hold.

**Cost.** At most 3 more Opus calls per held story (judge the second draft, write, judge), or 4 when a headline is corrected, inside the existing writer, judge and importance budgets.

**Known limit.** The rule reads the wording of the fact. In the same replay 24 more stories without a readable article had their headline written as a plain fact, and go on.

**Alternatives.** More tries (one more draw also means one more chance for a weak draft to pass); lower thresholds (rejected: the bar stays).

**Reversal.** Revert the PR.

---

## 2026-12-04 — Same-day news posts as an extra, not by displacing a planned post (#7433)

**Decision (owner, option A).** A platform may post 1 planned post plus at most 1 news post per UTC day. A news item is marked `extraSlot: "news"` (legal only on a `calendar` item whose campaign starts `heartbeat:event-news:`, both halves of a pair or neither). The poster keeps two separate daily budgets (`MAX_POSTS_PER_PLATFORM_PER_DAY` for planned, `MAX_NEWS_POSTS_PER_PLATFORM_PER_DAY` for news), a run still posts one item or one pair, 48h staleness and the signed approval are unchanged, and the marker is part of the signed content hash so a stamp cannot be moved onto or off a news item. `check-drafts` enforces matching halves, one news extra per platform per UTC day and 120 minutes of spacing. The daily drafter inputs list a news pair under `beats[].newsExtras`, never `filled`, so it does not fill the planned beat.

**Why.** The one past attempt to move an approved post failed (#6714), and replace-and-move needed four fragile changes across drafter, checker, stamper and poster. An extra slot is one counter plus a marker.

**Worst case.** 2 posts per platform per day (4 across X and Instagram).

**Unchanged.** `breaking: true` stays off and keeps its own allowance on the planned budget. PR 1 is inert until the drafter prompts write the marker.

**Prompts (PR 2).** `tree-event-draft.md` step 5 and `tree-daily-draft.md` step 4.5 carry the rule: the event run writes `extraSlot: "news"` on both halves, schedules at the earliest :00 or :30 UTC at least 45 minutes ahead and 120 minutes from every other item, and never edits, re-dates or deletes an existing queue file.

**Superseded.** `docs/marketing/social-strategy.md` §1(e2)'s five-rung yield order, its cascade, the ≥2-displaceable-beats planning floor and PR #7435 are withdrawn.

**Reversal.** Revert both PRs; no queue item carries the marker before PR 2.

---

## 2026-12-03 — Six mainstream magazines count as established outlets (#7361)

**Decision (owner, option B, reversible).** Entertainment Weekly (`ew.com`), Vulture (`vulture.com`), The Cut (`thecut.com`), Newsweek (`newsweek.com`), Allure (`allure.com`) and Glamour (`glamour.com`) are added to `OUTLET_TIER_MAP` with tier `established`, so a story from one of them counts toward the news worker's established-source checks.

**Unchanged.** The gossip and shopping outlets stay out and stay pinned by the test (`yahoo.com`, `eonline.com`, `instyle.com`, `pagesix.com`, `cosmopolitan.com`, `tmz.com`, `dailymail.co.uk`). The two-source floor is unchanged.

**Reversal.** Revert the PR.

---

## 2026-12-02 — Link-out film cards show the official trailer's thumbnail as a still (#7378)

**Decision (Claude, reversible).** A video record gains an optional `posterVideoId`: the YouTube id of the work's official trailer or promo. On a link-out card (no embed, a verified `watchUrl`/`platform`) `VideoMomentCard` renders that video's thumbnail above the "Watch on …" link, with no play glyph, linking to the same `watchUrl`. Set on the four film cards that showed no picture (Eras Tour film, Miss Americana, Speak Now World Tour – Live, Journey to Fearless). The media gate counts a well-formed `posterVideoId` as media, and their four legacy exemptions are deleted. `SCHEMA_FINGERPRINT` is bumped because the content schema gained the field.

**Why.** Every post should show a video or an image; these four were the only bare post cards on the live site.

**Unchanged.** #3476 ("Playable-first timeline"): the records keep `youtubeId: null` and stay link-outs; the trailer never plays in place of the film. Not stored in the `video_work` table (seed files are the sync's source of truth); a DB-sourced sync yields no still.

**Alternatives.** Making the trailer the card's player (#7373): rejected, it replaces the link to the film and undoes #3476.

**Reversal.** Delete the field from the four seeds (the cards go back to text-only links) and restore the legacy entries, or revert the PR.

---

## 2026-12-02 — News worker: each story records its extract outcome on the story row (#7346)

**Decision (Claude, reversible; data model).** `news_story` gains six nullable columns (migration `20261202020000_news_story_extract_outcome.sql`): `extract_outcome` (CHECK: `item_written`, `merged`, `held`, `skipped`, `below_tier_floor`, `deferred`, `attached_to_video`, `discarded`, or NULL), `extract_detail` (reason code only, `[a-z0-9_:]`, capped at 80 in code), `merged_into_item` (plain uuid, no foreign key: `current_item.story_id` already references `news_story`, so one would make a two-table cycle the backup-restore drill cannot order; the column can therefore point at an item that was later deleted, so left-join it), `extract_sources`, `extract_hosts` and `extract_at`. The extract stage writes them through one helper (`apps/worker/src/extract/extract-outcome.ts`) once per story per cycle; the latest decision wins. A failed write is logged and counted (`outcomeRecordFailed` in `cycle complete`), never an error, and never changes a decision; a missing column is pushed as a schema-pending error, so code may land before the migration. Skip, discard and attach-to-video now also log one `news-worker:` line each, in the hold line's format. `inspect-news-stories.yml` reports the new columns.

**Why.** "Why did this story not publish?" took a download of 150 cycle logs joined to a database dump by timestamp (#7328), and a story held by the source floor wrote no row at all, so it looked unprocessed.

**Alternatives.** A separate `news_story_outcome` history table (keeps every cycle's decision): more writes and a join for the common question; the cycle logs already keep history. Free-text reasons: rejected, the repo is public and reasons can carry error text.

**Reversal.** Additive and nullable: revert the code and drop the columns; nothing reads them for a decision.

---

## 2026-12-03 — The judge sweep also applies the social-draft label (#7394)

**Decision (Claude, reversible).** `social-judge-sweep.yml` (`scripts/social/judge-target.mjs sweep --dispatch`) adds `social-draft` to every open Tree draft that passes the judge's `resolve` gate and changes a `social/queue/*.json`, before any judge dispatch, whatever the judge outcome; the job's token gains `pull-requests: write`. A label failure is a warning. `social-approval-notify.yml` still labels when its `pull_request_target` trigger can start.

**Why.** That trigger ends in `startup_failure`, so new drafts carried only `tree`, and the rescue, the stale-draft retire, the event-draft coverage check and the digest all find drafts by this label: #7391 was refused by the judge and left open, which would have lost the day's post. The labelled set is the one notify labelled (daily and event drafts alike), narrowed to the Tree identity checks.

**Reversal.** Revert the PR; labels already applied are harmless and match what notify used to apply.

---

## 2026-12-02 — The social judge also starts from a trusted dispatch; a clock sweep dispatches it (#7355)

**Decision (Claude, reversible).** `social-draft-judge.yml` gains a second entry point: `workflow_dispatch` on `main` with input `pr`. A new first job, `resolve` (`scripts/social/judge-target.mjs`, no environment, no secrets), gates both entry points: PR open, base `main`, same-repo head, `tree/draft/*` ref, PR author in `TREE_PR_AUTHORS`, every commit author in `TREE_COMMIT_AUTHORS`, and for a dispatch a triggering actor of `sffan15-sys` or `github-actions[bot]`. `judge` runs only on its ok and takes the PR number and head ref from it; `rescue` takes the PR from `judge`; `calibrate` now requires an empty `pr`. A new dispatch-only `social-judge-sweep.yml`, on the 5-minute clock (14-minute gap), dispatches the judge for open drafts that pass `resolve`, whose head is not the judge's or the stamp's own commit, that have a changed queue file without a judge record for its current body, and whose judge runs newer than the head commit allow it; at most 3 per sweep. Only runs for that PR count: a dispatch the new `run-name` titles `social-draft-judge pr=<N>`, or a `pull_request_target` run on the PR's head branch, never a `pull_request_target` `startup_failure` (the blocked start itself), a calibration run or another PR's run; a dispatched run that fails to start counts as a failed attempt. The judge also fails, rather than judges, a PR whose head moved after `resolve` checked it (`RESOLVED_SHA`). A running or successful counted run is a skip; one failed, cancelled or timed-out run gets one retry; two counted runs are a skip, so never more than two judge runs per head commit. A missed skip only costs a duplicate run that finds the judge commit at the head; a wrong skip costs the day's post, so the rule is kept narrow.

**Why.** Since 2026-12-02 GitHub does not start `pull_request_target` runs on this public repo (runs end in `startup_failure`; observed on `auto-merge-content.yml` from 22:46 UTC on 2026-12-02, inferred for the judge, which has had no pull request event since), and that trigger was the judge's only entry point; without a judge record `social-tree-approve.yml` refuses every draft, so nothing posts. Whether to re-allow the trigger is a pending owner decision; this keeps posting independent of it. Both paths can stay live: a judge run, then a judge commit at the head, makes the other path skip.

**Unchanged.** The judge's bar (every score at least 4), its rubric, rewrite pass and commits, the keys (`SOCIAL_JUDGE_KEY`, `SOCIAL_APPROVAL_KEY`), the approval workflow, and who may approve.

**Reversal.** Revert the commit; the `pull_request_target` path works alone again once GitHub starts it.

---

## 2026-12-02 — News worker: a merge can no longer publish an item held for significance, a cap or a retire

**Amended 2026-12-12 (Claude, reversible).** A held item no longer always absorbs new stories about its event: see "A story matched to a held item gets its own chance, on its own evidence".

**Amended 2026-12-02 (Claude, reversible, #7350).** A judge hold `writing_quality:<x>` is no longer kept when the merge writes a rewrite the writing judge passed (the merge input carries a `writingScore`, which `composePost` only returns on a judge pass, and the rewrite passes the quality gate so its text is what gets written): the post-merge quality gate decides, as for a copy-quality hold, and a release logs `news-worker: dedupe: merge_released item=<id> from=<reason>`. Every other reason below is still kept. The `cycle complete` summary now counts `mergedIntoHeld` and `mergeReleased`.

**Decision (Claude, reversible).** `mergeNewFactsIntoOriginal` (same-event dedupe, Content fix 7) reads the original's `redline_ok` and `quality_hold_reason` before it writes visibility.
- **Visible original:** unchanged; it can still become held if the merged copy fails the quality gate.
- **Held for a reason the copy-quality gate sets** (`isQualityHoldReason`, derived from `QUALITY_HOLD_REASONS` in `packages/shared/src/current-item-quality.ts`): unchanged; visibility is recomputed, so a merge that brings an image or a passing rewrite can still cure it.
- **Held for any other reason** (significance such as `sighting_no_event`, caps such as `daily_tier2_cap`, `retired_*`, the judge's `writing_quality:<x>`, an unknown reason, or no reason, as on a retracted row; the existing `retracted_at` guard still blocks any visibility write to a retracted row): text, sources, image, heat and facts update as before, but no visibility write is sent, the reason is untouched, and the function returns `{ redlineOk: false, holdReason: <existing> }`.
- **Logs.** `news-worker: dedupe: merged story=<id> into=<id> target_visible=<bool> target_hold=<reason|none>` for every merge in the extract stage, and `news-worker: dedupe: merge_kept_hold item=<id> hold=<reason|none>` when the third case applies. Ids, booleans and reason codes only. The `cycle complete` counters are not added yet, because that log is built in `apps/worker/src/index.ts`, which another open PR is editing. Until then, count these lines in the run logs (tracked in #7346).

**Why.** The merge rewrote visibility from the copy-quality gate alone, and that gate knows nothing about significance, cap or retire holds. So an item held as `sighting_no_event` became visible after another story merged into it in the same run.

**Deliberately not changed.** A held item still absorbs new stories about its event (#7350). Bypassing held matches was built and then withdrawn after review, for three reasons. Folding a `missing_image` new row into an incurably held one would hide the only row the held-image pass could cure. The same-event gate does not prefer visible matches, so a bypass could publish a second visible item for the same event. And repeat stories that are now discarded for free would each spend significance, writer and judge calls. The same-event matcher, floor, significance rules, caps and `held-image-pass.ts` are untouched.

---

## 2026-12-02 — News worker: story-grouping rule v2 ships in shadow mode

**Decision (Claude, reversible).** The worker computes a second story-grouping rule beside the current one and logs where they disagree; the current rule still makes every real decision. `NEWS_CLUSTER_V2` = `off` (v2 not computed) | `shadow` (default when unset or unknown; an unknown value also logs one warning) | `on` (v2 decides). Code: `packages/shared/src/news/cluster-v2.ts` (pure rule), `apps/worker/src/pipeline/cluster-v2-shadow.ts` (switch, comparison, stats). The current rule (`cross-outlet-similarity.ts`, `cluster.ts`) is unchanged.

**Measured problem.** A replay of the current rule over a 14-day dump (394 stories, 553 articles, every headline hand-grouped into events): 15 of the 43 multi-source production stories mix different events (111 different-event cross-outlet pairs in the replay). Causes: the shared-capitalised-phrase signal fires on generic names ("Travis Kelce") and on outlet names, because stored titles keep Google News's " - Outlet" suffix; and single-link chaining (an item joins when it matches any member). It also splits 54 real events across two or more stories.

**The v2 rule** (the research reference implementation, reproduced exactly):
- **Title cleaning.** The worker strips the outlet suffix with `OUTLET_SUFFIX_PATTERN` (`story-sources.ts`, the pattern source attribution already used). v2 then drops a leading `exclusive|opinion|video|watch` label followed by `:` or `|`, drops possessive `'s`, lowercases, NFKD-normalises and removes accents, turns non-`[a-z0-9]` into spaces, keeps words of 2+ characters outside the shared `STOPWORDS` and `CLUSTER_V2_EXTRA_STOPWORDS` (artist names, generic news words), stems (`cmas`→`cma`; `-ies`→`-y` over 4 letters; a final `s` dropped over 3 letters unless `ss/us/is`) and de-duplicates.
- **Rarity score.** `ln((n+1)/(df+1)) + 1`, where `df` counts titles containing the word among the 72h candidate window's items plus the current batch, and `n = max(that title count, 20)`. A word is rare at score ≥ 3.
- **Pair test.** An equal canonical URL joins first, with no time limit. Otherwise: publish times within 48h AND weighted cosine (each word weighted by its score squared) ≥ 0.42 AND at least 2 shared rare words. Unknown publish time: only the URL can join.
- **Linkage.** The batch is taken earliest publish time first (unknown sorts first, as in `clusterBatch`). A story qualifies only if the item also passes the pair test against the story's earliest item; among qualifying stories the one with the most matching members wins, the first found on a tie; stories formed earlier in the same batch are candidates.
- Thresholds are the `CLUSTER_V2_*` constants in `cluster-v2.ts`.

On the same set v2 scored 0 different-event joins and 0 mixed stories, raising events with 2+ outlets from 14 to 40 and events clearing the source floor from 55 to 71.

**Why shadow first.** The thresholds were tuned on the same data they were scored on, by a single annotator, with a thin margin (cosine 0.40 already admits a false join), and the rule's behaviour depends on which titles the rarity table is built from.

**Before turning this on:**
1. The pair test alone joins at least three different-event pairs in the labelled set (the `precision-gap` fixture rows: two sports items, two year-end chart items, two items about the same person). The replay's zero different-event joins depended on the earliest-item rule and on arrival order, not on the pair test rejecting them.
2. Under a per-cycle rarity table (titles from the 72h before the later item), two of the three still join.
3. The thresholds were tuned on the same data they were scored on (single annotator, thin margin: cosine 0.40 already admits a false join).
4. Over at least 7 days of shadow, read by hand every `cluster: shadow` line behind `clusterShadowJoinOnly` and `clusterShadowDifferentStory` and find zero different-event joins; confirm the `clusterShadowSplitOnly` cases are current-rule false joins; `clusterShadowErrors` stays 0.

**What to read during shadow.** Once per cycle `cluster: candidates=<rows> window_h=72 stories=<n>` (plus a warning when rows is exactly 1000, the database API page size: the 72h query has no `.limit()`, so a full page may be a truncated window). One `cluster: shadow` line per item where the rules disagree: what current did and what v2 would do, and for a v2 join the rule, hours apart, cosine and the shared rare words. The `cycle complete` stats carry `clusterCandidates`, `clusterShadowAgree`, `clusterShadowJoinOnly` (v2 joins, current does not), `clusterShadowSplitOnly` (current joins, v2 does not), `clusterShadowDifferentStory` and `clusterShadowErrors`. A v2 failure is caught, counted and logged as one `cluster: v2_error` line and never changes a decision (in `on` mode the cycle falls back to the current rule's decision).

**Criteria for `on` (proposed).** Item 4 of "Before turning this on" above, read by a person or an agent, in a separate change. In `on` mode each join logs `cluster: join` with the same fields.

**Fixtures.** `packages/shared/src/news/__fixtures__/cluster-v2-pairs.json`: 40 research pairs with a pinned rarity table (n = 553, counts for the fixture words only): 12 same-event (join), 6 known misses (recall gaps, no join), 11 hard negatives (no join), 3 precision gaps (different events the pair test joins today), 8 current-rule false joins (no join). A future fix flips a known miss or a precision gap on purpose.

**Quick fixes to the current rule, measured, not shipped** (same replay; pair counts are cross-outlet pairs; "same-night" = same occasion, different moment):

| Variant | Different-event joins | Same-night joins | Events with 2+ outlets | Events clearing the floor | Mixed stories |
|---|---|---|---|---|---|
| current | 111 | 401 | 14 | 55 | 14 |
| (a) outlet suffix stripped | 110 | 402 | 17 | 57 | 11 |
| (b) first-item linkage | 42 | 257 | 20 | 57 | 12 |
| (c) both | 42 | 257 | 23 | 59 | 10 |
| v2 | 0 | 12 | 40 | 71 | 0 |

**Reversal.** `NEWS_CLUSTER_V2: 'off'` in `news-worker.yml` stops the computation; shadow changes nothing to undo. After a later switch to `on`, setting `shadow` or `off` returns decisions to the current rule for new items (stories already formed stay as formed).

---

## 2026-12-02 — News outlets: subdomain tier lookup, Google News redirects never count as a host, 15 clear-case outlets added

**Decision (Claude, reversible).** (1) `lookupOutletTier` falls back to parent domains (full host, then one leading label stripped at a time, never below two labels; an exact key always wins), so `ftw.usatoday.com` and `amp.axios.com` resolve like `usatoday.com` and `axios.com`; it now agrees with `isEstablishedDomain`. (2) `sourcesClearFloor` drops `news.google.com` from its host set, so an unresolved redirect is not one of the "two distinct hosts" (`apps/worker/README.md`: only a resolved publisher link earns a tier or corroborates). (3) Added as established: foxnews.com, independent.co.uk, the-independent.com, irishtimes.com, latimes.com, wsj.com, barrons.com, telegraph.co.uk, cbc.ca, scmp.com, upi.com, axios.com, thewrap.com, musicweek.com, musicrow.com (national news desks, a wire service, music and entertainment trade papers).

**Why / measured.** On a 14-day dump the 15 outlets let about 11 more stories clear the floor, most of them duplicates of events already published; the lookup fix affects only subdomain links; the redirect-host fix would have changed one story (a `news.google.com` link plus one publisher subdomain cleared the floor).

**Unchanged.** The floor rule (one official/established source, or two distinct hosts), and the refusals above (Yahoo, E! Online, InStyle, Page Six, Cosmopolitan, TMZ, Daily Mail, gossip and shopping outlets). `ew.com` and `vulture.com` are not added. The rumor `sourceTier` gate reads the same list, so it also accepts the 15 domains.

**Follow-ups.** Same-publisher subdomains still count as two hosts (`yahoo.com` plus `sports.yahoo.com`). Stored rows keep their old tier until re-resolved.

---

## 2026-12-02 — The judge scores the lead as if the headline were not shown; three teaser-lead negatives

**Decision (Claude, reversible).** Follows "News leads state the news" below. The `context` rubric in `judge-prompt.ts` now says to judge the lead as if the HEADLINE line were not shown (a reader who sees only the lead must learn who did what), and a lead that only makes sense after the headline scores 2 or lower; the score-2 anchor gains the same case. No dimension, bar, schema or display order changed, and `leadFlags` stays measurement only.
- **Fixtures:** three negatives added (11 total), each a gold copy differing only in `lead`: `neg-teaser-no-news` (base `b4e221b7a812`, an event with no news stated), `neg-teaser-needs-headline` (base `469929ed34a0`, "this" with no referent) and `neg-teaser-hint-only` (base `3048a3491cb0`, only hints that something changed). All must fail on `context`.
- **Gold edit:** the `3048a3491cb0` lead said the site "has given it a room of its own" and never said an archive section was added. Its first sentence now reads "Taylor's official site has added an archive section for her debut album, which is turning 20." (facts f1, f3 unchanged). The same edit is applied to `neg-voice-mean`, which reused that lead verbatim. The other gold leads state the news and are unchanged.

**Why.** The judge saw the headline before the lead, so a lead that only made sense after the headline could pass, and no fixture proved the judge catches a teaser lead.

- **Second gold edit (repetition):** two calibration runs of the judge already on `main` (2026-12-02) failed gold `b4e221b7a812` on `non_repetition` in 3 of 6 passes, each time for the same reason: the publishing deal at 14 is stated in the lead, in the speech sentence and again in the reaction line. One run missed the gold bar because of it (4, 4, 4 of 5). The reaction line now reads "It is a sweet full-circle moment." in the gold post and in the negative that copies it. The bar is unchanged.
- **Third gold edit (stock closers):** the first run that really tested this branch (11 of 11 negatives, 30 of 30 legacy) failed gold on `voice`: `3048a3491cb0` in all three passes and `9cad19630278` in one, each time naming a "Swifties will happily ..." closing line, the stock closer the writer's draft checks have rejected since "Fresh-draft checks" above. Gold must model the current rules, so both closers are now specific to the story, and the `3048a3491cb0` lead (flattened by the first gold edit) reads "Taylor's official site has given her debut album its own archive section as the record turns 20. Fans spotted the new section in late October, ..." (same edits in the negatives that copy those lines).
- **`code_ref` never took effect:** `writer-tune.yml` checked out `code_ref`, then `setup-repo` checked out the dispatch ref again, so every "branch" run tested the dispatch ref (the summary's `codeSha` and the negative count show it). `setup-repo` now gets the same ref. Until this is on `main`, test a branch by dispatching the workflow on that branch.

**Calibration (required before merge).** The run required by "News leads state the news" must pass on this branch before merge: `writer-tune.yml` dispatched on this branch, `calibrate_models=claude-opus-5-5`, 11 of 11 negatives failing on their named dimension. **Passed 2026-12-02** (run 46980965817 on commit `1b843ddaf`): gold 5, 5, 5 of 5; negatives 11 of 11; legacy 30 of 30.

**Reversal.** Revert the commit.

---

## 2026-12-02 — The pipeline-health verdict raises one alert, and alerts already tracked as human actions do not turn it red

**Decision (Claude, reversible).** A red verdict opens ONE `watchdog-alert` issue, `Pipeline health is red`, only after two consecutive red computations (or a stale cache, which is red at once); it re-raises only when the set of red check ids changes, and closes on the first non-red computation. Separately, an open `watchdog-alert` that an open `HUMAN-ACTIONS.md` entry names by issue number no longer counts toward A1; it is listed in the info line A1H as HA numbers. The alert runs as an hourly step in `watchdog.yml`, which already holds the alerting environment and `issues: write`.

**Why.** #7337 reported a verdict but notified nobody, and a red nobody hears about is another silent failure. A1 was red on alerts waiting on the owner and already tracked (#6624 -> HA #150), which would hold the alert open forever and teach everyone to ignore it. Two consecutive reds filters a one-hour blip; re-raising only on a changed set keeps a standing red from posting hourly. The ids last announced are read back from the alert issue itself (no new store); any author can post that line, which at worst suppresses one re-raise, never the alert.

**Alternatives.** Alert on the first red (noisy); re-raise every hour (noise); host the step in `marjorie-status.yml` (works, but the watchdog job is where every other alert already lives); match entries by workflow name (no current entry needs it).

---

## 2026-12-02 — A reviewed batch of corrections can be applied to published live items

**Decision (reversible).** The `correct-current-item` workflow (main only, dispatch only) takes `batch` (a file name in `scripts/news/batches/`, matched against `^[a-z0-9][a-z0-9-]{0,80}\.json$`) and `apply_batch` (false by default, a dry run that writes nothing). It runs `scripts/news/correct-live-batch.mjs`; the headline and video modes are unchanged, and the three modes refuse to run together. The first batch is `2026-12-02-feed-audit.json`, from an editor's audit of the 53 live items.
- **What a batch may change.** Only: `headline`, `summary` or `detail` by one exact replacement (`old` must occur exactly once in the item's current value, applied in file order against the running text, headline at most 140 characters, replacement text through the redline output screen); one fact's `claim`; a duplicate's `merged_into` and `expires_at` with the survivor's `sources`, `heat`, `source_tier` and `last_checked_on` (the worker's `markDuplicateMerged`, `unionSources` and `bestSourceTier`, the same columns `mergeNewFactsIntoOriginal` sets; facts are not carried, as in the worker's discard path; there is no `carry` key, carried facts go in an edit on the survivor); a retired item's `expires_at`. Edits snapshot the old copy once per item per run (`manual_correction`) and mirror the `current:<id>` `knowledge_doc` (title for the headline, text for summary and detail); merge and retire also hide the duplicate's or retired item's doc by `expires_at` and merge mirrors the survivor's doc `sources`. Sources are never added or removed by hand and images never change.
- **Guards.** A malformed file (including a `carry` key) fails the whole run before any query. An item must be one the site serves: the filters of `getCurrentItems` (era, redline ok, not retracted, promoted or merged, unexpired), not `liveItems`, whose extra 90-day `observed_on` window would refuse the July wedding items the feed still serves. **Publish gate:** the feed drops any item failing `passesCurrentItemQualityGate`, so the planner applies all of an item's edits in order to a scratch copy and runs `evaluateCurrentItemQuality` (built the way `current-map.ts` builds the feed's item); an item that passes today and would fail after, or already fails, has every edit refused, and a merge survivor whose combined sources would fail is refused. The dry run prints `gate <id>: before ok, after ok` per edited item. Each write is guarded on the `updated_at` the run last saw, `retracted_at` and `merged_into` null; a merge also re-reads the duplicate first and refuses if it changed. A refused op never stops the others and is not a job failure. A database error mid-op marks that op `failed`, the remaining ops still run, and the job exits non-zero.
- **Retire is quiet.** It sets `expires_at` to now, which the feed already filters on. Nothing deletes expired `current_item` rows and no notification reads the column. It was chosen over the worker's `retireRow` (hold reason `retired_*` plus `--clear-retired` as the undo) because `retireRow` leaves the item a dedupe candidate, and a later same-event story's `mergeNewFactsIntoOriginal` recomputes `redline_ok` and can re-show a retired row; an expired item is not a candidate. The cost is a manual undo. Not a retraction (`tidewatch-retract.yml` notifies and is for public retractions). A story already extracted is not re-extracted (`news_story.extracted_at` stays set and `reopenUnpublished` skips stories that have an item row), but a new story cluster about the same event can write a new item once the retired one has expired.
- **Reversal.** Apply prints one `UNDO ...` line per op before its first write. Edits: the `manual_correction` snapshot row, `node scripts/news/restore-copy-snapshot.mjs --id <id> --no-dry-run` (it does not restore doc title/text; re-run an edit to re-mirror). Merge: the line gives the duplicate's previous `expires_at` (set it back and `merged_into = null`), the survivor's previous `sources`, `heat`, `source_tier`, `last_checked_on`, and the docs' previous `expires_at` and `sources`. Retire: set `expires_at` back on the item and its doc to the printed value.

---

## 2026-12-02 — Fresh-draft checks: stock closers, process text and said-to hedges send a news draft back

**Decision (Claude, reversible).** `evaluateCurrentItemWriting` gains a `draft` option, off by default. `composePost` sets it only when its caller opts in with `draftChecks: true`. The only callers that opt in are the hourly live cycle's two compose paths in `apps/worker/src/extract/v2-stage.ts`: `composeForStory` (new items) and `rewriteMergedForStory` (the merge rewrite). Backfill (`backfill-force.ts`, `backfill-rewrite.ts`), shadow mode, the tuning and calibration harness, and every read-time caller never run the checks. With the option on, the gate also reports:
- `stock_closer:<label>`: a closer that could end any story (writer prompt: "Never write a stock closer that could follow any story"), from a short list seeded from the live feed.
- `process_text:<label>`: the pipeline describing itself ("automated monitoring", "alerts do not specify", "the provided facts", a leaked `[f1]` id).
- `hedge_said_to`: "is/was said/reported/believed to be/have" and "reported as" in the lead or body, added to the existing hedge count under the existing limits (lead 0, body 2). The headline is not counted, because the writer cannot rewrite it.
The phrases live in `packages/shared/src/current-item-draft-checks.ts`, not `voice/rules.json`, because the social and content gates read that file. Quoted spans are never checked.

**Strict vs advisory (coordinator ruling, same day).** `process_text` is strict. `stock_closer` and `hedge_said_to` are advisory: they can improve a post, but they can never hold one, because stories are scarce.
- **Strict.** `process_text`, or any older gate reason, takes the existing path: the one rewrite with every reason named, then `writing_quality:<reason>` on a second failure.
- **Advisory only.** When the original draft (D0) trips only advisory checks, it gets the one rewrite with the phrase named (D1). D1 is gated with advisory reasons ignored.
  - If D1 passes the gate and the judge, D1 publishes.
  - If D1 fails a strict gate reason, is invalid, defers, or fails the judge, `composePost` judges D0 exactly as it would have been judged before this change. D0 publishes if it passes; otherwise it is held with D0's judge reason.
- **On any rewrite, advisory reasons are ignored.** So no hold reason is ever `writing_quality:stock_closer:*` or `writing_quality:hedge_said_to`.

**Calls per story.** A story still gets at most two writer calls and two judge calls. The fallback branch is D0 write, D1 write, D1 judge, D0 judge; today's worst case is D0 write, D0 judge, D1 write, D1 judge. Each call reserves once on its own ledger (`usage_daily` writer/judge, per-run and daily caps), so the ledgers see the same per-story maximum.

**Budget effect.** No single story spends more than today's worst case. But a story whose first draft trips any check now spends a second writer call where it used to spend one: the current copy of 16 of the 53 live items trips one. So the per-run writer cap (`WRITER_PER_RUN_CAP`, 40) is reached sooner. Once it is spent, the rest of the cycle's stories defer (`writerBudgetExhausted`). A deferral also counts toward `V2_MAX_ATTEMPTS = 3`, after which a story is given up. Watch `draftCheckTrips`, `draftFallbacksToOriginal` and `writerBudgetExhausted` in the `cycle complete` log for the first days. If the cap bites, set `NEWS_WRITER_DRAFT_CHECKS=off`.

**Visible.** Each trip logs `news-worker: draft check story=<id> check=<reason> matched="<text>"`. An advisory trip that survives the rewrite logs `advisory_after_rewrite=...`, and a fallback logs one line. The cycle stats gain `draftCheckTrips` (per reason) and `draftFallbacksToOriginal`.

**Known limit.** If D0 fails the judge in the fallback, it is held. Without this change, D0 would have had a judge-feedback rewrite. That case is not strictly "never worse": it would need a third writer call, which the budget does not allow.

**Stored rows are untouched.** Read-time callers (`evaluateCurrentItemQuality`, the feed filters, the watchdog) never pass `draft`, so a live item can never disappear because of these checks. A test proves this.

**Not covered.** Teaser leads stay with the judge: `leadFlags` remains measurement only, per the decision below. Cross-item repetition was dropped, with one live hit. Hedging a fact its own sources confirm is out of scope, because the gate does not receive fact confidence. Self-contradiction and stale tense are not covered either.

**Off switch.** Set the env var `NEWS_WRITER_DRAFT_CHECKS` to `off` (or `0`, `false`, `disabled` or `no`) for the worker. Unset means on. Reversal: revert the commit.

---

## 2026-12-02 — A supervised path attaches a checked official video to an existing live item

**Decision (reversible).** The `correct-current-item` workflow (main only, dispatch only) takes a `video_pairs` input: up to 25 `itemId:videoId` pairs, with `apply_video` false by default (a dry run that writes nothing). It runs `scripts/news/attach-live-video.mjs`; the headline correction is unchanged. This is for backfilling the live items the embed pass will not reach (#7320).
- **Rules enforced, by calling the embed pass's own code.** The item must be a live item by `liveItems` (redline ok, not retracted, promoted or merged, unexpired) and have no embed; the video must not be in the curated seed (`readCuratedVideoIds`) and must not be on another live item; it must pass `resolveYouTubeEmbed` (allowlisted channel and oEmbed, no second verifier). A pair that fails any rule is refused with a reason and the other pairs still run; a refusal is not a job failure. Bad ids, more than 25 pairs, or a database or network error fail the job before or at the point of error.
- **What it may write.** Only `embed`, a credit appended to `sources` when the video is not already credited, and `updated_at`, through `attachVerifiedEmbed` (shared with the pass, guarded on `id`, `embed is null`, `retracted_at is null`). It cannot publish, un-hold, re-rank or edit anything else, and never writes `news_story`.
- **Reversal.** `update current_item set embed = null where id = '<id>'` for the item (the log lists every item id, video id and channel); the credit it added to `sources` is harmless and can be removed by hand.

---

## 2026-12-02 — Live items gain a late official video; the curated lane owns a video once it is curated

**Decision (reversible).** The news worker runs an embed pass at the end of every cycle (`apps/worker/src/extract/embed-pass.ts`, #7320). The lane rule is the one set in the build brief for #7320; the slice 6 entry below had left it open as an owner call.
- **Lane ownership.** A video belongs to the curated lane once the seed cites its id. The pass never attaches such an id to a live item, and it removes the embed from a live item whose id is later curated, so that item is an image card again. This also covers embeds set at extraction, which nothing removed before. The lookup is the one ingest uses (`readCuratedVideoIds`); if the seed cannot be read or yields no ids the pass stops and attaches nothing.
- **Attach.** A published live item with no embed takes a video from a source that attached to its story after the item was written, when `resolveYouTubeEmbed` accepts it (the same allowlist and oEmbed check as extraction; there is no second verifier). The source becomes a credit on the item. Text, facts, date, image, heat, tier and every gate column are untouched: the pass cannot publish, un-hold, re-rank or re-open anything, and it never writes to `news_story`.
- **One video per item.** Taylor Swift's own channel first, then the earliest upload, then the video id. A video already on another live item is skipped.
- **Bounds.** Items inside their feed life (90 days, `CURRENT_ITEM_EXPIRY_DAYS`); at most 5 embeds attached and 15 videos verified per cycle, one oEmbed call per video per cycle. A source is considered only for the 24 hours after it attached, so a video that fails verification is tried on at most that day's cycles and then never again. No marker is stored and no column was added.
- **Kill switch and visibility.** `NEWS_EMBED_PASS` in `news-worker.yml` (`'on'`; unset is on; `off`, `0`, `false`, `disabled` and `no` turn it off, any case). The `cycle complete` stats carry `embedsChecked`, `embedsAttached`, `embedsCleared` and `embedPassWarnings`, and every attach, clear and rejected candidate logs the item id, video id and channel. A failure in the pass is a warning, never a cycle error.

**Why.** News about an event is published hours before the official video goes up. The upload then joins the story as one more source, but extraction selects only stories it has not extracted, so the embed was never resolved: 0 of 52 live items had a video on 2026-12-02. Remembering a failed check on the item was rejected: the nearest existing column is `updated_at`, which the masthead shows as "Updated Nh ago", and a one-shot check would lose a video to a single oEmbed timeout.

**Not covered.** An upload that forms its own story and is merged into an existing item by the same-event gate (#7320 item 1), and sources that attached more than 24 hours before the first cycle running this code, and a source that joined the story after extraction loaded it but before the item row was written (its `created_at` is earlier than the item's, so the pass does not count it as late).

**Amended 2026-12-02 (reversible; #7350).** The pass now also takes candidate videos from the sources of every story whose `news_story.merged_into_item` names the item (the column added by #7369, set when a story is merged into an item or a discarded story's sources are folded into it), fetched in one bounded query per cycle. Why: when the same-event gate merges story B into live item A, B's sources stay on B's story, so a video B carried never reached A; this closes the first "Not covered" case above for merges recorded from #7369 onward. Every other rule is unchanged (24 hours, allowlist, not curated, not on another live item, never overwrite, per-run caps), and such an attach logs `via=merged_story`. The "newer than the item" rule stays for own-story sources only, because the item's own extraction already saw its story's earlier sources but never saw a merged story's, and the commonest merge (both stories in one poll) has the merged sources created just before the item. If the merged-story lookup fails the pass uses each item's own story only and records one warning per cycle (`does not exist` when the column is missing). One accepted consequence: a video removed from an item by hand can come back from a merged story's source while that source is under 24 hours old, because nothing marks a hand removal and the newer-than-item rule no longer covers merged sources; remove it again after the window, or correct the item's story. Reverting the commit restores own-story-only behaviour.

**Reversal.** Set `NEWS_EMBED_PASS: 'off'` in `news-worker.yml`. Embeds already attached stay until cleared by hand (`update current_item set embed = null, media_kind = 'image'` on those rows); reverting the commit removes the pass.

## 2026-12-02 — Video-first slice 6: allowlisted YouTube channels become worker sources; supply measured

**Decision (Claude, reversible; the tier list is the owner's to sign off).** Plan: `docs/plans/2026-10-31-video-first.md` slice 6.
- **Sources.** `20261202010000_news_sources_video_channels.sql` adds 11 `news_source` rows, each keyed on a channel id already in `packages/shared/src/youtube-channels.mjs`: GRAMMYs, MTV, American Music Awards, The Tonight Show, Late Night with Seth Meyers, The Late Show, Saturday Night Live, The Graham Norton Show, TODAY, Good Morning America, Jimmy Kimmel Live. All are `rss`, tier `established` (broadcast-network shows and major award shows), enabled, and filtered to uploads that name Taylor Swift in the title (`requiredMention` plus the new `mentionScope: "title"`). The plan says 28 channels; the committed list has 14, and no channel outside it was added.
- **Left out, pending an owner call:** Apple Music (a streaming service's own channel, neither a broadcaster nor an award show) and New Heights (a podcast; its Taylor-titled uploads are mostly relationship talk, which the 2026-11-08 ruling restricts). Both stay on the embed allowlist.
- **Lane.** Normal cycle only, no `config.primary`. The primary lane detects first-party announcements, makes no LLM calls and so can never publish, and is not scheduled today.
- **Dedupe on video id.** Ingest drops any upload whose id the curated seed already cites (`apps/worker/src/sources/curated-videos.ts`, the same matcher appearance discovery uses for "already-in-seed", now in `packages/shared/src/youtube-video-ids.mjs`). An upload already ingested is never ingested again (`news_raw_item` is unique on source and external id). The LLM same-event gate is unchanged.
- **Run health.** The ingest alerting rules of 2026-11-10 are unchanged. 12 of about 26 enabled sources are now YouTube feeds (15 polled in run 46933910641, plus these 11); all 12 failing in a feed outage is still not a majority (24 is not more than 26). The one accommodation is in the migration: new rows start with `last_polled_at = now()`. Ingest reads that column as the last success and treats null as stale, so an unseeded row whose first poll hit a YouTube feed flake would report "(no success in >48h)" as an error on every run. The seed gives a new row the 48h grace an established row has, once, since ingest writes the column on success only. A channel that never works still surfaces, as a warning on every run and as the "presumed dead" warning from its 24th consecutive failure (`DEAD_SOURCE_FAILURES`); it is an error only if the 48h pass before that 24th failure.

**Not built: `discover.mjs` skipping what the worker already published.** The plan line would stop the intake issue for a video that is already live, and the intake issue is what carries three other lanes: permanent curation (a Vault video record or moment; a live item expires), Tree's `social/inbox` fact sheet, and the `official_youtube` notification. For Taylor's own channel, already a worker source, that would end all three whenever the worker polls first. A video curated after it went live can therefore still appear in both lanes; the fix belongs on the live side (the live item yields to the curated record) and needs an owner call.

**Measured supply (2026-12-02).** The appearance-discovery ledger covers the same channels and title rule since 2026-08-14: 24 matching uploads from the 13 non-Taylor channels in 110 days (22 from the 11 added here), 5 in the last 30 days (all from the 11). That is a little over one candidate a week before any gate, against 52 live items, so this slice cannot reach the 30% target of plan §4 by itself. The architect's early warning (under one new video per three days means supply is the bottleneck) applies.

**What still stops a candidate (unchanged, by design).** The significance rules hold another celebrity remarking on her, which is how several of those titles read. A tier-2 video counts against the 4-a-day tier-2 cap like any other item. The writer needs a 120-word body in which every sentence cites a fact, and a YouTube feed entry gives the extractor a title and nothing else. A clip of an event that already has a live item is merged or discarded by the same-event gate, and a merge does not carry the embed across. Taylor's own CMA performance upload (2026-11-19, her only upload in 30 days) is on none of the 52 live items: six of them cover that night with images, and the video sits on a curated moment.

**Reversal.** Set `is_enabled = false` on a row (the migration never resets it); revert the commit for the code.

## 2026-12-02 — News worker: the UMG press feed is retired

**Decision (Claude, reversible):** `Universal Music Group — press feed` is no longer a worker source. `20261202000000_news_source_retire_umg.sql` sets `is_enabled = false` and `config.primary = false` (primary mode bypasses `is_enabled`), and the row leaves `PRIMARY_SOURCES`. The row and its history stay.

**Why.** `universalmusic.com/feed/` answers 403 from a bot wall (404 to the Actions runner; checked 2026-12-02). The source has failed every `news-worker` run for two weeks (#7062) and was the only error left in those runs (`realErrors: 1`, run 46933910641). Nothing in this repo can fix an upstream block. The Republic Records press feed stays a source.

**Reversal.** Set `is_enabled = true` (and `config.primary = true`) on the row. The migration is one-shot (`config.retiredAt`), so it never undoes that.

## 2026-12-02 — Social photo alt text must describe the picture; `validate:social` fails a title in its place

**Decision (Claude, reversible):** (1) A library photo's `alt` (`social/photo-library.json`) is what Instagram, X and Facebook read aloud, and a draft must copy it exactly, so `validate:social` now fails any shippable entry whose alt is a title rather than a description: the source file's name, a counter ending, under 40 characters, an importer placeholder round a headline / Reddit post title / file title / site item title, a pasted multi-line or 200-character-cut page description, or one caption shared by different photographs (`scripts/social/lib/alt-text-quality.mjs`). (2) The shrink-only `TITLE_ALT_LEGACY` list (`lib/alt-text-ratchet.mjs`) holds what is left: one photo bound by a queued, approved item. (3) `concert-photo-sourcing.yml` drops such candidates before its 300 cap and warns with the count, so its bot PR stays green.

**Why:** the importers never see the image, so 298 of 425 shippable photos carried a title as alt and the next twelve picks would have posted `IMG_0701_edited`-style text. All but the queued one were rewritten from the real bytes on 2026-12-02.

**Cost accepted:** press, Openverse and Reddit candidates carry placeholder alts by construction, so the sourcing run stops importing them (and any Wikimedia file whose page description is a title) until a description is written. 355 never-used shippable photos were in the library at that point (326 after the blocks below).

**Alternatives:** let them in and keep them out of the pool until described (needs a pool change and still leaves undescribed entries piling up); have the import-time vision QC write the description (a new LLM output per photo — needs its own cost model before it ships). Either can replace (3) later without touching (1).

**Not checked:** official-video stills, which the pool never offers (#7111). Making them shippable makes them fail the gate.

**Blocked photos (same day, owner-directed):** a library entry may carry `blocked: "<reason>"`. A blocked photo is never offered (`isUnshippablePhotoEntry` and `selectSocialPhoto` in `scripts/social/lib/photo-library.mjs`), a draft bound to one fails `validatePhotoInventoryBinding` with the reason, and a padded variant must carry the same field (`validatePhotoLibrary`). Blocked rather than deleted because the library's ids are the sourcing run's memory of what it imported; a deleted entry would be re-imported. Deleting the field unblocks. 35 photographs (47 entries with their variants) were blocked after every shippable photo was looked at: 1 that is not Taylor Swift (a street performer), 17 second copies of another entry (7 of them of a picture already posted), and all 17 Reddit-sourced photographs, which are photo-shoot, red-carpet, paparazzi or behind-the-scenes images filed as Eras Tour fan photos (16 credited `u/unknown`). Credits were not edited. The draw pool went from 167 to 160. 16 of the 17 Reddit photographs had already been posted before this change; whether those posts stay up is the owner's call and is not decided here.

---

## 2026-12-02 — Video posts on Instagram and X are allowed (reverses "no Reels/video"); v1 rules, built in four slices

**Decision (Joey, in chat, 2026-12-02).** "Video on IG and X is fine." Video
becomes a social media kind next to photo, card and screenshot. Issue #7318;
the spec is its first comment.

**What it reverses.** `docs/social/guardrails.md` row 5, "no Reels/video (not
automatable)", and `docs/social/pipeline.md`, "video is still not implemented
on either platform". Both are reworded in the same change, with
`docs/agents/tree.md` (out-of-scope list and invariant 5).

**v1 rules.**

- **Own render only.** A video is a 5 to 20 second vertical screen capture of
  the live site that we render ourselves. No downloaded or re-uploaded official
  or broadcast footage. Silent: no audio track, no music. An embedded YouTube
  player is never played during capture.
- **A library asset, referenced by id.** The renderer lands
  `apps/web/public/social/library/video/<id>.mp4`, its poster `<id>.jpg` and an
  entry in `social/library/videos.json` on `main` through its own PR with normal
  CI. A draft only names the entry (`mediaKind: "video"`, `videoId`), so a draft
  PR still holds nothing but queue JSON and the approval gate's file allowlist
  and 1.5MB cap do not change.
- **Bounds (hard gate).** mp4, H.264, yuv420p, 30 fps, 720x1280 or 1080x1920,
  5 to 20 seconds, at most 8MB: one constant, `VIDEO_BOUNDS` in
  `scripts/social/lib/video-library.mjs`.
- **Poster-still fallback.** Every video carries a poster still. If the video
  cannot be published, the poster posts as a photo with the same caption, so a
  video problem never costs the day's post. The poster passes every existing
  image rule.
- **Every existing rail is unchanged.** The judge, the signed approval stamp,
  1 per run, 1 per platform per day, 48h staleness, `SOCIAL_FREEZE`, and the
  pairing rule: a video goes to both platforms like any other post. A library
  video posts once.
- **Kill switch.** Repo variable `SOCIAL_VIDEO_ENABLED` (allowlisted in
  `scripts/ops/set-switch.mjs`). Anything but `true` means no video is offered
  to Tree and any queued video item posts its poster.

**Cost.** No LLM call anywhere in the video path; the renderer is Playwright
plus ffmpeg on a schedule, never in a user-request path.

**Build order (one PR each).** (1) This entry, the docs, the `video` media
kind, the empty index, the gates and the switch's allowlist entry. Nothing can
offer or post a video after it: the index is empty, an id that is not in it is
refused by `check-drafts.mjs` and `validate-queue.mjs`, and
`social/strategy-params.json` does not list the kind. (2) Renderer and first
videos. (3) Poster paths: Instagram Reels container, X chunked upload, poster
fallback, approval brief. (4) Offer, blend and Tree's prompt, then the switch
goes on.

**Settled while building slice 1 (Claude, reversible).** The index records the
poster's own size (`posterWidth`, `posterHeight`) and requires it to sit in
Instagram's 0.8 to 1.91 image window: a raw 9:16 frame could not post as the
fallback photo, so the renderer must crop the poster (1080x1350 fits). Codec,
pixel format and frame rate are not recorded in the index, so only the
renderer's ffprobe step can check them; it reads the same `VIDEO_BOUNDS`.

## 2026-12-02 — social-tree-approve: a draft the judge has not scored yet is a green no-op, not a red run

**Decision (Claude, reversible):** with `SOCIAL_JUDGE_KEY` set, when no queue file
in the PR carries a failing `critique.judge` and at least one carries none at
all, `scripts/social/stamp-tree-auto.mjs` returns a distinct `pending` outcome:
exit 0, a `::notice::` and run-summary line ("waiting for the judge; the judge
dispatches approval when the draft clears"), `pending=true` in `GITHUB_OUTPUT`.
`social-tree-approve.yml` then skips commit, build wait, re-check and merge
(`if: steps.stamp.outputs.pending != 'true'`). Nothing is stamped or merged.
All three dispatchers stay: Tree's step 7, the daily `approve-backstop`, and the
judge's own dispatch.

**Why.** Since the key was set (2026-12-02 ~15:25Z) the judge is enforced, and
Tree's step-7 dispatch always lands before `social-draft-judge.yml` has
committed its records: runs 46917206634 (PR #7291) and 46921908486 (PR #7297)
went red on "critique.judge is missing" minutes before the judge's own dispatch
(46922464435) stamped and merged #7297. One red run per draft is a false alarm
for the watchdog and the ops-fixer.

**Unchanged.** A record that is present and bad (unsigned, forged signature,
stale `bodyHash`, wrong model, any score below 4) is still a refusal, exit 1,
also when the other half of the pair is merely unscored. Freeze, identities,
the file allowlist, the 48h `scheduledAt` rule, an existing `approval` and the
trusted `check-drafts` refuse as before; all but `check-drafts` are checked
before the judge, so they stay red on an unscored draft too. Without the key
(rollout) the stamper does not look for a judge record and stamps as before, so
Tree's own dispatch still approves a draft in that mode. A judge that errors
fails its own run in `social-draft-judge.yml`; that is where the red belongs.

**Alternatives.** Remove Tree's step-7 dispatch and scope the backstop to
rollout (rejected: neither can tell whether the key is set without being handed
the secret, and in rollout they are the approval path); have the early run wait
for the judge (holds a runner and the per-PR concurrency group the judge's
dispatch needs); `continue-on-error` on the stamp step (would hide real
refusals).

**Reversal.** Revert the commit; the early dispatch goes back to failing on the
missing record.

---

## 2026-12-02 — Every feed card shows a picture or a video (supersedes the 2026-08-13 "suppress the deferring card's frame" ruling)

**Decision (Claude, reversible; owner's instruction that content "always has a picture or a video"):** Video de-duplication stays (only the newest card PLAYS a given YouTube id, no duplicate players), but a card that does not own playback no longer renders bare: it shows its own first photo even when that photo is a frame of the shared video, else the video's YouTube poster as a plain still (`feedCardStill`). Only the card that actually plays a video hides a photo, and only a frame of that same video (`feedCardImageHidden`).

**Gate:** `validate:content` counts only a photo/thumbnail or a video as card media; an Instagram `socialPost` alone does not render on the card, so moments with only an embed are frozen by a shrink-only per-era ceiling (`scripts/lib/card-media-ratchet.mjs`; 1 grandfathered, tloas) and every new one fails.

**Why:** "'Elizabeth Taylor' goes to radio" and "'The Fate of Ophelia' video premieres" (older cards sharing a video with a newer one) rendered with no media. **Alternatives:** drop the de-dup (duplicate players, rejected); hand-edit seed content (rejected, brief forbids).


## 2026-12-02 — News worker: one established-outlet list, mainstream desks added, floor holds logged and re-opened (editorial bar unchanged)

**Decision (Claude, reversible):** (1) The worker's outlet tiers (`OUTLET_TIER_MAP`) now carry every domain the repo already called established (`ESTABLISHED_DOMAINS` is derived from the map, one list): forbes, nbcnews, cbsnews, today, apnews, reuters, usatoday, snopes. (2) Added as established: abcnews.go.com, abcnews.com, bostonglobe.com, boston.com, washingtonpost.com, pollstar.com, cnn.com — mainstream news desks and the touring trade paper that were being treated as unverified. (3) Each tier-floor hold, significance hold and LLM skip now logs one line (reason, story id, tiers, hosts, headline). (4) A story held by the tier floor (extracted, no `current_item` row) is re-extracted once when its sources newly clear the floor (established/official source, or two distinct hosts), only with `NEWS_WRITER_V2=on`.

**Refused:** yahoo, eonline, instyle, pagesix, cosmopolitan, tmz, dailymail and any gossip or shopping outlet — the owner's rule is no gossip-site sourcing, and an evidence study (2026-12-02, 198 clusters) showed adding them would release roughly 25-30 gossip stories.

**Bar unchanged:** `worthAPost`, the significance gate, the judge, dedupe, tier caps and the image requirement are untouched; a re-opened story goes through all of them. The study found the floor mostly holds duplicates and gossip; the defects were invisible holds, a hold that absorbed later Reuters/Billboard-class coverage, and a split source list.

**Side effect:** the rumor `sourceTier` gate (`scripts/lib/reputable-sources.mjs`) also accepts the seven added domains as established, since it reads the same list.

## 2026-12-02 — News leads state the news; the headline is judged against the facts (supersedes "lead teaser plus body detail", 2026-11-03 amendment)

**Decision (Claude, reversible).** The first sentence of a news summary states the news: who did what, plainly, with the one key specific. The writer prompt, the judge prompt and a measurement-only flag now say so. This supersedes the 2026-11-03 rubric line "lead teaser plus body detail is not repetition" and its writer-prompt twin, "the lead is a teaser; the body carries the details".
- **Writer prompt:** sentence 1 states the news, sentence 2 may add why fans care. The "no specifics in the lead" rule, the teaser opener shapes and the stock fan-reaction examples are removed. The body adds detail beyond the lead and never restates its sentences. One honest reaction line tied to a stated fact is allowed, never a stock closer.
- **Judge prompt:** a lead that withholds what happened scores 2 or lower on `context`, and a stock fan closer earns no credit. An unsupported "fans are thrilled" claim is a grounding problem. The judge now sees a `HEADLINE:` line, and a headline that contradicts the FACTS (a ranking, number, date, name or claim) scores `grounding` 2 or lower. It still never scores headline style. Dimensions, pass bars and the output schema are unchanged.
- **Measurement only:** `leadFlags(headline, lead)` in `packages/shared/src/current-item-lead.ts` is a pure function. `composePost` records its result in `trace.leadFlags` and logs one `news-worker: lead flags=...` line. Nothing reads it, so it cannot cause a rewrite, a hold, a score change or a publish.
- **Calibration fixtures:** gold and negative rows gained a `headline`, and one negative, `neg-headline-contradicts` (the Hot 100 headline says No. 3 where the facts say No. 5), must fail on `grounding`.

**Why.** The owner has long complained that summaries tease instead of stating the news. On 2026-12-02, 27 of the 53 live leads teased, 19 stated the news and 7 were borderline, and at least 10 details ended on an unsupported filler line. The cause was the prompts: they asked for a teaser, listed stock closers, and told the judge a fan reaction "earns a 5". A wrong headline also went live, "Taylor ranks second globally" while the item's own facts say third, because the headline was never checked against the facts.

**Alternatives.**
- A deterministic lead gate wired into the rewrite/hold decision (PR #6974): rejected. It went through two review rounds and failed both. Its checks rejected 9 of 10 honest sentences, spent the single rewrite and created a new hold path. A lead is judged by the model with the rubric, and the deterministic flags only count.
- Adding a judge dimension or raising a bar: rejected, because that changes calibrated thresholds and the output schema.

**Reversal.** Revert the commit.

**Calibration (required).** Per the 2026-11-03 amendment, a judge change ships with a passing calibration run, and this change edits the judge prompt and fixtures. The run is paid and was not run in the PR: dispatch `.github/workflows/writer-tune.yml` with `calibrate_models=claude-opus-5-5` (it runs `npx tsx scripts/news/calibrate-judge.mjs <out> --models claude-opus-5-5`). That is 53 Opus judge calls: 5 gold x 3 runs, 8 negatives and 30 legacy rows. It must pass the 2026-11-03 bars (gold 14/15 with no grounding miss, negatives 8/8 on their dimension, legacy 26/30 failing at the scaled target). If it fails, fix the fixtures or the rubric wording, not the bars.

## 2026-12-02 — ops-fixer: max_turns 80 to 120, a stop rule, and the turn count on the stuck comment (#7217)

**Decision (Claude, reversible).** `routine-ops-fix.yml` raises `max_turns` 80 to 120 (inside `timeout_minutes: 60`). `ops-fix.md` gains a stop rule in observable terms (about 60 tool calls or no named root cause after step 2: decide; about 90: stop editing and escalate). The existing `finish` job's stuck comment now names the cause: it downloads the run's `routine-usage` artifact and `scripts/ops/ops-fix-run-note.mjs` turns it into the reason ("hit its turn budget (error_max_turns: 81 of 80 turns, 15.9 min)"). Same label, same comment, same `ops-fix:stuck` once-per-issue guard; no second mechanism.

**Why.** Usage telemetry for the last 13 runs (2026-11-26 to 12-02): turns 30, 33, 36, 43, 47, 66, 70, 70, 73, 79, 81, 81, 81. Three reached the cap (two failed `error_max_turns`, run 46187583446 among them, about 16-18 min and ~$7), five more used 66-79, so 80 sat on the edge of normal work and the cap killed runs that were still progressing. 120 is the same +50% step the Tree daily took (50 to 75, 2026-10-21) and the longest observed run (25 min at 81 turns) projects to about 37 min.

**Alternatives.** Stop rule only (leaves legitimate 80-turn fixes failing); a larger cap with no stop rule (a truly stuck run burns more for nothing).

**Reversal.** Revert the commit.

Approved by: not yet — reversible.

---

## 2026-12-02 — Same-day rescue for a daily draft the judge refuses after its one rewrite

**Decision (Claude, reversible):** `social-draft-judge.yml` gains a `rescue` job.
When every judge/rewrite/sign/push step succeeded, the records were signed with
`SOCIAL_JUDGE_KEY`, and the last judge pass still leaves a caption below 4,
`scripts/social/rescue-refused-draft.mjs --apply` closes that DAILY
`tree/draft/<date>` PR unmerged (comment `retired: judge refused after one
rewrite (rescue <UTC date>)` plus the below-bar dimensions and judge reasons),
deletes its branch, and dispatches `routine-tree-daily-draft.yml` once. `prepare-draft-inputs.mjs` then hands Tree `refusedToday[]` (read back
from that comment, stripped and capped at 600 chars) so the redraft fixes those
reasons.

**Why.** PRs #7272 and #7291 (2026-12-02): after the one rewrite the judge still
refused, the PR sat open and "filled", Tree did not run again until 11:00Z the
next day, and the day's post was lost until the owner closed it by hand and
re-dispatched.

**Bounds.** Never merges, never writes `approval` or `critique.judge`, never
touches `social/queue/**` on main, never dispatches `social-poster.yml` or
`social-tree-approve.yml`. At most ONE rescue per UTC day (a closed unmerged
daily `tree/draft/<date>` PR carrying today's marker from a Tree dispatcher
identity; the
job's own concurrency group serialises racing PRs). Applies only to an open,
same-repo, `social-draft`-labelled, non-`hold` PR on the daily `tree/draft/<date>`
branch (never an event draft, `tree/draft/<date>-event-<n>`: the daily routine
would not redraft it) authored by a `TREE_PR_AUTHORS` identity whose head carries
a below-bar judge record with a non-empty `sig` (an unsigned record, i.e. no
`SOCIAL_JUDGE_KEY`, is never a refusal; the rescue job cannot verify the HMAC,
so presence is the check). Refuses
under `SOCIAL_FREEZE` (read as `social-tree-approve.yml` reads it), after 21:00Z
(a Tree run is up to 30 min, then judge and approve, before the 23:00Z beat),
or when `scheduledAt` is not today/tomorrow. A judge that errored, timed out or
had no token fails its own step, so it is never a refusal. A rescue draft that
is refused too is left open exactly as before (no loop). Uses
`SOCIAL_POSTER_PAT`, the identity of the existing approve dispatch and merge; an
empty token in apply mode fails the job loudly.

**Order and failure.** Close (without `--delete-branch`; a failed close stops
there, nothing dispatched), delete the branch, then dispatch. The Tree prompt
never says how a leftover remote `tree/draft/<date>` branch is handled and the
redraft reuses that name, so the branch must be gone first: a delete error is a
warning only if GitHub answers 404 for the branch afterwards, otherwise the job
fails with `PR #N closed, branch ... NOT deleted, Tree NOT dispatched`. A failed
dispatch fails the job with `PR #N closed, Tree NOT dispatched — dispatch
routine-tree-daily-draft.yml manually`.

**Overlap.** `routine-tree-daily-draft.yml` itself has no concurrency group, but
its `run` job goes through `routine-template.yml` (group `routine-<routine_name>`,
`cancel-in-progress: false`), so a rescue dispatch queues behind an in-flight
scheduled daily run rather than overlapping it. The event routine has its own
group and branch names, so it can run alongside without sharing a branch. Not
verified: what Tree does on a branch-name collision, which is why the branch is
deleted before the dispatch.

**Cost.** At most one extra Tree run per day: an Opus agent run of up to 75 turns
(30 min cap).

**Off switch.** Repo variable `SOCIAL_RESCUE_ENABLED=false` (on unless exactly
`false`; allowlisted in `scripts/ops/set-switch.mjs`).

**Alternatives.** Re-dispatching without closing (the open PR still counts the
beat as filled); retiring only via the 48h sweep (the status quo, loses the
day).

## 2026-11-11 — YouTube feed fetches fall back to the uploads-playlist feed; appearance-discovery stops failing on a YouTube outage

**Decision (Claude, reversible):** after a YouTube channel feed's retries end in
a 404/5xx, both pipelines try `videos.xml?playlist_id=UU…` once (same id with
`UC` -> `UU`; same entries and Atom shape, keyless). The worker does it in
`rss.ts` `parseFeed`, appearance-discovery in `feed-retry.mjs` `fetchAllFeeds`.
A failed fallback reports the original error. appearance-discovery no longer
exits 1 for channels that end in 404/5xx (including all 14): it prints a
`::warning::` and exits 0; parse errors, DNS/timeouts, 403 and 429 still exit 1.

**Why.** Issue #6773 and run 42939092805 (`0/14 channels ok`, red): YouTube
rejects runner IPs for hours; a red run nobody can act on is noise. The
playlist feed is a separate backend path, but it has not been observed during
an outage, so it may fail the same way; the exit change covers that case.

**Alternatives.** YouTube Data API (needs a key; owner rule is keyless). HTML
scraping (rejected). A persisted last-ok gate for appearance-discovery (the
workflow keeps no state between runs). Reverse by removing `fallbackOne` and
`splitFailures`.

## 2026-11-10 — A YouTube feed never fails the news cycle on its failure counter (amends the 3-consecutive escalation)

**Decision (Claude, reversible):** in `ingest-stage.ts` the "N consecutive
failures + no success in 3h" escalation is skipped for a source whose URL is a
YouTube `/feeds/videos.xml` feed and whose error is upstream (404/5xx/network;
a 403 is a block and still escalates). The 48h "no success" rule and
non-upstream errors still fail the run; the
counter is still written. One flag, one helper (`isYouTubeFeedUrl`, already in
`retry.ts`), three tests.

**Why.** YouTube's feed server answers 404 (sometimes 500) to every feed for
hours at a stretch — recurring since late 2025, no status page, and the feeds
themselves are fine afterwards. `retry.ts` already waits 20s/40s inside a cycle
for exactly this. On 2026-11-10 the stretch outlasted the 3-cycle escalation:
runs 02:40Z and 03:28Z exited 1 on `realErrors: 1` with every other stage green
(30 GNews items resolved), which is enough to file a "failed its last 2 runs"
alert for a condition nobody can act on. Measured from a home IP at 03:45Z: 7 of
8 sequential fetches 404/500, header `server: YouTube RSS Feeds server`; other
RSS sources 200 with the same UA. A red run must mean something to fix.

**Alternatives.** Disable the source row (loses the official channel entirely
and needs a DB write per flap). Raise the threshold globally (hides a real
outage on every other source). A `flaky: true` source config flag (needs a
migration to reach the live row; the URL test needs nothing). Reverse by
deleting the `knownFlaky` term.

## 2026-11-09 — Sub-confirmed stamp is a chip + footer note on every detail (amends 2026-07-19's "unmissable banner")

**Decision (Joey, 2026-11-09, in chat):** a reported/rumored item is stamped the
same way everywhere — a small dashed `role="note"` chip under the title and a
one-line explainer in the footer above the sources — on both the live news
detail (`CurrentItemDetail`, #6748) and the Vault moment detail
(`MomentDetail`'s `ConfidenceBanner` + new `ConfidenceNote`). The full-width
dashed box introduced 2026-07-19 ("UNMISSABLE … a rumor can never visually
pass as fact") is retired on both.

**Why:** Joey, reviewing the app: confirmed posts "looked excellent" and the
not-confirmed ones "still have the bad format … I want them both to look the
same." The box sat between the headline and the story and pushed the lead
below the fold on a phone; the honesty requirement is met by the chip (still
the accessible name screen readers and the parity harness key on) plus the
footer line, which together say the same words the box did.

**Alternatives considered:** keep the box on moments only (rejected — the
inconsistency is the complaint); drop the stamp below the fold entirely
(rejected — a rumor must still read as a rumor at a glance, so the chip stays
under the title). The "What's rumored" `RumorSection` and the era-card
"Unconfirmed" chip are untouched.

## 2026-11-08 — Video-first slice 3: `current_item.embed` + `media_kind` (architect call)

**Decision.** `current_item` gains a nullable `embed` jsonb (`{provider:'youtube', videoId, title?, channelId?, verifiedAt?}`) and `media_kind` text (`video`|`image`|`text`, check-constrained, default `text`, backfilled to `image` where `image_url` is set). A trigger derives `video` from a non-null embed and `image` from a set `image_url`, so existing writers need no change. No unified feed-item table; no automatic `video_work` rows. Readers expose both fields unchanged (no view exists; the row-level public-read policy covers all columns). `check-media-mix` counts `media_kind='video'` live items as video. Worker fill is slice 4, rendering slice 5. Reverse: drop the trigger, constraints and the two columns.

---

## 2026-11-08 — News significance policy: tiers, hold-not-skip, tier-aware cap, Opus judge (amends 2026-11-03)

**Owner ask (chat, 2026-11-08).** "Only important news, never noise real fans don't care about." The 2026-11-03 engine gates source quality, corroboration, dedupe, volume and prose, and nothing in it asks whether a story matters. A read of the 98 live tloas items found about 57% noise (gossip, other celebrities remarking on her, outfits, Travis game items, Grammy predictions, anniversaries, listicles).

**Decision.**
- Every candidate is tiered by significance. Tier 1 is official or Taylor-originated and fandom-wide (releases, tour, videos, her own statements). Tier 2 is a concrete development from a reputable source (verified charts and records, award nominations and wins, confirmed collaborations, official merch, on-record interviews, catalog and industry news). Tier 3 is noise and is never published.
- Owner rulings, final: (1) Travis or relationship news posts only when Taylor or Travis say it on record, never on anonymous sources. (2) Fashion and sightings post only when tied to a tier-1 or tier-2 event, for example her red carpet at an awards show she is nominated at. (3) Noise already live is retired (hidden, reversible), never deleted.
- A significance stage runs between pass A and the worth gate in `apps/worker/src/extract/run-extract-stage.ts`. It holds, it never skips: `quality_hold_reason` is `not_notable:<rule>` (deterministic layer) or `not_notable:judge` (LLM layer). No skip reason is added to `prompt.ts`.
- Layer 1 is pure and deterministic (`significance-rules.ts`, no I/O): anonymous-source relationship, wedding and baby stories, sightings and fashion with no tier-1/2 event, other celebrities remarking on her, Travis sports filler, listicles, anniversaries, net worth and jet items, "fans think" speculation.
- Layer 2 is a structured Opus 5.5 judgment, `{tier, reason}`, through the existing judge client, with the rubric above and `heat` (distinct host count) as an input. A judge error or exhausted budget defers the item for retry (fail closed).
- The result is stored in `current_item.significance_verdict` (`{tier, reason, model, at}`), additive migration.
- The daily text cap becomes tier-aware: tier 1 never capped, tier 2 capped at 4 per day, tier 3 never published. This replaces first-come-first-served for the 6-per-day cap of 2026-11-03 once wired.
- Rollout: the logic and calibration ship first with no live wiring. Wiring the live path and retiring existing noise are later slices. Acceptance on the labeled fixture set: at least 90% of NOISE held and at least 95% of IMPORTANT kept, across 3 runs.
- Slice S4 wiring (2026-11-08): the stage runs in `run-extract-stage.ts` only on the new-row branch, after the dedupe decision (merges, discards, dedupe holds and video attaches skip it), behind `NEWS_SIGNIFICANCE=off|shadow|on` (mirrors `NEWS_WRITER_V2`; unset is off). `news-worker.yml` ships `shadow`: every item is tiered, `significance_verdict` is stored, `significanceHeld`/`significanceDeferred`/`tierCounts` are logged (shadow counts what it would hold), and nothing is held or deferred. `on` holds tier 3 as a quality-hold row (`redline_ok=false`, `not_notable:<rule|judge>`), defers on judge failure through the v2 retry (fail closed, at most 3 attempts; on the final attempt a rule-based fallback applies: an official source is tier 1, two established hosts tier 2, else held as `not_notable:judge_unavailable`). Tier-2 items held by the daily cap are intentionally not republished (fewer, better posts), and switches the cap to tier-aware (`daily_tier2_cap` at 4 tier-2 per UTC day; tier 1 uncapped; the video attach path never reaches the cap). Rollback: `shadow` then `off`. Judge budget: own usage scope `significance`, 30 calls per run and 400 per day, each story judged at most once per run (a busy hour is about 10 clusters, so 3x headroom per run; layer-1 holds spend nothing).

**Why.** Tier is outlet quality, not story quality, so People, Elle and Billboard gossip clears every existing gate. Holding rather than skipping keeps the decision reversible and visible in the hold reasons.

**Alternatives considered.** A new skip reason in the Haiku prompt (rejected: skips are unrecoverable and the cheap model is the wrong judge of fan importance). Deterministic rules only (rejected: cannot judge "is this a development"). Reusing the unused classify `importance` score (rejected: never calibrated).

**Reversal.** The stage is a single call site; remove it and the hold reasons stop. Retired rows are restored by clearing the hidden flag.

Approved by: owner (chat, 2026-11-08). Design: architect (Fable) consult.

---

## 2026-11-08 — Shared voice system with layered registers (amends 2026-08-25 by constraint, not reversal)

**Decision.** News and social share one voice core (the rules in `docs/content-ops/editorial-voice-and-pipeline.md`: Taylor naming, AI-tell cut list, no fabrication, length discipline) and add a register on top.
- News register: third-person fan editor, as today.
- Social register: first-person fan gush stays allowed. It is constrained by the shared core plus an independent Opus judge.
- The judge for Tree's social drafts is a separate Opus call from the writer, never the writer grading itself.
- `social-tree-approve.yml` stays deterministic. No LLM runs in that workflow.

**Why.** The 2026-08-25 ruling (no human review before publish) stands. This adds a quality constraint inside the draft step and does not reintroduce a human gate. Shared rules stop news and social drifting apart.

**Alternatives considered.** One register for both (rejected: the owner wants first-person gush on social). An LLM check inside the approve workflow (rejected: it keeps the approval path deterministic and auditable).

**Reversal.** Drop the judge call from the drafting step; the voice core is additive.

Approved by: owner (chat, 2026-11-08).

---

## 2026-11-08 — Backfill `rewrite` mode with a snapshot of facts

**Decision.** `BACKFILL_MODE=rewrite` re-writes live v2 posts from their stored `facts` (no pass A) with the current writer, judge and gate. Before any write it snapshots the old copy, facts and writing score; it writes only if the facts hash is unchanged, keeps the old copy on any failure, and never retires. `restore-copy-snapshot` restores facts and score when the snapshot carries them.

**Why.** Force mode only handles rows without facts, so the ~98 live posts could not get the current fan-voice writer. Retiring noise is a separate step driven by the significance tiers.

**Alternatives considered.** Re-running pass A on live rows (rejected: it can change which event the row describes). Rewriting without a snapshot (rejected: not reversible).

**Reversal.** Run `restore-copy-snapshot`.

Approved by: owner (chat, 2026-11-08); PM call recorded here (reversible).

---

## 2026-11-08 — YouTube Data API key deferred, with a revisit trigger

**Decision.** No YouTube Data API key for now. This keeps the "Not doing" line of `docs/plans/2026-10-31-video-first.md` §6 and adds a trigger. Revisit when any of these is true: slice 6 ships; the weekly YouTube soft-miss rate exceeds 10%; or fan-shot footage is approved (Q4).

**Why.** The key is a spend/credential call and the current supply path works. The trigger names the evidence that would change that.

**Reversal.** Not applicable; nothing is built.

Approved by: owner (chat, 2026-11-08).

---

## 2026-11-03 (amendment 3, dated 2026-11-04, owner) — News posts: fan-voice sentences

**Decision.** This amends the news post quality engine entry below. Owner, 2026-11-04: "a fan would add their opinion" … "'Honestly, this is the most Taylor thing she's done all year' is a great example, we want that to be allowed." The rule becomes: every fact needs a source, but not every sentence needs a fact.
- Sentences carrying no factual claim may have empty refs. These are opinion, reaction, transition and callback-to-feeling sentences.
- Cap: at most 2 per post, named constant `MAX_VOICE_SENTENCES = 2`.
- They must be warm or affectionate fan takes. Never insult or mock real people.
- They must not assert any checkable fact: no numbers, dates, records, superlatives of fact, quotes, or events.
- Grounding is judged on factual sentences only.

**Enforcement.**
- Gate: empty refs no longer fail `uncited_sentence` or `citations_missing`. New failures `too_many_voice_sentences` (count over the cap) and `voice_sentence_has_fact` (an empty-refs sentence with a digit, month name, 4-digit year, quoted span or outlet/credit pattern). Every paragraph still needs at least one cited sentence.
- Judge: grounding scores only sentences that state facts, and an empty-refs sentence that smuggles a fact is a grounding problem. A well-placed genuine fan reaction helps earn a voice 5; wire-service register with no personality caps voice at 3; opinion that insults or mocks a real person fails voice.
- Calibration: two gold drafts gain a voice line, and two negatives are added (`neg-voice-smuggled-fact`, `neg-voice-mean`). The Amendment 1 acceptance rule is unchanged and applies to the new set.

**Why.** Posts that read as wire copy lack the fan-site personality that is the product's differentiator. The deterministic guard is a cheap backstop; the judge is the real check.

**Reversal.** Revert the commit; the cap and guard are one constant and one check.

Approved by: owner (chat, 2026-11-04).

---

## 2026-11-03 (amendment 2) — News writer pass B moves to Opus 5.5

**Decision.** Pass B uses `claude-opus-5-5` instead of `claude-sonnet-5-5`. Writer caps drop from 60/run and 200/day to 40/run and 150/day, per the architect's switch plan.

**Why.** The bake-off ran on the 31-item kit (`scripts/news/fixtures/writer-eval-kit-dry2.jsonl`), scored by the calibrated Opus judge:

| Writer | Pass | Voice >= 4 | Grounding >= 4 | non_repetition >= 4 | Run |
|---|---|---|---|---|---|
| Sonnet | 9/31 (29%) | 10 | 20 | 24 | 41749205871 |
| Opus | 17/31 (55%) | 25 | 20 | 25 | 41749210452 |

- The architect's switch rule was ">= 2x Sonnet's pass rate". The result is 1.9x, just under the bar.
- The PM switched anyway. The owner said quality comes first and tokens are plentiful, the 2x margin was mainly a budget guard, and the voice gap is decisive.
- Opus's remaining holds are mostly grounding (6). That is the next lever.

**Reversal.** One constant in `apps/worker/src/extract/writer-client.ts`.

Approved by: PM (reversible); follows the owner's quality-first direction.

---

## 2026-11-03 (amendment) — News quality judge: Opus 5.5, rewritten rubric, calibration gate

**Decision.** This amends the judge in the entry below.
- **Model:** the judge moves from Haiku to `claude-opus-5-5`. Sonnet is a candidate in the blind writer comparison (#6572), so using it as judge would invite self-preference.
- **Pass rule:** `grounding >= 4 AND voice >= 4 AND context >= 3 AND non_repetition >= 3`, replacing "all >= 4". `writing_score` is the sum (4-20), and its DB check is widened.
- **Rubric:**
  - the headline is out of the judge's scope (pass A writes it);
  - `OBSERVED_ON` is given, so "today" and "this week" are judged against the story date;
  - lead teaser plus body detail is not repetition, but a third mention is;
  - required outlet credits are never docked;
  - one or two figurative phrases are fine;
  - per-score anchors;
  - no gold exemplars in the prompt.
- **Calibration gate:** `scripts/news/calibrate-judge.mjs` runs before any judge change ships, using fixtures in `apps/worker/src/extract/__fixtures__/judge-calibration/`. A judge model passes only if:
  - gold drafts pass across 3 runs, with at most one non-grounding miss in all 15 judgments and zero grounding misses;
  - 5 targeted negatives fail on their expected dimension;
  - at least ceil(n x 26/31) legacy posts fail (26 of the current 30).
- **Caveats:**
  - The gold set was revised against Opus during R2-R6, so it is partly circular; the negatives and legacy are the independent signal. Add a held-out gold item at the next judge change.
  - `writing_score` rows written before this change hold the old 1-5 minimum, and rows after hold the 4-20 sum; never compare across the change.

**Why.** The Haiku judge failed 5/5 PM-written gold drafts for out-of-scope reasons. It docked the headline, read teaser-then-detail as repetition, and treated required attribution as wire copy.
- **Calibration R1 (all three models):** no model accepted. Gold per run was Haiku 0/0/0, Sonnet 1/1/1 and Opus 1/1/2. Negatives were 4/5 for each and legacy 30/30 for each.
- **R2-R6 (fixture and rubric fixes):** Opus settled at gold 14/15 per round, negatives 5/5 and legacy 30/30. Every remaining Opus gold miss was valid (ungrounded phrases, a context item dated after the story) or a borderline voice score on a thin story. Haiku stayed at 1/5.
- **Gold rule:** the original "5/5 on all 3 runs" rule was amended to tolerate one non-grounding miss in 15, because a single borderline voice call is run-to-run variance. Grounding misses are still never tolerated.

**Alternatives.**
- Haiku plus rubric fixes: calibrated at 1/5 gold, so rejected.
- Sonnet as judge: rejected over self-preference in #6572.
- Lowering the voice bar to 3: rejected, because voice is the fan-site differentiator.

**Reversal.** Revert the commit. The calibration gate re-runs any change.

**Open follow-ups.**
- The context pack must exclude moments and prior items dated after the item's `observed_on` (an anachronism risk for backfill).
- Wire id/merged_into/url into the context-pack self-exclusion (#6592).
- Re-judge the 31 Sonnet and 31 Opus tune drafts, then apply the writer switch rule (Opus only if its pass rate is at least 2x Sonnet's).

Approved by: architect (Fable) consult 2026-11-03 14:20; the calibration rule amendment by the PM (reversible), recorded here.

---

## 2026-11-03 — News post quality engine: two-pass writer, writing gate, 30-day dedupe, daily text cap, snapshot backfill (owner-ordered; architect consult)

**Owner asks (chat, 2026-11-03).** News posts read as flat summaries with no fan voice or context, are too short, and repeat the headline and lead in the body. They also have no image inside the post and show bare link icons. "We must ensure the quality of our posts remains high, and the balance of text to video stays solid." Fix every existing post and the engine. Video-first answers: Q1 demote news, plus a pinned "This week's news" section (rolling 7 days) at the top of the feed that replaces the egg doorway card. Q2 yes, Q3 yes, Q4 no, Q5 nypost.com images yes.

**Decision.**
1. **Two-pass writer.**
   - Pass A (Haiku, `apps/worker/src/extract/prompt.ts`) stops writing prose. It emits a `facts` list (`claim`, `attribution`, `confidence`, at most 8) plus a headline, category and status hint. The facts go into a new nullable `current_item.facts jsonb`.
   - Pass B (`claude-sonnet-5-5`, through the same subscription `callWorkerClaude`) writes the copy from the facts plus a small vault context pack: era summary, up to 5 related era moments, and up to 3 related current items from the last 30 days. It produces:
     - `summary`, now the lead: 2-3 sentences, 200-400 characters, the hook and why it matters, no outlet names.
     - `detail`, now the body: 150-280 words covering what happened, the context or era tie-in, and what to watch.
   - Every body sentence cites a fact or a context item. The writer never sees article text.
   - Columns are kept and only their roles change. The body floor goes from 60 to 120 words.
2. **Rejection.**
   - A deterministic "worth a post" floor comes before pass B. A post needs one of: an official or established source; at least 2 distinct hosts; or a confirmed release, tour or appearance. Otherwise it is held as `below_tier_floor`.
   - Deterministic writing checks run inside `evaluateCurrentItemQuality`:
     - hedge words: at most 2 in the body, none in the lead;
     - lead/body 4-gram overlap below 0.25;
     - headline/lead overlap below 0.7;
     - the voice doc's AI-tell list;
     - each outlet named at most once;
     - substance;
     - full citations.
   - A Haiku rubric judge then scores voice, context, grounding and non-repetition, each 1-5, and requires 4 or more on all of them.
   - Failure triggers one rewrite with the reasons, then a hold (`writing_quality:<reason>`). Nothing gets a third call.
   - A deferred writer means hold. Pass-A text never ships.
3. **Duplicates.**
   - The same-event window goes from 7 to 30 days.
   - The shortlist becomes lexical top-5, plus rows sharing at least 2 entities, plus rows sharing a normalized fact.
   - Vault moments within ±14 days and videos join the gate as read-only candidates.
   - Merges stop rewriting prose: they append facts and re-run pass B, which ends the "same facts twice" shape.
4. **Balance.** A worker-side cap of 6 image+text items per day for the current era, measured by `writing_score`, with the rest held as `daily_text_cap`. In the feed, news lives in the pinned 7-day section and leaves the main stream. `check:media-mix` becomes a CI floor of 15% video on `supabase/seed/content/**` PRs, with tloas exempt until video supply lands.
5. **Backfill.**
   - `backfill.ts` gains `mode: 'force'`. Before any write it snapshots the old copy into a new append-only `current_item_copy_snapshot` table, with a restore script.
   - A dry-run artifact (old versus new) is reviewed on a 20-row sample before the live run. At the writer cap this takes 2 nightly runs.
   - Rows that fail the floor, or are now duplicates, are held or merged, never deleted.
   - Rows older than 10 days are left alone.
6. **Model budgets (cost model).**
   - Haiku extract: unchanged at 150 per run and 600 per day.
   - Writer (Sonnet): 60 per run and 200 per day, at most 2 calls per published item (write plus one rewrite).
   - Judge (Haiku): one call per candidate.
   - Everything runs on the owner's Claude subscription token, which is rate-window bound and not metered. All of it is worker-side and never in a request path. Exhausting a budget holds the item and never ships weaker text.
7. **Local compute (Qwen)** is used for the migration, regex and test tables, the cap plumbing and an offline eval harness. It is never used for production copy, judge verdicts or backfill writes.

**Why.** The defect is structural: one call writes three fields from one input, nothing checks repetition or voice, and the floors are length-only. A facts list makes grounding and repetition checks mechanical. Snapshotting makes the backfill reversible.

**Alternatives.**
- A bigger single-pass prompt on Sonnet: it fixes voice but not repetition, and it can't be audited.
- New `lead`/`body` columns: these touch five areas of code and are expensive to reverse.
- Embeddings for dedupe: a new dependency, and facts plus entities cover it.

**Reversal.**
- Schema changes are additive.
- Prompts and gates revert by commit.
- Rewritten copy restores from `current_item_copy_snapshot`.

Approved by: Joey (direction, 2026-11-03 chat). Design: architect (Fable) consult, logged in STATE.md.

---

## 2026-10-21 — Tree daily: deterministic self-approve backstop + max_turns 75

**Decision.** `routine-tree-daily-draft.yml` raises `max_turns` 50 to 75 and gains an `approve-backstop` job (`if: ${{ !cancelled() }}` after `run`, so a manual cancel never dispatches approval; read-only job permissions, the dispatch uses the PAT) that finds today's open `tree/draft/<UTC date>` PR (label `tree`, Tree-identity author), skips if it has no `social/queue/*.json` or a `social-tree-approve` run already started since the PR opened (within 2h), and otherwise dispatches `social-tree-approve.yml --ref main -f pr=<n>` with `SOCIAL_POSTER_PAT` (the same token and `sffan15-sys` identity as the agent's `GH_DISPATCH_TOKEN`). Every gate in the approve workflow is unchanged (dispatcher/author identity, file allowlist, check-drafts, 48h `scheduledAt`, `SOCIAL_FREEZE`); only who triggers it changes. The prompt's step 7 still tells the agent to dispatch it itself.

**Why.** Supersedes the 2026-09-07 rejection of a higher cap. Evidence: draft days need 50-59 turns (runs 39219334673 at 59, 39629911984 at 51, 39136105315 at 51); no-draft days take about 18. The cap was killing approval (step 7 is the last step), not drafting: on 10-18 (39136105315) and 10-21 (39629911984) the PR opened but was never approved, so posts sat unapproved.

**Alternatives.** Raise the cap only (still fails on a long day); reorder the prompt to approve earlier (approval must follow a clean checker, which is late by nature).

**Reversal.** Revert the commit.

Approved by: not yet — reversible.

---

## 2026-10-18: retire the hot_thread daily scan (founder); Reddit discovery = awareness lane; reply_to_us kept

`community-scan.yml` loses its schedule (manual dispatch kept) and `COMMUNITY_SCAN_ENABLED` is set false; scan code is untouched. `routine-community-answerer` and `community-mailer` exclude only Reddit `hot_thread` (`platform.neq.reddit,kind.neq.hot_thread`; Facebook export leads are also `hot_thread` and keep flowing); answerer max_turns 80 to 50. Leftover Reddit `hot_thread` rows are never drafted or mailed (no data migration). `community-inbox` and the awareness lane are unchanged. Reversal: restore the cron, set the variable true, and revert the two filters.

Approved: Joey (2026-10-18).

---

## 2026-10-18 — All Reddit leads go to #tree-reddit (founder)

`mailerRouteFor('reddit')` now returns `tree-reddit` (was `tree-main`); the reaction poll keeps its `tree-main` fallback for older cards. Approved by the founder; reverts with one line.

---

## 2026-10-17 — Qwen second opinion: queue plus home poller (architect #15, founder-approved)

Reply cards get a second drafted reply from the founder PC's local Qwen. `engagement_lead` carries a `qwen_*` queue; `scripts/home/qwen-second-opinion/poller.mjs` runs every 5 minutes on the PC, stores the draft; the cloud `community-reaction-poll` job (which already holds the bot token) posts it under the card, so the PC needs no Discord token. No inbound exposure of the home gateway, no cloud fallback (D1: no Anthropic API); an unreachable Qwen leaves rows pending. Existing rows were backfilled to skipped so old cards are not flooded. Reversible: remove the scheduled task.

---

## 2026-10-17 — Mood Chat and Clownbot keep the paid Anthropic API key (HA #132 = keep)

An explicit, reversible exception to D1 ("no Anthropic API at all"): Mood Chat and Clownbot answer readers live from apps/web, which cannot run the Claude subscription, so they keep `ANTHROPIC_API_KEY` (one model call per reader message). Everything else stays off the API.

**Cap.** Global per-UTC-day call cap, already durable (`usage_daily` scopes `mood-chat-global` / `clown-chat-global`, `usage-db-gate.ts`) with an in-process per-instance floor: 200 calls/day each, 400 combined. `LLM_WEB_DAILY_CAP` overrides the per-feature number. Over the cap both features degrade to their keyword / rule-based replies and never error to the reader. Clownbot also keeps its per-user cap; Mood Chat its per-IP rate limit. Kill switches `MOOD_MODEL_DISABLED=1` / `CLOWN_MODEL_DISABLED=1` unchanged.

**Visibility.** Each paid call writes an `llm_usage` row (callers `web-mood-chat`, `web-clownbot`, provider `claude`), best-effort.

**Reversal.** Unset `ANTHROPIC_API_KEY`; both features fall back to the free paths.

Approved: Joey (HA #132, 2026-10-17).

---

## 2026-10-15 — Status replies use a fail-open Jev intent gate (P1-12)

**Decision.** Seven common status-page questions are answered from the page's live deterministic sources after a Jev Choice reaches 0.72 confidence. A missing key, Jev failure, low confidence, unavailable required source, or free-form request always runs the existing Sonnet status agent unchanged.

**Why.** Common read-only questions do not need an agent turn, while the fail-open boundary preserves today's behavior for every uncertain or action-taking request. Jev usage is written to the Actions step summary; the key is never logged.

**Approved by.** Automation pipeline overhaul plan P1-12; reversible implementation detail owned by the engineering agent.

---

## 2026-10-15 — Push go-live safety uses a six-hour Instant horizon and a fail-closed delivery ledger

**Decision.** Instant notification sends are limited to events created within the previous six hours, except that a quiet-hours-held device gets six hours from the hold's end; the router query is bounded to the preceding 30 hours. Delivery completion is tracked per device, so another device receiving an event cannot consume that hold. Every provider-accepted push path halts after a failed delivery-log or required sent-marker write and attempts to engage `PUSH_FREEZE`; halting does not depend on that freeze write succeeding. Every authorized run first writes the `dispatch_heartbeat` ops-switch row and sends nothing if the write fails. Only the owner may lift the freeze. The auto-cooldown pass stays disabled until native notification-open tracking exists. Every authorized dispatch logs one aggregate, non-identifying per-pass summary, including configured 503 exits.

**Why.** The P0-21 audit reproduced stale 25-day sends, quiet-hours holds lost after another device received the event, repeated sends every 15 minutes after ledger/marker failures, a failed freeze write allowing later passes and the next tick to resend, native cooldown downgrades based on permanently missing open signals, and invisible pass errors. The heartbeat also gives P0-21c a durable liveness signal. These controls make the initial internal push audience fail closed without deleting stale events from the inbox.

**Alternative rejected.** Expiring old event rows or globally marking an event complete after its first delivery. Both erase valid inbox/quiet-hours behavior. Claim-before-send with a unique per-device ledger remains the redesign target, but it requires a schema change beyond this must-fix bundle.

**Approved by.** P0-21a brief and PM touch-set correction, 2026-10-15.

Known residual: if the provider accepts a push and the process dies before any database response, that push can be sent again on the next tick. Exactly-once delivery needs a claim-before-send schema (deferred to the notifications redesign project).

---

## 2026-10-15 — Marjorie ops uses deterministic signals plus a fail-open Jev gate (P1-11)

**Decision.** The three-hourly ops routine collects watchdog alerts, main-branch red workflows, stuck PRs, held content, chase work, and trusted ops-fix candidates in deterministic code. It must run for an unhandled watchdog alert open over 12 hours, a red main run of a `routine-*` or deploy workflow, prod-smoke or founder-facing alerts, chase work, and trusted ops-fix work. Jev answers one Noul only for signals not covered by those rules; raw probability `>= 0.7` sends those items to Sonnet, while no flagged items skips it. A missing key, unreadable source, Jev error/timeout, or precheck crash runs the full pre-P1-11 prompt. The step summary labels deterministic items `must-run`. The gate uploads a default fail-open artifact before checkout and overwrites it after a successful precheck, so an early gate failure cannot strand the reusable job without its input. The existing deterministic auto-defer stays separate and trusts markers from `AUTO_DEFER_AUTHOR=sffan15-sys`.

**Why/cost.** This removes the programme's largest routine-token source without letting the optimization reduce ops coverage. Jev input is compact (at most 500 characters per signal) at the shared client's $0.042/million input-token rate; Sonnet remains the fallback and the watchdog's 24-hour alert remains the backstop. Approved by programme item P1-11; reversible by reverting the gate.

---

## 2026-10-15 — Kevin radar uses a fail-open Jev classifier (P1-12b)

**Decision.** Kevin's Stream 3 radar performs the prompt's 70-minute comment read, author/label filtering, staleness check, read-cap guard and seen-marker dedupe in code. Jev assigns only fixed kind and severity choices at confidence >= 0.72; decisions-needed answers, unclear or inconsistent classifications, missing credentials, and every read/model/publish error run the unchanged Claude agent. Confident findings keep the existing `Kevin Review Radar — YYYY-MM-DD` issue, marker and Tier-2 trailer contract.

**Why.** Mechanical polling and dedupe do not justify an agent session, while fail-open preserves the current judgment path and prevents partial classification from silently dropping comments. This is reversible by removing the first workflow job.
>
## 2026-10-15 — Tidewatch primary-source identity and GDELT recall (P1-08)

**Decision.** `taylorswift.com` and its subdomains are official. Label and press
hosts (`republicrecords.com`, `umusic.com`, and `universalmusic.com`, including
subdomains) count as official only when the URL path carries a case-insensitive
Taylor marker: `/taylor-swift`, `/artists/taylor-swift`, or `/taylorswift`.
YouTube qualifies only for channel id `UCqECaJ8Gagnn7YCbPEzWH6g` on a `/channel/`
or channel-RSS URL; bare `youtube.com` and watch URLs do not. Ticketmaster qualifies
only for Taylor's `1094215` or `K8vZ9175dV7` in `/artist/<id>`,
`/attractions/<id>`, or the `attractionId=<id>` query parameter. Bare Ticketmaster,
other paths/query parameters, and other attraction ids do not. A story with an
official source becomes tier `official` under the corroboration rule.

**Alternatives considered.** A domain-only label/press rule was rejected as too
broad because unrelated artists share those hosts. GDELT was excluded on recall:
the 2026-10-15 probe returned HTTP 429 and zero usable items while Google News RSS
returned 101.

**Decided by:** PM (reversible), 2026-10-15.

---

## 2026-10-15 — Scripted Claude calls use one capped headless runner (P1-09)

**Decision.** Scripted callers use `scripts/lib/claude-call.mjs` for one never-throwing Claude Code print-mode call on subscription tokens. With Claude Code **2.1.300**, the verified invocation is `-p --output-format json --safe-mode --setting-sources "" --strict-mcp-config --mcp-config '{"mcpServers":{}}' --tools "" --no-session-persistence --model ... --system-prompt ...`, plus `--json-schema` when requested. It runs from a fresh empty temporary directory and removes it afterward. `--system-prompt` replaces rather than appends; safe mode and the explicit empty settings, MCP, tools, and cwd controls prevent project/user customization from entering the call. The child receives only the OS bootstrap allowlist plus the selected `CLAUDE_CODE_OAUTH_TOKEN`; API/auth keys and the unselected backup token are excluded. Per-run call and estimated-input caps still apply before spawn. The routine limit gate's existing issue reset reader supplies current primary/backup resets; a newly detected weekly or five-hour primary limit retries once on the backup for P0/P1, while P2/P3 stop as unavailable. Five-hour detection is implemented end to end by `re-spawns a P0 five-hour session limit with the backup and returns ok` and `returns unavailable for a P2 five-hour session limit without the backup`. The runner returns a parsed weekly reset but never writes the tracking issue.

**Measured result.** The original smoke reported 19,116 combined input and 162 output tokens in 10,724 ms, but the old logger did not preserve the three input counters. Reproducing its old invocation on the same 1,900-token fixture used 2 input + 27,633 cache-creation + 0 cache-read = **27,635 total input**, 193 output, in 7,517 ms. The final isolated runner used 2 + 6,647 + 0 = **6,649 total input**, 61 output, in 2,748 ms. A diagnostic with `--json-schema` removed still used **6,156 total input** (2 + 6,154 + 0), so structured output accounts for only 493 tokens and the OAuth-compatible Claude Code harness sets the remaining floor. The only documented stronger minimizer, `--bare`, cannot be used because version 2.1.300 explicitly disables OAuth/keychain authentication in that mode.

**Why.** This implements the owner's revised D1 without the Anthropic API, cache controls, Batch API, or dollar caps, while removing avoidable CLI context. The measured floor remains above the architect's 5K alarm, so batching remains necessary for amortization.

**Usage-ledger gap.** Each physical CLI attempt reports an `llm_usage`-shaped row with provider `claude-subscription`, token class, input/output/cache-read tokens, and one call. The current table has no JSON/meta or cache-creation column, so cache-creation input stays in the returned usage but is deliberately absent from the DB row. Its current provider check also does not yet admit `claude-subscription`; the separately owned DB follow-up must align that constraint before a Supabase-backed logger is connected. No migration is part of P1-09.

---

## 2026-10-14 — Tidewatch data model (P1-02)

**Decision.** Tidewatch owns five service-role-only tables: `watch_item` for seen-content fingerprints and counts, `watch_decision` for the complete classification/action audit trail, `watch_cursor` for per-source collection progress, `story_timeline` for the timestamps used to measure detection and publishing SLAs, and `llm_usage` for per-caller provider/model/token usage and estimated cost. Noise items expire after 30 days, other seen items after 180 days, and shadow decisions after 365 days; timelines and usage rows are retained (implemented in a follow-up; not in this PR).

**Why.** A dedicated seen store makes exact and near-duplicate detection independent of source-specific schemas. A separate decision ledger preserves what Tidewatch decided and why, story timestamps make speed measurable, and the usage ledger gives later cap and scorecard work one provider-neutral source of truth. The closed source vocabulary is `official`, `news`, `youtube`, `intake`, `merch`, `reddit`, `facebook`, `theory`, `social`, and `moment`; adding a source requires a migration. Facebook items are fingerprint-only: their `excerpt` is always null, while every other excerpt is capped at 2,000 characters.

**Alternative rejected.** Reusing `news_raw_item` and `events`. Those tables cover only parts of Tidewatch's inputs and outputs, have different retention and access contracts, and would couple the cross-pipeline collector to schemas owned by the news and notification lanes.

**How to reverse.** Stop Tidewatch writers and the retention job, export any ledger history that must be kept, then drop `watch_decision`, `watch_item`, `watch_cursor`, `story_timeline`, and `llm_usage` in a follow-up migration. Reverting the application commit alone is sufficient before the tables contain data.

**Approved by.** Programme plan P1-02; reversible implementation detail owned by the engineering agent.

---

## 2026-10-14 — Tidewatch D1: no Anthropic API; every model call runs on the owner's Claude subscription through Claude Code (revised by the owner from the planned four pools)

**Decision (Joey, in chat, 2026-10-14; D1 of the nine Tidewatch owner decisions, plan §H, `docs/plans/2026-10-14-automation-pipeline-overhaul/plan.md`, PR #5813).** No Anthropic API at all. Every model call runs on the owner's Claude subscription (`CLAUDE_CODE_OAUTH_TOKEN`) through Claude Code itself; a subscription token is not an API key. That covers agentic routines and scripted one-shot calls alike: the Haiku fallback, the Sonnet verifier, the voice critic, merch vision, replay labels, and today's `ANTHROPIC_API_KEY` callers (news-worker, theory-miner, merch audit).
- When the limit is tight, the news worker and the breaking-news checks get first claim.
- When the primary token hits its weekly limit, runs switch automatically to a backup subscription token, secret `CLAUDE_CODE_OAUTH_TOKEN_BACKUP`. Which plan backs it up is the owner's choice (HUMAN-ACTIONS #127).
- Unchanged: Jev prepaid (`TYPESAFE_API_KEY`) for routing; Codex for building.

**Changed by the owner from the plan.** The plan (§D.2) recommended four pools: OAuth for agentic routines only; the existing metered `ANTHROPIC_API_KEY` for capped scripted Haiku/Sonnet 5.5 calls under a Console monthly limit; Jev for routing; Codex for building. The owner replaced that with the answer above.

**Alternative rejected.** The four-pool answer, i.e. metered Anthropic API spend for scripted calls.

**Why.** The owner's call: no Anthropic API. Consequence: scripted calls now draw on the same weekly limit as the routines, which is what the first-claim order and the backup token are for.

**What it changes.** The shared direct-call Claude wrapper (P1-09) runs through Claude Code on the subscription, not the metered API. The existing `ANTHROPIC_API_KEY` callers migrate (new item P1-28). Replay labels no longer use the Batch API. Weekly-limit detection (P0-01) carries the news-first priority and the automatic switch to the backup token. The Console spend cap (OA-3, P0-18) is moot and dropped.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D2: Codex is the default builder for the Tidewatch programme only; Austin stays a Claude routine

**Decision (Joey, in chat, 2026-10-14).** Codex is the default builder for this build programme only. Austin stays a Claude routine. The home Codex worker (P1-13) is dropped. No amendment to the Projects-root Codex rule is needed: the programme's `OPERATING-MODE.md` (plan folder, PR #5813) carries the rule. Claude reviews every Codex PR. Social code stays Claude-only.

**Alternative rejected.** The plan's recommendation: Codex default for non-social Swift2 code in general, a Codex worker on the owner's home machine replacing Austin, and an amendment to root rule j making Codex the default regardless of the limit threshold.

**Why.** The plan's case for Codex (about twice the budget, §D.3) holds for the build; the owner bounded it to this programme, so no machine-wide rule, standing worker or Austin change outlives it.

**What it changes.** P1-13 and Austin's retirement are dropped, so the plan's estimated Austin saving (§D.1) does not happen. P0-14's "propose the rule j amendment" step is void. Codex lanes in the plan stay Codex; social lanes stay Claude.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D3: a home Reddit reader (headless, anonymous, read-only, slow) with the GitHub RSS scan as automatic fallback

**Decision (Joey, in chat, 2026-10-14).** Reddit is read by a home reader on the owner's home machine: headless browser, anonymous, read-only, slow. The GitHub RSS scan stays as the automatic fallback. No relay, no key, and it never logs in. The home machine may run home tasks 24/7.

**Alternative rejected.** A residential relay (`HOME_RELAY_URL`, named as the next anonymous option in the 2026-10-01 no-key entry and in the 2026-10-06 concert-photo entry). A Reddit API key was already barred for good (2026-10-01).

**Why.** Most GitHub-run fetches hit 429 and RSS carries no scores; a home reader fixes both with no new Actions secret and no Hermes work (plan §H).

**What it changes.** P1-15 builds the reader. The relay option in the two entries above is not pursued. The no-key rule is unchanged.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D4: confirmed critical work news may auto-publish to site, push and social

**Decision (Joey, in chat, 2026-10-14).** Confirmed critical work news may publish automatically to the site, push and social once the code fact-check (plan §B.4) and a Sonnet 5.5 verifier agree. The notification governor is unchanged. Safety: a kill window (5 minutes, every push tier) and freeze switches (`TIDEWATCH_FREEZE`, `SOCIAL_FREEZE`, `PUSH_FREEZE`). Go-live is staged by class, and only after a drill whose result Joey sees.

**Alternative rejected.** Keeping breaking news on the normal path, with a human or a scheduled routine between detection and publication, which cannot meet the 60-minute target.

**Why.** It is the only way to hit 60 minutes without the owner on the path (plan §H); two independent checks must agree before anything acts.

**What it changes.** P2-03 (fact-check), P2-04 (site), P2-05 (push), P2-06 (social), P2-12 (drill) and P2-13 (staged go-live) proceed. The push safety work (P0-11) lands first. The social half needs the guardrail 1 amendment in the rulings PR (D6).

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D5: confirmed-only personal-life news on the live feed and push; opt-in "Baby Watch: official announcements only"

**Decision (Joey, in chat, 2026-10-14).** Guardrail 4's confirmed-only personal-life carve-out (2026-09-01, `D1=A`) extends from social captions to the site's live feed and push, under the strict code bar (plan §B.4 step 5: an official post, or a rep statement quoted by a tier-1 outlet, or two tier-1 outlets stating it as fact) plus a 10-minute re-check that the sources still say it. A new opt-in push, "Baby Watch: official announcements only", fires only on a confirmed pregnancy or birth announcement. No rumor, countdown or clue content. The private-life theory ban stays. This goes live last, and only after the owner merges the rulings PR (`docs/social/guardrails.md`, `NOTIFICATIONS_SPEC.md`).

**Alternative rejected.** Keeping the carve-out social-only, so the site and push stay silent on confirmed personal-life news (the plan's safe default).

**Why.** It carries the owner's 2026-09-01 line (confirmed is news, speculation is never covered) to the surfaces Tidewatch now publishes to, with a stricter bar than social's.

**What it changes.** P2-05 adds the `baby_watch` category; the fact-check carries the personal-life bar and the re-check. The rulings PR amends guardrail 4 and the notifications spec. Until it merges, personal-life news stays off the site and push.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D6: a breaking campaign type on social, up to 2 extra posts per platform per day

**Decision (Joey, in chat, 2026-10-14).** A new breaking campaign type: up to 2 extra posts per platform per day, one Sonnet 5.5 draft, a `tree-auto` stamp, immediate dispatch. Instagram and X still post as a pair.

**Alternative rejected.** Breaking news inside today's poster caps (1 per run, 1 per platform per day).

**Why.** Today's caps make a 60-minute social target impossible (plan §H).

**What it changes.** P2-06 builds the fast path. The rulings PR amends guardrail 1's caps for the breaking type only; the signed stamp, `SOCIAL_FREEZE` and the 48-hour staleness rule are unchanged.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D7: the Facebook export stores post permalinks and reads the owner's activity log; daily for the top 3 groups

**Decision (Joey, in chat, 2026-10-14).** The Facebook export stores post permalinks and reads the owner's own activity log. The new activity-log data stores no member names and no verbatim quotes; existing Facebook export rules — the hashed-authors guarantee (2026-08-25) and the 80-char engagement_lead excerpt (2026-10-04) — are unchanged. Cadence: daily for the top 3 groups, weekly for the rest. Comments stay hand-posted.

**Alternative rejected.** Weekly exports for every group without permalinks (status quo).

**Why.** Weekly exports arrive after the conversation is over; this is the smallest risk increase that fixes it (plan §H).

**What it changes.** P1-16 adds permalinks, the activity-log read and the daily cadence. The hashed-authors guarantee (2026-08-25) is unchanged; nothing in the export posts or comments. The 80-char excerpt rule (2026-10-04) is also unchanged.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D8: recurring merch spend: scheduled E6 twice a week ($3 per run, 5 paid searches) and weekly fan-made auto-curation

**Decision (Joey, in chat, 2026-10-14).** Merch E6 runs on a schedule twice a week, capped at $3 per run and 5 paid searches. Fan-made merch is auto-curated weekly. Scheduled runs need no typed confirmation.

**Alternative rejected.** The status quo, where every E6 step needs a manual trigger.

**Why.** Nothing has matched since 2026-08-31 because every step needs a manual trigger (plan §H).

**What it changes.** P1-19 schedules E6 under the caps; P1-20 adds the fan-made auto-curation lane. This entry is the owner's approval of the recurring spend.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-14 — Tidewatch D9: merge #5484 once a Hermes session confirms the Hermes Tree and Marjorie loops are live

**Decision (Joey, in chat, 2026-10-14).** PR #5484 merges once a Hermes session confirms the Hermes Tree and Marjorie loops are live (HUMAN-ACTIONS #125).

**Alternative rejected.** Merging before the loops are confirmed (Tree and Marjorie could go dark), or keeping both sides running indefinitely.

**Why.** About 1,950 Sonnet-equivalent turns a week (estimate) leave the Swift2 pool when #5484 retires the Swift2 routines Hermes replaces (plan §D.1); confirming first means nothing goes dark.

**What it changes.** P0-16 carries the check and the merge. Until #5484 merges, Tidewatch routine edits touch only routines #5484 keeps.

**Approved by.** Joey (owner), in chat, 2026-10-14.

---

## 2026-10-09 — Routine `disallowed_tools` input: `allowed_tools` only preapproves, so file-write tools are removed explicitly on read-only routines (#4218)

**Decision.** `routine-template.yml` gains an optional `disallowed_tools` input
(space-separated bare names, default empty = no flag, no behaviour change) that
appends `--disallowedTools '<value>'` to `claude_args`. `allowed_tools` is
documented as a preapproval list only. Set to `Write Edit NotebookEdit Task` on
`routine-fable-strategy-update`, `routine-laura-a11y-walk`, `routine-nils-walk`.

**Why.** `--allowedTools` preapproves; it does not restrict, and the project
`.claude/settings.json` (`acceptEdits`, allow Write/Edit/Task) loads inside
routines, so omitting Write/Edit from `allowed_tools` was never a block.
`--disallowedTools` with a bare name removes the tool from context and wins over
allows. These three prompts/charters never use Write/Edit/Task (fable writes via
a Bash heredoc; Laura and Nils are read-only by charter).

**Deliberately not changed.** `marjorie-*` (triage, weekly-review, ops,
status-reply, chat) and `tree-*` are left for the Tree/Marjorie chat rework;
`kevin-radar` left for doubt about doc edits in its Step 3. Next steps from #4218
(`--setting-sources`, `--tools`, scoped Bash) remain open.

**Revert.** Delete the `disallowed_tools:` line from a caller, or the input and
its expression from the template.

---

## 2026-10-09 — Runner prompts follow the land-it merge policy; content lanes and founder-decision work keep their carve-outs (#4187)

**Decision.** Applies the reversibility test (`CLAUDE.md`, 2026-08-24; precedent by analogy: #4185)
to the runner prompts
that still said "never merge". Prompt/charter text only; no workflow
permissions changed.

- **Flipped to land-it** (merge on green with `gh pr merge --squash
  --delete-branch`, else `--auto`, then exit): Austin (`austin-run.md`,
  `austin.md`), Karen nightly and Karen Deep (ledger/report PRs), Paul Blart
  (his own `paul/security-bumps` PR only; he never merges Dependabot PRs, whose
  auto-merge belongs in its own dependabot[bot]-keyed workflow), and the two plan-recheck runners (their own docs
  PR). Scope fences are unchanged (Austin's allowlist, Karen read-only on
  content, Paul manifests/CI config only).
- **Kept, content lanes** (content-shift, cross-link-builder, answerer,
  stylist, rumor-desk, vault-run, photo-enrichment, Kevin streams 1 and 2):
  they do not merge or self-arm, because `auto-merge-content.yml` is the
  landing mechanism and a self-armed `--auto` would bypass its path,
  ownership-lock and branch/author gates (2026-07-25; held content-shift PRs
  go to Marjorie under the 2026-07-18 grant). Text now says who lands the PR
  instead of implying it waits for a founder.
- **Kept, other:** Kevin Stream 3 (founder-decision work), Laura, news-triage
  and notification-quality (no PR to land), and every Tree/social-draft
  prompt (approval is the founder's signed Discord check, B1).
- **Exceptions in every flipped prompt:** never merge a `social-draft` PR or
  one labelled `hold` or `founder-decision`.

**Approved by:** Applies CLAUDE.md "Never babysit your own PR" / Decision authority; extends the 2026-09-12 precedent by analogy, not a new founder ruling.

---

## 2026-10-07 — The website's own content photos feed the social photo library (`import-site-photos.mjs`)

**Decision.** Founder request (Joey, 2026-10-07; goal >10,000 awesome Taylor photos for social posts, "our website already has tons of cover photos for our content — use those for social"). `scripts/social/import-site-photos.mjs` enumerates the photo refs the site itself resolves from content seeds (`moment.photos[]`, runway-look `images[]`, item `thumbnailUrl` under `supabase/seed/{content,lenses,candidates}`), downloads them and adds them to `social/photo-library.json` through the existing library schema (`validatePhotoEntry`, `existingLibraryHashes`, `resolvePhotoDestPath` from `import-photo-library.mjs`). Entries are tagged `<era>` + `site-photo`; credit is carried when the seed has one, omitted otherwise. Kept only when the decoded file is jpeg/png/webp with a long edge >= 800 px and not content-identical (sha256) to an existing entry. Every kept file is normalized (repo-size rule, architect storage ruling 2026-10-07): long edge <= 2048 px (never upscaled), orientation applied, EXIF/metadata stripped, JPEG q85 (PNG only with real transparency); entries record `width`/`height`/`bytes`. Wikimedia Commons files are fetched as 1920 px thumbnails, as Wikimedia asks of bots. Image binaries land in a follow-up commit once Git LFS is in place.

**Excluded.** Getty/stock comp hosts (watermarked previews; 2026-08-15 and 2026-08-24 rulings), merch/product hosts and `products[].imageUrl`, YouTube thumbnails (`i.ytimg.com`; a separate founder call is pending), album/single cover art and logos, `reference`/product `kind`s (other people, shopping shots), relationship portraits, and anything already in the library. Watermark heuristic: host denylist plus URL-path hints (`watermark`, `comp`, `sample`, `placeholder`).

**Rights basis.** `docs/social/guardrails.md` Guardrail 2 (hosting real internet photos is unrestricted as a knowing accepted risk; hard bars: no AI images of Taylor, no watermarks, no fan edits without creator permission, takedown on request); 2026-10-01 (uncredited photos are fine, growing the photo library is Tree's standing priority, `mediaSource` required); 2026-09-22 (no credit/permission gate on ingestion). Importing a photo does not approve any post; every post still needs the owner's reaction.

**Alternatives.** Hotlinking from the seeds (rejected: dead links, no dimension/watermark gate); per-photo manual review (rejected: the guardrail removed that gate).

---

## 2026-10-07 — Photo sourcing scales toward 10,000+: press lead photos (GNews) and Openverse join the daily run

**Decision (founder request, Joey, 2026-10-07: ">10,000 awesome Taylor Swift photos for social").** `concert-photo-sourcing.yml` gains two non-fatal sources feeding the existing merge/import path: `scripts/social/source-press-photos.mjs` (lead/og:image of Taylor Swift news coverage via GNews) and `scripts/social/source-openverse-photos.mjs` (Openverse, licenses by / by-sa / cc0 / pdm, photographs, no key). The per-run cap rises 150 -> 300 and candidates merge round-robin across sources so Wikimedia's volume cannot crowd the rest out. The run is dispatched ~daily from `scripts/ops/clock-table.json` (`minGapMinutes` 1380; the twice-weekly cron stays as backup; the workflow already had `workflow_dispatch` and a serialising concurrency group). The importer now enforces the real pixel floor on the downloaded bytes (`minLongEdge`: 1080 press, 800 Openverse) and skips near-duplicate wire photos within a run by perceptual hash (dHash, <=4 of 64 bits; `sharp` is already a root dependency).

**Rights basis.** `docs/social/guardrails.md` Guardrail 2: rehosting real internet photos, press/agency included, is allowed as a knowing accepted risk; credit the photographer when known, uncredited is fine (2026-10-01: growing the library is Tree's standing priority, `mediaSource`/`source` stays required on every entry); no credit/permission gate on ingestion (2026-09-22). Hard bars kept in code: no AI images of Taylor (Openverse results with an AI marker in title/tags are dropped; press titles likewise), no watermarked/comp stock hosts (Getty, Shutterstock, Alamy, etc. denylisted; Getty comps excluded), nothing non-free from Openverse (NC/ND dropped), takedown on request. Posting is unchanged: every photo still needs Joey's checkmark in `#longlive-tree`; the PR auto-merges under the existing "Photos A" image exemption (branch name `social/concert-photo-sourcing` unchanged).

**GNews quota.** Free tier is 100 requests/day. The news-worker hard-stops at `GNEWS_DAILY_CAP` = 80 through a Supabase counter this job cannot read, so the press adapter spends its own fixed 4 requests/run (one run/day; 8 even with a manual re-run): worst case 84-88 of 100, margin kept for retries. Free tier returns <=10 articles/request, so the ceiling is ~40 articles/day; each yields its page og:image plus GNews's own image. A 403/429/network failure warns and writes `[]`. Raise only after redoing this arithmetic or upgrading the plan.

**Alternatives.** Reusing the news-worker's ingested items (zero API cost) was rejected for now: they live in Supabase and this workflow has no DB credentials. Near-duplicate checking against the whole existing library (not just within a run) was rejected as it would decode thousands of files every run; exact-hash dedupe against the library still applies.

---

## 2026-10-06 — Concert-photo library imports auto-merge ("Photos A")

**Decision.** AMENDS, and does not delete, the 2026-08-11 social-image rule (an `apps/web/public/social/**` image only auto-merges when it rides with a validated `social/queue/**.json` draft) and its 2026-10-05 merch drop-card amendment. A second narrow carve-out: an image counts as accompanied ONLY when ALL hold: (1) the PR head branch is exactly `social/concert-photo-sourcing` (the single fixed branch of `concert-photo-sourcing.yml`, now an exact entry in the branch/author gate, same author set as every other content lane); (2) the image path matches `^apps/web/public/social/library/photos/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$` (directly in that directory, no subdirectory, no traversal) and the PR newly adds it; (3) the same PR adds or modifies `social/photo-library.json` (now allowlisted and in `on.paths`). Every other image case stays fail-closed; the merch rule is unchanged. The predicate stays one module, renamed `scripts/automerge-bot-image-exemption.mjs` (was `automerge-merch-drop-exemption.mjs`; the 2026-10-05 entry's references are historical).

**Why.** Library photos are not posts: importing one publishes nothing. Joey's approval (the ✅ in `#longlive-tree`) still gates every post that uses a photo, so the human look is kept where it matters, and the bot's photo PRs no longer wait on a manual merge. Approved: Joey, chat 2026-10-06 22:33 PDT, "Photos A".

---

## 2026-10-06 — Marjorie's assign/defer/close chases default to `defer` after 7 days of silence

**Decision.** A 96h chase HA open 7 days with no founder reply is auto-applied as `defer` (same marker/label path as a typed reply), closed as `skip` with the note "auto-deferred after 7 days of silence (founder decision 2026-10-06)", and the issue gets one comment saying how to re-open the chase. Issues labelled `founder-decision`, `desk:founder` or `founder-task` are never auto-deferred. Runs as a plain deterministic `auto-defer` job in `routine-marjorie-ops.yml` (no LLM, never starts the Sonnet session).

**Why.** Chases waited on founder silence forever (HA #109-#111 etc.). Defer is the safe default: the issue stays open, only the chasing stops, and it is reversible. Real product decisions still ask. Alternative (auto-close or auto-assign) rejected as not reversible/not safe. Approved: Joey, chat 2026-10-06.

---

## 2026-10-06 — Human actions with a checkable outcome close themselves; agents file only what needs Joey

**Decision.** (1) An open `HUMAN-ACTIONS.md` entry may carry `<!-- ha verify: <kind> <args> -->` with kind one of `secret-exists`, `variable-equals`, `pr-merged`, `issue-closed`, `workflow-green`. `scripts/human-actions/auto-close.mjs` (hourly, `marjorie-status.yml` job `autoclose`) evaluates them with read-only `gh` calls and, on a pass, closes the entry through the existing rolling close PR (`status-page/ha-closes`, auto-merge), ledger note `auto-closed: <check> passed <UTC date>`. The workflow token cannot read secret/variable settings, so those two kinds alone use the existing `OPS_FIXER_PAT` (no new secret) as GH_TOKEN for their read-only call, and are skipped (left open, one warning) if it is absent or unauthorized. (2) Filing rule: agents file only what needs the founder's judgment, identity/login, money, or physical hands; reversible agent-doable work is done and noted in one line; checkable entries must carry a verify line (`npm run check:human-actions` warns, never fails).

**Why.** Joey was being asked to reply "done" to switch flips a machine can see for itself. Alternatives: a new bot PR flow (rejected — the rolling close PR already auto-merges and heals); a hard CI failure on missing verify lines (rejected — would block unrelated PRs). Approved: Joey, chat 2026-10-06 (fixes 3 and 4 of 4 "stop switch-flip asks").

---

## 2026-10-06 — Concert photo sourcing: Reddit is optional until HOME_RELAY_URL exists

**Decision.** `concert-photo-sourcing.yml` had been red since Reddit began returning 403 to GitHub Actions IPs (`reddit-rss fetch failed for r/erastour (403)`), which aborted the run before the Wikimedia, import and PR steps. `source-reddit-photos.mjs` now treats a 403 as non-fatal only when `HOME_RELAY_URL` is unset: it emits `::warning::Reddit blocked from Actions IPs; set HOME_RELAY_URL to enable`, writes `[]` and exits 0. Any other error, or a 403 with a relay configured, still fails. The Wikimedia source (same CC BY / BY-SA / CC0 / PD filter) now runs ~60 queries (eras, past tours, general concert/live, Eras Tour cities; `scripts/social/lib/wikimedia-queries.mjs`) at 100 results each, and a run imports at most 150 new photos so the PR stays reviewable.

**Why.** Founder priority: more photos. Wikimedia is the one source that works from Actions; Reddit needs a residential relay whose URL is not yet set. No Reddit API credentials, ever (founder rule). Alternatives: `continue-on-error` on the step (rejected — would hide real script bugs).

---

## 2026-10-06 — Routine sessions that succeed slightly over max_turns pass with a warning

**Decision.** `routine-template.yml` runs the Claude step with `continue-on-error: true` and a follow-up "Decide routine outcome" step (`scripts/routines/session-outcome.mjs`) reads the action's execution file: result `subtype: success` + `is_error: false` passes with a `::warning::` naming turns used vs the cap; `error_max_turns`, any error, or a missing result still fails. Per-routine `max_turns` unchanged.

**Why.** claude-code-action fails a successful session that used more turns than the cap (plan-recheck run 37526654935: 42 > 40; routine-marjorie-ops run 37392659004: 63 > 60). Finished work was marked failed, producing false triage issues and Marjorie dispatches. Alternative (raise every cap) hides real runaways. Approved: Claude (reversible).

---

## 2026-10-05 — Drop the CI freeze gate from RULINGS-SOCIAL A6

**Decision (Joey, chat, 2026-10-05 20:41 PDT).** Remove the `build-full` step that failed any PR touching the live posting path unless `SOCIAL_FREEZE` was `true`. Posting-path PRs now get the same review and full CI as every other PR. `SOCIAL_FREEZE` itself is unchanged: still read by the poster and approval workflows as the founder's instant emergency stop. A6's watchdog half (`blocking-human-actions-check.mjs`) is unchanged.

**Why.** The gate made the founder flip `SOCIAL_FREEZE` on and off around agent PRs: a mechanical relay with no judgment, since review plus full CI already cover these PRs. Agents cannot set repo variables, so every such PR forced a founder round-trip.

**Alternatives.** Keep the gate (rejected: recurring founder relay); let agents set the variable (rejected: variable mutation is on the human-only list).

---

## 2026-10-04 — Affiliate tags: none (owner informed; web unset → app parity)

**Decision (PM call, 2026-10-04 07:05 PDT).** The environment variables `NEXT_PUBLIC_AWIN_ID`, `AMAZON_ASSOCIATES_TAG`, and `CATCHALL_ID` are unset in Vercel swift2-web (verified live). The app sends no affiliate tags (parity). The owner was informed.

**Why.** Affiliate monetization is not yet active on the site; the app's tag handling is unchanged and already sends none because there are no tags to send.

**Approved by.** PM (operational observation, no approval gate required).

---

## 2026-10-04 — OTA size baseline rebaselined after slice batch; 15% budget kept, re-measure after Wave 5

**Decision (PM, 2026-10-04).** After the slice batch (2.5–2.14) merged, the OTA size baseline is rebaselined. The 15% contingency budget is retained. Re-measurement occurs after Wave 5 cleanup to confirm headroom.

**Why.** Slices added content to the DOM bundle; the baseline must track actual size for meaningful budgeting.

**Approved by.** PM (part of Wave 1–3 resource planning).

---

## 2026-10-04 — Universal links claim www.longlivets.com only; apex host redirects via 308

**Decision (PM call, 2026-10-04 06:48 PDT).** The app's universal links and intent filters claim `www.longlivets.com` only. The apex host at the Vercel domain (longlivets.com) issues a 308 redirect to www; the 308 is enforced at Vercel domain level and cannot exempt `/.well-known/` paths. H6 (native build) removes the apex from app.json `associatedDomains` and `intentFilters`, touching only web and app (no native infra).

**Why.** Universal links require `.well-known/apple-app-site-association` hosted at the claimed domain; Vercel's domain-level redirect (before any path checking) would serve a redirect to `/.well-known/` requests rather than the file. Restricting to www simplifies the routing.

**Consequences.** Deep links to the apex (e.g., `longlivets.com/threads/…`) land in the browser first, then redirect to www, then match the intent filter. This is the expected flow.

**Approved by.** PM (routing ops decision).

---

## 2026-10-04 — Settings in app use host.notifications driver; no webPush shim, IDs never cross bridge

**Decision (W2-I PM ruling, 2026-10-04 07:52 PDT).** Settings screens in the app use `host.notifications` (the native notifications driver). There is no webPush shim. Device IDs and push IDs never cross the bridge. Bridge prefs commands are add-only.

**Why.** The app controls notification permissions natively; web and app do not share push token management.

**Consequences.** Settings → Notifications page in the app is routed to the native SettingsNotificationsPage (not the DOM overlay) while SharedUiHost is mounted. The DOM page never renders in the app. The adapter shims `host.webPush` onto bridge `notifications.*` for the PackageNotificationsPage to use if the web version is accessed elsewhere.

**Approved by.** PM (Wave 2 integration design).

---

## 2026-10-04 — ClownChat lore added as third ReaderSnapshotExtensions domain (snapshot contract v2)

**Decision (Fable ruling, 2026-10-04 07:51 PDT).** ClownChat lore is added as a third extension domain in `ReaderSnapshotExtensions` (alongside merch and songMoods). It is optional in `BundleLike` (missing → empty array). The snapshot contract v2 documents this. The equivalence hash covers lore.

**Why.** The ClownChat board is empty in the app until lore is available; one domain is needed for the loader to handle it correctly across web/app.

**Consequences.** Small pre-work (W2-L) wraps MerchSection's pattern for lore before D2 proceeds.

**Approved by.** Fable (2026-10-04 07:51).

---

## 2026-10-04 — OTA DOM/native build skew is atomic (expo-updates) — no per-asset versioning, diag as early-warning

**Decision (Fable ruling, 2026-10-04 07:51 PDT).** OTA DOM and native build skew is impossible: expo-updates publishes an atomic set of assets for a given update ID. Assets cannot be versioned independently or partially fetched. Bridge navigation diagnostics (`bridge-nav-unbound`) serve as an early-warning system if skew ever occurs; the diag system is the only canary.

**Why.** Codex raised a theoretical hazard of DOM JS being one OTA ahead of native binary expectations; Fable ruled the hazard mitigated by atomic updates. An out-of-sync pair would manifest as a bridge communication failure (unbound command handlers), not silent data loss.

**Consequences.** No per-asset caching strategy or fallback versioning is needed. The diag system becomes the primary signal for detecting any skew.

**Approved by.** Fable (2026-10-04 07:51, PM sided with Fable over Codex concern).

---

## 2026-10-04 — Wave 1–3 slices batch-merged after D2, before iOS-1 device session (parallelization override)

**Decision (PM routing, 2026-10-04 07:05 PDT, per owner directive "max out parallelization").** Ready slices (2.5–2.14) are merged in batch after D2 lands, before the iOS-1 device session. This deviates from the G0 ruling (Fable wanted no slice writes before iOS-1); the PM allows building (not merging) at risk per owner directive. Cost is bounded to rework.

**Why.** Owner directive: "max out parallelization." The risk of slice merges before device validation is acceptable if they stack as draft PRs and are reverted if iOS-1 fails.

**Consequences.** Slices land before iOS-1 validation; if iOS-1 finds a blocker, some slices may need backport fixes. The brief ensures all slices depend only on D2 internals and avoid post-D2 bridges.

**Approved by.** Owner (directive via chat, 2026-10-04 07:05 PDT). PM recorded disagreement with Fable (Fable log line 31).

---

## 2026-10-04 — G0 = GO with conditions: Android-only S4; iOS deferred to iOS-1 gate; YouTube wrapper path; S5 + iOS-1 before Wave 4

**Decision (Fable ruling, 2026-10-04 06:39 PDT).** G0 is **GO with conditions** based on Android-only S4 evidence. iOS and iPad are deferred to a new **iOS-1 gate** (between Wave 3 and Wave 4). YouTube embeds use an https wrapper page at `/embed/youtube/[id]` instead of baseUrl spoofing. Wave 1–3 OTA must play on device at S5 and iOS-1 before Wave 4.

**Why.** Android S4 (Pixel 10 Pro, build 18) validated performance, offline, watchdog, and sharing. iOS and iPad need a parallel device session (blocked by build 38 in TestFlight). YouTube baseUrl rewriting is fragile and causes CORS errors; a wrapper page is standard and proven.

**Consequences.** (1) #4954 (YouTube wrapper) is a new WP1-F slice (packages/ui iframe switch when host is app). (2) #4953 (SafeAreaView edges) is bumped to W1-B (ProxyNavigation SafeAreaView edges around DOM host). (3) #4955 (back nav on gesture bar) moves to backlog. (4) iOS-1 becomes a mandatory gate blocking Wave 4. (5) S5 device tests (iOS) run in parallel to iOS-1 device gate (no sequential blocker).

**Approved by.** Fable (2026-10-04 06:39, mandatory G0 go/no-go).

---

## 2026-10-04 — Contaminated Facebook `engagement_lead` rows are deleted and regenerated, not redacted in place (issue #4885, HA #98)

**Decision (Joey, HA #98: "scrub").** The ~72 `platform='facebook'`,
`status='new'` `engagement_lead` rows written by the pre-fix fb-export ingest
are DELETED, then regenerated from the exports already stored in the private
`facebook-exports` bucket with the fixed parser. Two parser bugs caused them
(`apps/worker/src/sources/facebook-groups-parser.ts`): `articleBlocks()`
sliced each post from the `role="article"` attribute match instead of the
enclosing tag's `<`, so an unclosed tag fragment survived `stripTags()`; and
`AUTHOR_RE` stripped only the `aria-label` attribute copy of the author's
name, leaving the identical name as the profile anchor's visible text. The
result was a private group member's real, unhashed name as the leading words
of `locator`/`context` — contradicting the hashed-authors guarantee
(`docs/decisions.md` 2026-08-25).

**Why delete rather than redact.** The stored value is a lossy 80-char
excerpt in which the leaked name and the real post text are interleaved with
no delimiter; the clean excerpt cannot be recovered from it. Re-running the
ingest against the same saved exports produces the clean row, so deleting is
both the complete privacy fix and recoverable. Every affected row is
`status='new'`: never emailed, never posted, no `community_post_ledger`
entry.

**Consequences.** `scripts/community/fb-lead-scrub.mjs` (delete) and
`fb-lead-reingest.mjs` (regenerate) are both dry-run by default, match only
facebook + `status='new'` + a known checklist group + the leak signature, and
dump the pre-delete rows for audit. `fan_signal` is deliberately NOT
re-inserted: those rows hold aggregates only (never a name or an excerpt),
and the table has no unique constraint, so re-inserting would duplicate a
week's signal. The same change backfills the 7 missing
`community_watchlist` rows for groups that were already producing leads.

**Alternatives considered.** (1) Leave the rows as `status='new'` until a
repair pass fixes them in place — rejected by Joey; it leaves unhashed
private names persisted in Supabase indefinitely. (2) `UPDATE` the excerpt to
a truncated/redacted form — rejected: not recoverable to a correct value, and
a partial redaction of a free-text field is easy to get subtly wrong.

**Approved by.** Joey (HA #98), recorded on issue #4885.

---

## 2026-10-03 — Mobile release train moves from EAS Workflows to GitHub Actions (HA #98)

**Decision (Joey, HA #98, 2026-10-03 12:04 PDT: "reroute").** The Expo account `jw-labs` is on the Free plan and its EAS Workflows CI/CD minutes (60/month) are exhausted until 2026-11-01, so `eas workflow:run` failed at start ("Free plan CI/CD 60 minute limit reached", run 37134936992). The orchestration now lives in `.github/workflows/mobile-release.yml`, driving the EAS CLI with the existing `EXPO_TOKEN`: `eas fingerprint:generate` + `eas build:list --fingerprint-hash` (reuse), `eas build --no-wait` + `eas build:view` polling, `eas update --branch production`, `eas submit`. `apps/mobile/.eas/workflows/release.yml` is removed from the tree (recover with `git show 6a59b605:apps/mobile/.eas/workflows/release.yml`).

**Why.** Paying for a plan or waiting a month stalls every mobile release; EAS Build/Submit/Update run on Expo's servers under separate allowances, so only the orchestrator needed to move. No new secrets; every behavior of the train is kept (see the old-to-new table in `docs/mobile-release.md`).

**Consequences.** Fingerprints are now computed on the GitHub runner, not EAS's machine; if they ever differed from EAS build-time fingerprints, reuse would miss and the train would build instead of OTA (loud, not silent). The `plan_only` dispatch input checks this without mutating anything. Free-plan build allowances are unverified and may also bind. Reversible: restore the workflow file and the old `mobile-release.yml` from git history once CI/CD minutes return.

**Approved by.** Joey (HA #98).

---

## 2026-10-03 — RN↔DOM bridge: monotonic per-DOM command ids (replay protection)

**Decision (ruled by Fable, 04:25, 2026-10-03).** DOM-to-native command ids are strictly increasing integers per DOM (string-encoded digits, 1-15 of them, inside the `isBridgeId` charset). The native host keeps one high-water mark (hwm) that `ready` does not reset; a `cmd` whose id is not above the hwm is answered `invalid` with signal `rejected_monotonic` and never runs. The DOM seeds its counter from `Date.now()` at client creation, so ids after a reload exceed every prior session's (client change: #4855). `ready` is rate limited to 3 per 10 s (the 4th is protocol-fatal, the watchdog fallback) and is checked against `NATIVE_SUPPORTED_RANGE` and the envelope `v` like any other message. Native requests leave the outbox when their `res` arrives; re-ready retransmits only unsettled requests and unacked emits.

**Context.** WP2.3-B first deduplicated `cmd` ids with a bounded seen-id LRU that `ready` cleared. An evicted or cleared id could be replayed and run twice, and a hostile page could force `ready` to reset the set. Dedup that depends on memory of every id cannot be both bounded and sound.

**Consequences.** Replay protection is O(1) state and survives re-ready. The contract now depends on per-channel FIFO delivery (WKWebView message handlers and Android `addJavascriptInterface` are FIFO); an out-of-order lower id is rejected, not reordered. The DOM client must seed from `Date.now()`; until #4855 lands the DOM would be rejected after a reload. Alternative rejected: a larger LRU (still evictable).

**Approved by.** Fable (ruling 04:25); implemented in PR #4853.

---

## 2026-10-02 — One UI for web, iOS and Android: the website's screens become the app's screens (supersedes the UI half of D2/D3)

**Decision (Joey, in chat, 2026-10-02).** After testing Android 1.0.0 (16): "It has to be B, but it has to look exactly like the site. The site is an app - we build it that way on purpose. And we have to keep it maintainable - when we make 1 change, it has to land on the 2 apps and the website." He approved the debated design: "Apple will not reject it. We launch when it looks correct, not sooner."
- The website's reader moves into `packages/ui`, the only UI. The iOS and Android apps mount it in one Expo DOM host from local assets. The native shell keeps only capabilities: push, back/swipe, share, haptics, safe areas, offline watchdog, update gate.
- Content reaches both surfaces through one versioned `ReaderSnapshot` (`packages/experience`): baked on the web, loaded inside the webview from the D1 bundle in the app, proven identical by a CI hash test. No content crosses the native bridge.
- Invariant: one UI source; one merge produces every surface's artifact; there is no separately editable mobile UI.
- **The iOS app stays identical to the site.** There is no iOS-only visual divergence to placate review. The founder's call is that Apple will approve it. If Apple does reject it, the response is an appeal plus additions that don't change the screens' look, which comes back to the founder.
- **Store launch (#4729) waits until the app looks correct.** No promotion of the current native-screen builds to public tracks.
- Gates, in order: (0) trace and fix the 10 s content load (#4783), `ReaderSnapshot` + equivalence test, Expo DOM build prerequisites, spike, milestone estimate; (1) device screenshot + web↔app visual diff + accessibility CI; (2) screen-by-screen migration behind `routeFlags.sharedUi`; (3) performance on Pixel 6a / iPhone 12 vs the native baseline; (4) offline watchdog drill; (5) App Review approval before public default-on. Native screens are retired only after a full store-version cohort.

**Why.** Two UI copies (D2) drifted visibly within four weeks of the spec that said "parity first". Only a single UI source meets both founder requirements. Full rationale and the two Codex review rounds: `docs/proposals/2026-10-02-one-ui-three-surfaces.md`.

**Alternatives considered.** Visual parity pass on the native screens (drifts; fails "one change"); native shell with web only where it beats native (Codex round 1; still two copies); universal React Native Web rewrite (approximates the CSS, loses Next SSR; already rejected in D2); remote WebView/Capacitor (network on the critical path); react-strict-dom/Tamagui/NativeWind (full restyle, not exact); content baked into the app bundle, and content over the bridge (both withdrawn during the debate).

**Unchanged.** D1 (content bundle source of truth), D4 (EAS Update), `packages/experience` as the headless core.

**Approved by.** Joey (CEO), in chat, 2026-10-02.

---

## 2026-10-01 — Three bots stay three: Tree (social), Marjorie (Long Live head), bot1 (hands)

**Decision (Joey, in chat, 2026-10-01: "Ok 3 bots it is"):** Keep the three bots with sharp roles.
Tree is the social specialist (drafts, approvals, posting, reply opportunities). Marjorie is the
head of Long Live (strategy, weekly plan, status page, routing work). bot1 (Hermes1) is the hands
(Hermes-side work and anything the owner asks it directly). Tree's asks go to Marjorie, who weighs
them against the weekly plan; most become GitHub issues or content work, and only Hermes-side work
goes to bot1 (owner chat asks to bot1 are sent immediately, #4780).

**Why:** Marjorie and Tree run on GitHub Actions (cloud-reliable, repo-native, scoped secrets, CI
guardrails); bot1 runs on the home server (always-on, instant, broad tools, serves every project).
The 2026-09-13 reasons for not merging Marjorie/Tree into Hermes still hold: home-server reliability,
secrets inside an always-on Discord-facing AI runtime, guardrails enforced in GitHub, and focus.

**Alternatives considered:** bot1 becomes Marjorie (rejected for the reasons above); Tree → bot1
directly for Hermes plumbing (not built — zero cases so far; add only if it happens).
**Revisit if:** the home server proves reliable for a month AND reply speed becomes the main pain.

---

## 2026-10-01 — API version header and a dormant update-required gate

**Decision.**
- `API_VERSION` (`packages/shared/src/api/version.ts`, currently `1`) names the /api wire contract; bump it only on a breaking change to a shape in `packages/shared/src/api` (additive changes don't bump). `apps/web/proxy.ts` sends it as `x-api-version` on every `/api/*` response.
- The mobile app ships an update-required gate (`apps/mobile/lib/update-required.ts`, `components/UpdateRequiredScreen.tsx`) driven by the optional `minNativeBuild: { ios?, android? }` in `config/mobile/app-config.json`. It ships **inert**: the key is absent, so no one is ever blocked. Unknown build number, missing key or unknown platform never blocks.
- **Rule: setting `minNativeBuild` for either platform requires its own `docs/decisions.md` entry, and both store builds at or above that number must already be live in the App Store and Play Store.**

**Why.** If a breaking API or native change ever needs old native builds retired, the app needs an in-app signal to ask for an update, and that signal has to exist in builds already installed. Shipping it dormant now means we never have to guess later.

**Alternatives considered.** Force updates through store-side mechanisms only (rejected: no in-app signal, installed apps would just break).

**Approved by.** The owner's architecture-hardening brief (2026-10-01), executed autonomously under the reversibility rule.

## 2026-10-01 — No Reddit API key, ever — owner decision

**Decision.** No Reddit API key, ever — owner decision. Reddit discovery must work anonymously; never propose, file, or ask for Reddit OAuth credentials. Owner, verbatim: "we will NEVER have a reddit API key. Kill this action and log it somewhere so I never get asked again." Human action #94 (add a Reddit API key) was skipped, which is final.

**Consequences.** The authenticated path added in #4745 (`awareness-reddit-api.mjs`, the `REDDIT_CLIENT_ID`/`REDDIT_CLIENT_SECRET`/`REDDIT_USERNAME` wiring, the OAuth branches in `awareness-scan.mjs`) is removed. The awareness scan gets its volume anonymously instead: many tiny runs (every ~20 minutes, jittered, 2 RSS requests each), a least-recently-fetched rotation over every sub (hot and new) and search query, and a per-feed plus whole-lane cooldown after a 429, persisted in the new `awareness_source_state` table. Caps are unchanged (4/3 per sub a day, 15 a day). If GitHub's IPs are throttled too hard to reach 10+ a day, the next anonymous options are a home relay (`HOME_RELAY_URL`) on a residential machine or a self-hosted runner, each an owner decision, never a key.

**Alternatives rejected.** A free Reddit script-app key (the owner declined it for good).

**Approved by.** Joey (owner), 2026-10-01.

---

## 2026-10-01 — The mobile content loader is forward-compatible: unknown enum values dropped, unknown entries skipped, broken data served last-good

**Decision.** `packages/content`'s `loadBundle` gains two opt-in options; defaults stay strict (web and every existing caller unchanged).
- `unknownEnumPolicy: 'drop'` — a zod `invalid_value` issue (an enum/literal value this build doesn't know, e.g. a new era id) removes the smallest thing containing it: the primitive array element, else the nearest enclosing array element, else the whole file (listed in `skipped`). Re-parsed up to 5 passes; any other issue code still throws `BundleIntegrityError`. Manifest entries with no schema in this build are skipped (listed in `skipped`) instead of throwing.
- `dataErrorFallback: 'last-good'` — a data error (`SchemaVersionMismatchError`, malformed JSON, `BundleIntegrityError`, a manifest/pointer failing its schema) serves the cached last-good bundle with `source: 'last-good-after-data-error'`, `stale: true`, and the error on `dataError`, instead of throwing. With no last-good cached it still throws. The mobile app pairs this with a once-per-process OTA self-heal (check → fetch → reload) so an app whose JS is too old fixes itself on the next update.
- The mobile app opts into both; web never calls `loadBundle` and stays strict at build time (`check:content-bundle` in CI).

**What this does NOT change.** `apps/mobile/app.json`'s `updates` settings stay at their defaults deliberately: editing app.json changes the runtime fingerprint, forces store builds and strands that commit's JS from existing installs. The N-1 `schemaVersion` window, bundle-as-artifact, and the fingerprint runtime policy are unchanged.

**Known limits (accepted).** Pruning repairs only what zod flags: a kept item that references a dropped item/era by id now dangles, so mobile consumers must tolerate missing ids. A pruned load never keeps an ETag (else a 304 would serve the pruned files to a self-healed newer build), so an app stuck on old JS re-downloads the whole bundle each launch until it updates. A last-good record outside the current build's N-1 window is never served — the data error is rethrown.

**Consequence for content authors.** Adding an era (or any enum value) is only safe for app runtimes that already received this loader change. Runtimes older than it still hard-fail on an unknown value — for them a new era still needs the old rule (ship the app change first, then publish content).

**Why.** `eraIdSchema` is a closed enum and the loader rejected any unknown value or manifest entry, so a single new era published from the web side broke every installed app's content load until a new OTA landed — and the web side ships content far more often than the app ships JS (architect review 2026-10-01, top gap #1).

**Alternatives considered.** Open the enum to `z.string()` (rejected: loses build-time typo protection on web and in seeds). Bump `schemaVersion` on every enum addition (rejected: N-1 only buys one cycle, and a new era is not a breaking shape change). Turn on `updates.checkAutomatically`/fallback settings in app.json (rejected: fingerprint change, see above).

**Approved by.** The owner's architecture-hardening brief (2026-10-01), executed autonomously under the reversibility rule.

## 2026-10-01 — Replies in #longlive-marjorie are chat; the reply-poll relay to the status issue is retired

**Decision.** A reply in #longlive-marjorie — including a reply to the "📋 Status updated" change ping — is an ordinary message to Marjorie's chat routine (`bot-chat-poll` claims it, `routine-marjorie-chat` answers). That channel is the owner's steering channel. `reply-poll.mjs` (which relayed replies in the daily brief's Discord thread onto the status issue as link-only comments), its manual `marjorie-reply-poll.yml` workflow, and the relay step in `bot-chat-poll.yml` are removed. `chat-inbox.selectInbox` only skips replies to approval/community posts (`ref:` last line); a reply to the ping is picked, and a test pins that.

**Why.** The ping is no longer a once-a-day message with an id stamped on the page: it is posted only when the page materially changed, so there is no daily thread for a relay to follow, and the relay would have silently no-op'd forever. Two paths for the same reply (chat and relay) would also have answered it twice.

**Alternatives considered.** Keep the relay and stamp every ping's message id (rejected: a ping per change is not a thread anchor, and the relay only ever wrote a link, never an answer). Make the relay a second chat path (rejected: duplicates chat).

**Approved by.** The owner, via the coordinating session, 2026-10-01.
## 2026-10-01 — Uncredited photos are fine: credit the photographer when known, post without a credit line when not (guardrail 2)

**Decision.** Owner, chat, 2026-10-01, verbatim: "I'm ok with uncredited photos.
If we know who took the photo, we should always give them credit, but if we don't
that's fine too, just post it… We must prioritize getting more photos and
uncredited photos are going to be the bulk of our content."

**Supersedes** the credit-required half of guardrail 2 ("a credit on every
photo", 2026-07-09 media policy and 2026-08-12 Taylor-photo standard) and every
"a `u/unknown` credit is unusable / fix the credits first" policy that grew from
it (the 2026-09-28 calendar note, the `photo-ledger` weak-credit ranking, Marjorie's
#4604 priority). Unchanged: takedown on request without argument, no lyrics in
cards, no AI images of Taylor, no watermarked images, no fan edits without the
creator's permission, `mediaSource` on every photo (the audit trail takedowns
need), and the exact `"Long Live"` credit on a `card`.

**What changed in code.** `mediaCredit` is optional on a `photo`; a credit that
IS present must still match its `social/photo-library.json` entry, and a known
credit still goes in the caption. Unknown means absent, null, blank, "unknown" or
"u/unknown via r/…" (`isUnknownCredit`, `scripts/social/lib/photo-library.mjs`):
the picker omits `mediaCredit` for those and the caption has no credit line,
never the word "unknown". Library entries may omit `credit`. The photo ledger no
longer ranks a credited photo ahead of an uncredited one. Posting-path touch,
deliberately minimal: `scripts/social/lib/queue-schema.mjs` only (the credit
requirement removed, the inventory binding compares via `creditsMatch`).

**Priority.** Growing the photo library is now Tree's standing priority —
uncredited fan and concert photos are welcome; credit them when known.

**Alternatives considered.** Keeping "unknown" credits as a ranked-last tier
(rejected: the owner expects uncredited photos to be the bulk of the content).

**Approved by:** the owner, in chat, 2026-10-01 (edit to the founder-owned
`docs/social/guardrails.md` made on his explicit instruction).

---

## 2026-10-01 — Social strategy and taste belong to Tree and Marjorie; the owner keeps a short guardrails list; Fable rules on taste (S2)

**Decision.** Owner instruction, verbatim (2026-10-01): "What Tree posts should come
from our social strategy. I should not be defining if it's cards, pictures, or what.
Marjorie and Tree need to figure out how to grow the site, and they need to decide what
to post. The rules should be eliminated and they should be figuring out a strategy. I
don't want to be in the rule making business, I want to be in the reviewing/approving
business." And: "taste decisions should go to fable."

1. **Ownership split.** `docs/marketing/social-strategy.md`, `social/calendar.md`,
   `social/lessons.md` and the new `social/strategy-params.json` are owned by **Tree**
   (execution and format) and **Marjorie** (growth goals, weekly judgment of Tree's
   changes and experiments). They change by PR with a written reason and evidence and
   **land without a founder merge** (the first two plus the params file are on
   `.github/content-automerge-allowlist.txt`). The owner owns exactly one short list,
   `docs/social/guardrails.md`: the ✅ before anything posts (`SOCIAL_FREEZE`, poster caps),
   rights/credit/takedown/no lyrics in cards, no AI images of Taylor, confirmed-only
   sensitive topics, platform limits, replies/DMs human, no new channel/spend, no teasing
   unshipped features. That file is in `NEVER_ALLOWLIST` — never auto-merged, never
   bot-edited. Everything not on it is Tree's and Marjorie's.
2. **Taste checks become parameters.** The thresholds `check-drafts.mjs` and
   `lib/photo-reuse.mjs` hard-coded as taste — allowed media kinds, photo-reuse
   window/scope, the both-platforms pairing default and window, opener/hook windows,
   cross-post similarity, the X warn threshold, photo-mix, screenshot rules — read
   `social/strategy-params.json` (a missing file or field falls back to the old values).
   Credit/rights, X's 280 limit, Instagram's image and aspect rules, the story-unique
   `campaign` and the approval stamp stay hard-coded and have no parameter. Promoting a
   lesson into a hard gate after 3 firings is Tree's explicit choice (`lessons.autoCodify`,
   shipped `false`), no longer automatic.
3. **Cards are a sanctioned image source** (`mediaKind: "card"`: a committed PNG from
   `/api/share-card`, `cardUrl` recorded, credited "Long Live", never lyrics;
   `scripts/social/fetch-share-card.mjs`). The 2026-08 cards retirement is no longer a
   founder rule. `lib/queue-schema.mjs` (a posting-path file) must also list `card` in
   `MEDIA_KINDS` before the CI backstop accepts one — a separate change.
4. **Experiments.** An optional `experiment: { hypothesis, variant, metric }` on queue
   items; Tree spends up to ~1 in 4 slots on a labelled one, Marjorie's weekly review
   judges approval rate, site clicks and engagement.
5. **Fable rules on taste.** A Tree-vs-Marjorie disagreement, or a strategy call Tree is
   unsure of, is a `taste-ruling` issue (filed by a plain job on the workflow identity)
   ruled on by `routine-fable-taste-ruling.yml` (claude-fable-5, ~$4 / 30 turns, at most 2
   rulings a UTC day, dispatch-only, no shell). Marjorie's weekly Fable review is the
   strategy owner of record. A content/social DECIDE item reaches the owner **only** if it
   touches `guardrails.md`.

**Supersedes.** Tree Overhaul T5's founder-merge on strategy changes (`tree/strategy/` PRs,
the propose-then-✅ mechanism, hard invariant 2's ✅ gate — the 2026-09-30 amendment's "every
other strategy change still goes through a Monday proposal"); the 2026-08 retirement of
designed cards as a founder rule; the "no designed cards / re-admitting cards is a founder
call" line in strategy §2. **Not superseded:** the owner's ✅ on every post
(`RULINGS-SOCIAL-2.md` B1), lesson L001's content (now a parameter Tree may tune), and every
guardrail above.

**Guardrails signed off (owner, chat, 2026-10-01).** Rows 1–5 approved as written,
conditional on the improved approval flow (#4660: one message per post, one ✅ for IG+X,
reply = reject). Row 6 reworded at his request: replies/DMs are human *for now* and he
must be notified of every one; automated replies are a future owner decision, not a
ban. Paid X API metrics: declined.

**Reversible by** reverting the S2 PR; the allowlist lines, `NEVER_ALLOWLIST` entry and
params file are independent one-line changes.

**Approved by.** The owner, 2026-10-01 (direction, in chat).

---

## 2026-09-30 — Instagram-ready photo variants: pad, never crop (Bots v2 W10)

**Decision.** Every library photo outside Instagram's 0.8–1.91 aspect window gets a deterministic padded variant (`scripts/social/make-ig-variants.mjs`): the original, uncropped and unaltered, centred on a 4:5 (1080x1350) or 1.91:1 (1080x566) canvas over a blurred, darkened copy of itself. The variant is its own library entry with the original's credit/source/alt/tags and `variantOf`; original and variant count as ONE photo for L001 reuse.

**Why.** After W8, 34 of 54 photos could never ship on Instagram and only 10 never-used photos were drawable; seven eras were exhausted. Cropping would cut the subject; padding keeps the photograph intact and credited. No posting-path file changed: the IG aspect gate lives only in `check-drafts.mjs`/`photo-dimensions.mjs`, which the variant passes.

**Reversible by** deleting the `-ig*.jpg` files and `variantOf` entries.

---

## 2026-09-30 — Tree's drafter un-stuck: one pair, one never-used Instagram-sized photo; pre-compute before the model; same-day event drafts; stale drafts retired (Bots v2 W8; amends lesson L001)

**Why.** Tree posted nothing from 2026-09-22 (0 posts the week of 09-28, 18
the week before) while six daily drafts sat unapproved and the 09-30 daily run
died at its turn cap ($8.55, no PR). Diagnosis, from the repo and the open PRs
(not the agent transcript, which the run log does not keep):

1. **L001 contradicted the rules around it.** L001 said never put one photo on
   both halves of a pair and, when none is left, drop X to text-only. The pair
   rule (C4, 2026-09-30) says both halves share one image, and `check-drafts`
   fails an X item without media. No valid draft existed.
2. **The photo selector could not see the drafts that mattered.**
   `select-photo.mjs` ranks by `social/posted/` alone and breaks ties by id, so
   a draft waiting in an open PR was invisible and every day returned the SAME
   photo: the six open PRs hold `fearless-inglewood-2023` x3 and
   `reputation-inglewood-2023` x2 — exactly the "re-used picture" the owner
   rejected eight times.
3. **Most of the "never-used" inventory could never ship.** Instagram rejects
   images outside a 0.8–1.91 aspect ratio and every pair needs an Instagram
   half. 34 of the 54 library photos are outside it (portrait fan photos, wide
   stage grabs), including the photos the 09-28 calendar assigned by hand for
   09-29 to 10-09: each failed `check-drafts` on the aspect gate one at a time,
   which is the turn-burning loop. Only **10** photos were both never-used and
   Instagram-sized; none for speak-now, red, 1989, reputation, lover, evermore.
4. **The weekly calendar said "X: text-only"**, which `check-drafts` has failed
   since 2026-09-10, and the sanctioned "no usable image → X-only" exception
   (`singlePlatformReason`) still failed the media gate.
5. **Stale drafts have no retirement.** The poster's 48h rule only reaches
   items on main; `social-approval-poll` only stamps and merges. #4471, #4513
   and #4544 are stamped (approved) but unmergeable — the owner's rejection of
   one half removed that file and left a lone half the pair rule refuses, so
   `check-drafts` is red forever; #4556 is empty (all four drafts rejected);
   #4565 and #4574 were never approved. Nothing closes any of them.

**Decision (a reversible call made under CLAUDE.md Decision authority, per the
Bots v2 W8 brief; none of it touches a posting-path file).**

- **L001, resolved by the smallest coherent rule.** A photo is ineligible once
  it appears in `social/posted/`, `social/queue/` or an open draft PR — except
  across the IG and X halves of the SAME campaign, which carry the same photo
  by design. The "never both halves" clause is withdrawn; "drop X to
  text-only" is withdrawn (a text-only X item needs its own written
  `singlePlatformReason`, and is never a way around L001). When no unused,
  Instagram-sized photo fits a beat or its era, the beat is deferred, not
  repeated. L001's counters are refreshed from the ledger (6 PRs, last
  2026-09-30).
- **L001 is codified** (#4601): `check-drafts` fails a photo already shipped or
  queued under a different campaign (`lib/photo-reuse.mjs`) and no longer warns
  about same-campaign siblings. The text-only-X media gate honours the
  sanctioned `singlePlatformReason`.
- **Deterministic pre-compute before the model** (`prepare-draft-inputs.mjs`,
  run by the daily workflow's `prepare` job): today's calendar slots, what is
  already drafted on main and in open PRs, one never-used Instagram-sized photo
  per beat (credited before weakly credited, era-tagged photos kept for themed
  beats), per-era availability, the active rules, the owner's `reject:`
  reasons, uncovered intake events and the fast-lane inbox, as one JSON file.
  The prompt now tells the model to read that, skip the 458-line charter and
  623-line strategy, do the listening scan AFTER the PR and aim for ≤30 tool
  calls. `max_turns` stays 50 — the work is bounded, not the cap raised. A
  failed or capped run leaves a receipt (`draft-receipt.mjs`: run summary plus
  one deduped `desk:tree` issue per day).
- **Same-day event drafts.** `social-event-dispatch.yml` (every two hours, and
  straight after `routine-news-triage`) dispatches
  `routine-tree-event-draft.yml` for an open `intake:` issue from the last 24h
  that no social item covers and that reads as a time-boxed event (release,
  premiere, announcement, win) and not a blocklist topic: at most two a day,
  deduped by a `tree-event-dispatched` label put on BEFORE the dispatch. Only issues filed by the news desk (`claude[bot]`) or a repo insider (OWNER/MEMBER/COLLABORATOR) count: the intake form auto-labels `intake` for any GitHub user, so an outsider could otherwise trigger an agent run on attacker-written text and burn the cap. The stale sweep re-reads each PR just before closing it. The
  event run is a 30-turn, one-pair job (or a one-line decline on the issue); its
  PR waits for the owner's ✅ like every draft. Back-tested on 40 intake issues
  from 09-15 to 09-30: 19 would have dispatched (about one a day), including
  both "Patient Zero" items (#4567, #4587).
- **Stale drafts.** `retire-stale-drafts.mjs --apply` (the daily workflow's
  `prepare` job) closes a `social-draft` PR open longer than 48h that is empty,
  never approved, or approved-but-stranded (every file stamped, newest stamp
  older than 48h, a check red), with a `retired:` comment — deliberately not
  `reject:`, so it is not a verdict and the drafter reads no reason into it.
  `social-approval-notify`'s "closed without a reason" backstop accepts
  `retired:`. It never merges, stamps or touches a queue file.
- **W2 review follow-ups.** `groupTargets` and the approval post now apply the
  strict `social/queue/<name>.json` check to single-file refs; chat-poll fetches
  (bounded, 5) the parents of owner replies that fall outside the pages read and
  treats a reply whose parent stays unknown as NOT chat; `ref: reddit · <id>`
  messages count as poll targets, so owner replies to them are not chat.

**Not decided here (owner).** The inventory itself. After this change the honest
number is 10 usable photos, enough for about ten days of non-themed beats and
none for six eras; themed beats defer until photos exist. Two ways to unlock
more, both the owner's call and both open to #4607's rights question: an
Instagram-ready 4:5 crop of each unshipped portrait photo (a derivative of an
unshipped picture — the same picture to a viewer), or more sourcing. This
change does neither.

**Alternatives considered.** Reusing a photo after N days (rejected: the owner's
"All re-used pictures will be rejected" is absolute); relaxing the era-tag
requirement (rejected: an off-era photo is worse than none, 2026-09-10);
raising `max_turns` to 65 (rejected: the cap was hit because the run searched,
not because 50 is small); having the poll close stale PRs (the poll is a
posting-path file under the founder social freeze — the sweep lives in the
daily workflow instead).

**Approved by:** not yet — reversible by a revert; stated in the PR for the owner.

---

## 2026-09-30 — Marjorie-originated asks may change Tree's strategy, calendar and lessons without a founder ✅ (Bots v2 W7; narrows `docs/agents/tree.md` hard invariant 2)

**Decision (owner, 2026-09-30, Bots v2 brief):** "Tree should address any
feedback from Marjorie immediately when it comes in. Most feedback will pertain
to social strategy, which should be fluid. Tree should assess Marjorie's
request and let her know if there's any reason he can't do it, or any help
needed." Both bots manage the site together.

1. **What changes.** When Marjorie files a `marjorie-filed` + `desk:tree` ask,
   `routine-tree-ask-response.yml` starts at once and Tree answers `DOING IT` /
   `CAN'T` / `NEEDS HELP`. A `DOING IT` run opens one `tree/ask/<N>-<slug>` PR
   that may edit exactly `docs/marketing/social-strategy.md`, `social/calendar.md`
   and `social/lessons.md` (the last only through `lib/lessons.mjs`). **This
   narrows hard invariant 2** ("never edits `social-strategy.md` directly; a
   strategy change needs a founder ✅ on a Monday proposal first") for that one
   path: a strategy change an ask from Marjorie requests no longer waits for a
   founder ✅. Every other strategy change still goes through a Monday proposal.
2. **What does not change.** A post still needs the founder's own ✅ reaction
   (`docs/social/RULINGS-SOCIAL-2.md` B1): Tree never writes `social/queue/`
   approvals, `social/posted/`, `social/failed/` or `social/metrics/`, never
   touches the posting path, and never merges its own PR. The crisis stop,
   channel-policy rule (an ask for a new channel is `CAN'T`), the unshipped-
   features rule and `check-drafts.mjs` all stand. Charters stay human-edited.
3. **Bounds.** The loop is bounded in code: dispatch only on a newly created
   ask, one dispatch per issue, 6 a day per direction, chain depth capped at 2
   (a response run that cannot name its parent never dispatches). The response
   agent reads only the queue file the workflow builds from trusted authors'
   comments, and its `gh` access cannot fetch issues or comments itself.

**Why.** Strategy feedback that waits for a Monday proposal and a founder's
reaction is why the five asks of 2026-09-14 sat unanswered for 16 days. The
owner's time is the scarce resource; the diff is a plain-text strategy file,
reviewable and revertable in one commit.

**Alternatives considered.** Keep invariant 2 and have Tree only comment
(rejected — it is the status quo the owner objected to). Let Tree edit
`social/queue/` for strategy follow-through (rejected — posts keep the
founder's ✅).

**Reversal.** Delete the `tree-ask-response` workflow or revert the
`tree.md` amendment; one `git revert`. Any PR the loop opened is an ordinary
PR and reverts the same way.

**Approved by:** the owner (2026-09-30), by the instruction quoted above. The
auto-merge treatment of these PRs is a separate change to the merge-authority
files, made by the coordinator.

---

## 2026-09-30 — Growth-first mandate for Marjorie, a weekly Fable review, and a bounded bot1 bridge

**Decision (owner, 2026-09-30, via the Bots v2 brief; program calls C2 and C5
in `docs/plans/bots-v2/PLAN.md`):**

1. **Growth is priority #1.** Marjorie manages the business to grow the site
   by giving fans real value; long-term revenue comes from the fashion section
   once traffic is significant. Her charter mission (`docs/agents/marjorie.md`)
   is rewritten accordingly; "the site runs and the user experience improves"
   (epic #4180, 2026-09-12) becomes the floor, not the goal.
2. **A weekly Fable review** (`routine-marjorie-weekly-review.yml`, Sundays,
   before Tree's Monday plan) answers six questions — growth, content quality,
   social strategy, time-sensitive coverage, money, Tree's asks — from
   deterministic evidence (`scripts/marjorie/growth-data.mjs`), then opens a
   `weekly-plan` issue and files work through the existing GitHub funnel
   (Kevin triages, Austin builds). It files issues itself rather than routing
   through bot1: bot1 ignores bot/webhook authors today
   (`DISCORD_ALLOW_BOTS` none) and Hermes cards are invisible to this repo's
   pipeline, so a bot1 hop would add a dependency and no capability (C2).
3. **A bounded Marjorie→bot1 bridge** (C5). **This amends the
   `#longlive` rule** in "Three Discord channels, one job each" (2026-09-12:
   "No scheduled routine ever posts here unprompted") and the matching
   charter rule ("Nothing unprompted"). The exception is narrow: a committed
   flag (`bot1Bridge.enabled`, default **off**) AND a dedicated webhook secret
   (`DISCORD_LONGLIVE_INTAKE_WEBHOOK_URL`, `ops` environment, never in an agent
   step) AND at most three prompts per UTC day, each logged on a tracking issue,
   link previews suppressed (`flags: 4`), worded per
   `.claude/skills/prompting-bot1/SKILL.md`. Engineering work still goes to
   GitHub issues, never bot1. The bridge does nothing until Hermes allowlists
   the webhook's author — a Hermes-session change (cross-project rule l),
   filed as a human action.

**Why.** The owner's complaint was that Marjorie and Tree were underperforming
and nobody owned the question "are we growing?". Traffic is currently
unmeasured (no read-only analytics source exists; `@vercel/analytics` is
client-only), so the first review reports that honestly and the owner is asked
to choose a source. Rate-limit state for the bridge lives in the tracking
issue's own comment log so the counter and the audit trail cannot disagree.

**Alternatives considered.** Route the weekly plan through bot1 (rejected, C2).
Leave `#longlive` fully closed to Marjorie (rejected — she then cannot unblock
Hermes-side work). A committed ledger for the rate limit (rejected — an Action
cannot push to branch-protected `main`).

**Reversal.** Set `bot1Bridge.enabled` back to `false`, or delete the secret.
Everything else is a `git revert`.

**Approved by:** the growth-first mandate is the owner's (2026-09-30). The
review design and the bridge (C2, C5) are reversible program calls made under
his delegation; the bridge stays off until the owner turns it on.

---

## 2026-09-30 — One short Discord approval per post: ✅ approves the pair, any reply rejects it (Bots v2 W2; amends RULINGS-SOCIAL-2 rejection semantics and the 2026-08-26 "no single-platform exception" ruling)

**Decision (Joey, direct instruction, 2026-09-30):** the social approval posts
in `#longlive-tree` were far too long ("I just want to know what we're
posting"; a preview image is ideal). Replaced, per
`docs/plans/bots-v2/PLAN.md` C3/C4/C6:

- **One Discord message per post**, a post being a campaign's IG+X pair or a
  lone item — never chunked, hard-capped at Discord's 2,000-character webhook
  limit (`DISCORD_MESSAGE_HARD_CAP`; fields are truncated to fit, X text last,
  and a test pins every built message). Content: label, schedule, X text in
  full, IG caption trimmed to ~350 characters with a `<link>` to the full
  draft on GitHub, a one-line why, one image preview (an explicit embed — the
  only image form that survives, since `flags: 4` would suppress it — with
  every URL `<…>`-wrapped), and the `ref:` line last. The separate header
  message is gone. Builder: `scripts/social/lib/approval-post.mjs`.
- **✅ approves the whole post** (both halves; one signed stamp per file,
  schema v2/v3, owner-id check and HMAC unchanged). The ref line names every
  file in the post (`a.json,b.json`) and `groupTargets` fans the one message
  out to each file.
- **Any reply by the owner to the post (message reference or its thread)
  rejects the whole post**, reason = the reply text, written to the feedback
  ledger and the `reject:` PR comment exactly as before. A bare ❌ still
  rejects, reason `"none given"`, and is never nudged. This **amends
  RULINGS-SOCIAL-2 / S3**, where ❌ needed a reply and a reply alone did
  nothing. A reply beats a ✅ on the same post (approve-then-comment is a
  rejection). ✏️ + reply survives only on a legacy single-file message; on a
  two-file post it is ignored and the reply rejects.
- **The bot confirms with ❌ itself** (PUT reaction via the existing bot
  token). The token is read-only by design, so a 403 falls back to one short
  webhook message with a jump link (`flags: 4`, trailer `rejected: <id>`,
  idempotent) and a `::warning::` that the owner must grant "Add Reactions" —
  filed as a human action rather than changing any secret.
- **Every post is an IG+X pair by default, same image** (`check-drafts.mjs`
  already failed an unpaired item). The one sanctioned exception is a written
  item-level `singlePlatformReason` (20–300 characters; schema + gate +
  shown to the owner on the post) — e.g. no usable image → X-only,
  breaking-news speed → X first. This **amends the 2026-08-26 "Always an IG
  copy. Always." ruling** at the owner's instruction; the old `Single-platform
  exception:` text in `why` still does nothing.
- **Link previews off (C6)** on every Tree webhook sender in code
  (`flags: 4` unless a deliberate embed is present): approval posts, the
  poll's notices, the weekly brief and re-plan update.

**Integrity guards (review):** a draft whose file name is not strictly safe
(`[A-Za-z0-9_./-]`) gets no approval post at all — it is skipped, logged and
fails the notify run — because the ref line comma-joins names and a crafted
name could otherwise stamp a file the owner never saw; `groupTargets` also
trusts a multi-file ref only when every token is a strict `social/queue/*.json`
path. A reply on an older re-posted message never overrides a newer message's
✅, and the chat poll skips owner replies to approval posts (they are
rejections, not chat asks).

**Legacy:** six draft PRs briefed under the old format were open at the time
(they retire at 48h). The poll still reads old per-draft + header messages
(the `*` header target is kept, marked legacy in `social-approval-poll.mjs`);
delete those paths once none are open.

**Alternatives considered:** an attachment upload for the preview (rejected:
needs the image bytes at send time, and photos on an unmerged PR are not yet
deployed); chunking long posts (rejected: a ✅/reply must mean exactly one
thing); making ✏️ work on a pair (rejected: one caption cannot serve two
platforms).

**Approved by:** Joey (owner), 2026-09-30.

## 2026-09-30 — Automate the weekly Facebook groups export with a local persistent browser profile

**Decision (Joey, explicit, in session):** automate HUMAN-ACTIONS #70 from
Joey's personal Facebook account. Joey accepts Meta Terms-of-Service and
account-flag risk. The deterministic collector may read a password that Joey
stores himself with Windows DPAPI at
`%LOCALAPPDATA%\longlive-fb\fb-cred.xml`, keep it only in memory, and type it
into Facebook's login form when re-authentication is required. It must never
log, persist, include in an error or command line, or disclose that password to
Quen or any other LLM. A checkpoint, two-factor prompt, or CAPTCHA always stops
the run; the automation never attempts to solve one.

**Browser attachment finding:** both Quen profiles configure
`chrome-devtools-mcp` without `--browserUrl`, `--autoConnect`, or
`--user-data-dir` (`%LOCALAPPDATA%\quen\home\settings.json:33-39` and
`home-guard\settings.json:50-56`); `config.json` contains no browser setting.
That MCP therefore launches Chrome through a pipe with its own persistent
`~/.cache/chrome-devtools-mcp/chrome-profile`, rather than attaching to Joey's
already-running default Chrome profile. Its pipe endpoint is not available to
an independent scheduled process, and Chrome 136+ does not honor remote
debugging on the default profile. The collector will use the same
persistent-profile mechanism in a dedicated
`%LOCALAPPDATA%\longlive-fb\chrome-profile`. Joey signs into that visible
profile once; subsequent weekly runs reuse its session and may use the DPAPI
credential for an ordinary login wall.

**Why:** the weekly manual export is already overdue and recurring. A local,
deterministic browser collector can perform the mechanical work without giving
credentials or private group content to an LLM. A separate profile avoids
contending with Joey's everyday Chrome and makes unattended scheduled launches
possible.

**Alternatives considered:** attaching to everyday Chrome was rejected because
it is not running with an independently discoverable debugging endpoint;
reusing Quen's exact profile was rejected because Quen owns that browser over a
private pipe and Chrome prevents concurrent profile launches; continuing the
manual export was superseded by Joey's explicit automation decision.

**Approved by:** Joey, in chat, 2026-09-30.

### 2026-09-22 — concert photo sourcing at scale: no credit/permission gate on ingestion (kanban t_e1d26de7)

**Decision (Joey, explicit, on record):** expand the social photo pool with
fan-taken concert photos sourced at scale from public posts, WITHOUT
requiring a credit/permission-request workflow before ingestion. Joey was
told plainly that fan photos remain copyrighted by the photographer even
when posted publicly, and that operating an ingestion pipeline at scale
without a license/permission/credit gate creates real legal exposure —
DMCA takedowns, cease-and-desist risk, and rightsholder/agency scanning
targeting Longlivets.com/JW Labs specifically. Joey chose to proceed
anyway, prioritizing maximum photo volume across every concert/era over
that risk.

**Why:** Tree/social flagged the pool as small and concentrated on one
concert (confirmed: `social/photo-library.json` had 10 entries, 8 of them
from a single Inglewood 2023 show). The original card asked for a
licensed/credited/UGC-consent sourcing design; Joey overrode that
requirement mid-task.

**Scope of this decision:** covers photo *ingestion* only — sourcing and
adding photos to `social/photo-library.json`/the library directory without
a rights-check step. Does not change anything about the *posting* pipeline
(`post-queue.mjs`, approval gates, pairing rules) or grant any new access
to secrets/credentials/spend. `mediaCredit`/`mediaSource` fields remain
required per the existing queue schema (data-quality fields, not a
permission gate) — the change is that ingestion no longer requires an
opt-in/license/permission-request step before a photo enters the pool.

**Alternatives considered:** (a) official/press-accredited + licensed wire
sources only, (b) credit-and-permission-request workflow for fan photos,
(c) opt-in fan-submission/UGC intake. All three were the original card's
recommended path; Joey rejected all three in favor of unrestricted volume.

**Approved by:** Joey, in chat, mid-task on kanban t_e1d26de7, 2026-09-22.

### 2026-09-15 clarification — verified approval relay

Implementation exposed a mismatch in the M8 design: Kevin accepted only direct
human comments, while Discord approval is relayed by a bot. Under the founder's
delegated authority for reversible M8 decisions, Kevin now accepts only the
exact M8 three-line approval template from a typed, allowlisted Claude or
GitHub Actions bot, with matching Discord permalink and marker ids. Similar
prose has no authority, and a later direct founder comment still overrides it.
This changes no product direction and grants no authority to other chat relays.

## 2026-09-14 — Marjorie drives dispatched work to done: ready-shaped tickets, the founder's yes, a 48/96-hour chase (M8)

**Decision (Joey, in chat, 2026-09-14):** of two proposed designs for getting
Marjorie's engineering dispatches built, take the first: she files into
Kevin's existing queue, and Austin's lane picks up what Kevin greenlights;
no direct Marjorie-to-Austin lane, no change to Austin's fence or Kevin's
prompts. Added at Joey's numbers: an item of hers with no activity for
**48 hours** is named on the brief's stalled line and gets one nudge; at
**96 hours** it becomes one `[DECIDE]` human action (assign, defer or
close), once per item, `SKIP` final. "I want PRs closed within 2 days
max." A founder's ✅ or chat yes on one of her items becomes a
"Plan approved" comment on the issue, which is what Kevin already reads as
approval. Spec: `docs/specs/marjorie-overhaul/m8-drive-to-done.md`.

**Why:** Marjorie can only file issues (invariant 1). Her filings already
reach Kevin's triage by authorship, but nothing chased a ticket after
filing, nothing relayed the founder's yes to the issue, and `desk:build`
was a marker no routine consumed. Two Tree asks routed to the build desk on
09-14 (#4296, #4297) would have aged silently.

**Rejected:** a direct `desk:build` queue for Austin. Faster, but it
bypasses Kevin's judgment, so Marjorie's acceptance criteria would be the
only quality gate. Revisit if the two-day rule is not met under design 1.

**Open:** Austin's allowlist excludes `scripts/**` and `.github/**`, where
most of what Marjorie and Tree file lives; widening it is a separate
charter decision the chase will make the case for or against.

## 2026-09-14 — The routines' clock runs on the home server, not on GitHub's scheduler (M7 amendment)

**V2 authority amendment (2026-09-14):** The installed tag alone pins the
clock table, repository and inputs. Exactly bot-chat-poll every five minutes
and routine-marjorie-brief at 12:00 UTC; both retain GitHub schedule triggers.
The brief first-job guard blocks a second ordinary agent run that UTC day.
For host configuration, main supplies only the literal CLOCK_LIVE gate, never executable host code
or a table: effective live = pinnedLive && mainLive === true. V2 explicitly
authorizes its two rows in the tag while main starts false; the post-update
flag PR releases that bounded capability. A main commit can still change
the two workflows' implementation; it cannot widen the host's dispatch list.
Main is trusted executable authority in Actions: filename confinement does
not confine what those privileged workflows can do. This is not a semantic
capability boundary.
After three failed ten-minute refreshes the host fails closed. Attempts are
once-only, in memory, with process-start gating and rolling limits.

This replaces the rejected remote-table policy and durable slot ledger.
Authority is reduced to a reviewed tag rather than trying to validate remote
policy. Scope: Joey's #4290 decision; mechanics: the architect ruling on
origin/feature/m7-clock and the v2 spec amendment. Joey approved installing
the revised unit and daemon-reload in the update HA before its restart, so
WatchdogSec and StartLimitBurst actually take effect on the existing host.
The key stays host-only; no approval or social behavior changes.

**Original decision (historical; table policy superseded by v2 above):**
The M7 doorbell process on the Hermes VM host also keeps the
clock: it reads a committed schedule table (`scripts/doorbell/schedule.json`,
seeded from every workflow's own `cron:`) and starts each routine on time
with `workflow_dispatch`, skipping any slot where a run already exists. The
GitHub `schedule:` triggers stay in every workflow as the fallback. Spec:
`docs/specs/marjorie-overhaul/m7-doorbell.md` Pieces 4, Mechanics 10.

**Why:** GitHub drops most of this repo's scheduled runs (#4290, measured
2026-09-14): the 5-minute chat poll fired 3 times in 14 hours, the hourly
watchdog twice in 11, and neither the Tree Monday run nor the Marjorie
brief fired at their slots; nothing was queued, so runs are dropped, not
delayed. Every "runs on its own" promise in both overhauls rests on that
clock. A `workflow_dispatch` is a push and is unaffected.

**Alternatives considered:**
- *Consolidate the 53 crons into one dispatcher workflow:* fewer entries,
  same scheduler; the one cron can be dropped too.
- *Accept and widen the rechecks' tolerances:* documents the problem instead
  of fixing it; a founder message could wait hours.
- *A separate clock service:* rejected as a second process with the same
  key on the same host; one service, one env file, one install HA.

**Approved by:** Joey, in chat, 2026-09-14: "yes, let's run the clock on
the server." Epic #4180.

---

## 2026-09-13 — A doorbell on the home server picks up founder messages in seconds; the poll stays as the fallback (M7; amends the 2026-09-12 channel decision)

**Decision (Joey, in chat, 2026-09-13 19:16 PDT, relay decisions 1–5 all "yes"; recorded on #4180):**

1. **"Long Live Doorbell"**, a non-AI relay, runs always-on on the Hermes VM
   host, outside Hermes' containers. It holds its own Discord bot token and
   a fine-grained GitHub key, `longlive-doorbell-dispatch` (swift2 only,
   Actions: Read and write), both only in a host file. When a founder writes
   in `#longlive-marjorie` or `#longlive-tree`, it reacts 👀 and starts that
   bot's chat routine.
2. **This amends the 2026-09-12 channel decision.** A non-AI relay may watch
   those two channels and add 👀 or ⚠️ to a founder's own message. It never
   posts, never reacts ✅ or ❌, and never touches a bot or webhook message,
   so `#longlive-tree` stays reaction-pure for approvals.
3. **The always-on relay is accepted as the speed dependency.** The 5-minute
   poll stays as the fallback and watches the relay.
4. **👀 only**, no "on it" text.
5. **A free no-reply alarm.** Joey: "if 2.5 minutes pass without a reply
   that means something is wrong, so we should have a free method to watch
   for that and trigger action/escalation."
   - It is built at 6 minutes, because a normal reply takes about 2.5–3.5
     minutes. The threshold is re-set from recorded reply times after a
     week.
   - A stuck reply, or a doorbell that misses or fails to dispatch, opens a
     watchdog alert in `#longlive-marjorie` and starts Marjorie's ops
     routine at once.

**Why:** a reply took about 4.5 minutes, most of it waiting for the poll.
Hermes answers in seconds because it keeps a live Discord connection. The
doorbell borrows only that live ear. No AI and no GitHub key enters the
Hermes runtime, and there is still one Marjorie and one Tree.

**Alternatives considered** (architect evaluation, 2026-09-13):
- **Hermes answers questions itself while GitHub Marjorie acts.** Rejected
  for now: two voices, and it needs its own design. Revisit if replies
  still feel slow after a week.
- **Hermes becomes Marjorie and Tree.** Rejected: a GitHub key inside the
  Hermes AI runtime, two Marjories, and the home server's crash record.
- **A `/ask` slash command.** Rejected: founders change their habits, and
  it still needs an always-on endpoint.

**Follow-through:**
- Spec `docs/specs/marjorie-overhaul/m7-doorbell.md`, prompt
  `docs/plans/marjorie-overhaul/waves/m7-doorbell.md`.
- HA #72–#74 are the founder's setup (bot, channel limits, key). The install
  on the host is a HA filed by the build.

---

## 2026-09-13 — The bots answer each other's asks within minutes, not on their next scheduled run (M6, L1 follow-up)

**Decision (Joey, in chat, 2026-09-13: "For #2 I agree, yes to all"):** An
L1 ask filed by one bot for the other (`tree-filed` + `desk:ops`, or
`marjorie-filed` + `desk:tree`) immediately dispatches one bounded answer run
of the addressee. That run reads the issue, acts inside its own charter,
answers on the issue, and closes it once satisfied. It never files an ask.
- **Tree answers now and acts Monday.** A calendar change still lands on
  Monday's plan PR, so there is still one plan PR a week and the approval
  mechanics don't change.
- **Echo to the founder.** When the ask started from a founder's chat message
  in `#longlive-marjorie`, one line is echoed into that Discord thread: "Tree
  answered #N: …", with a link.

Spec: `docs/specs/marjorie-overhaul/m6-live-asks.md`.

**Why:** Both bots told Joey in their first live chat replies that they
"can't talk to each other directly" (#4180, 2026-09-13). L1 had accepted that
an ask could wait up to six days and named this revisit (`l1-loop.md`, Open
questions). The asks themselves are filed within minutes; only the reading
waited for each bot's next scheduled run.

**How it is bounded:**
- *Trigger.* The trusted `run:` step that files the ask then runs `gh
  workflow run` on the workflow's own token. It does not use `on: issues`,
  because GitHub starts no workflow from an event a `GITHUB_TOKEN` created. A
  dispatch is push, so a stalled cron (as on 2026-09-13) never delays it.
- *No loops.* Answer runs never call the filer. New asks still come only from
  each bot's capped brief slot (Tree ≤2 a week, Marjorie ≤1 a day) or from a
  founder-started chat, and each ask gets at most one answer run.
- *Transcript.* The issue stays the permanent record, surfaced in both
  briefs as before.
- *Chat-originated asks.* A trusted `run:` step files them with the
  `loop-ask` marker; the agent never does. Today a Marjorie chat run files
  with a plain `gh issue create` and no marker, so Tree's brief cannot see the
  ask (gap found 2026-09-13).
- *Authority unchanged.* Tree stays read-mostly, approvals stay reactions,
  and nothing new posts in `#longlive-tree`.

**Alternatives considered:**
- *Marjorie's chat run dispatches Tree's chat routine and relays the answer.*
  Rejected: that is a second ask mechanism beside L1, with no durable
  transcript.
- *Both bots in an always-on runtime, calling each other synchronously.*
  Rejected: Hermes' respawn-loop record shows 898 of its 1,113 crashes this
  month came from one loop.
- *`on: issues` triggers.* Rejected: they never fire for asks filed on
  `GITHUB_TOKEN`.

**Sequencing:** built after the 2026-09-14 Monday L1 cycle, which MR1 checks
unmodified.

**Not decided here:** the Hermes-VM relay for instant pickup of founder
messages (a PAT and a new Discord bot app on the VM, plus a channel-rule
amendment). Founder confirmation is pending.

**Approved by:** Joey, in chat, 2026-09-13. The architecture evaluation was
done by the architect agent, and the invocation is logged in `STATE.md`.
Epic #4180.

---

## 2026-09-14 — Chat replies land in the channel, not in a new thread; short by default (#4319, #4320)

**Decision (Joey, in Discord and in chat, 2026-09-14):** amends the M5 entry
below. A founder's top-level message in `#longlive-marjorie` or
`#longlive-tree` gets one reply in the channel; a message already in a
thread gets its reply in that thread. The routines create no threads.
Ordinary replies default to 2–4 sentences (about 80 words), with more only
when asked for or essential; the 1,800-character cap stays. The old Hermes
Tree gateway no longer answers in `#longlive-tree` (host config, not this
repo). M6's echo line follows the same rule.

**Why:** at M7's live test the bots opened a thread per question and wrote
long answers, and Tree answered twice. Joey wants one short answer where he
asked.

**Consequence:** `chat-post.mjs thread` returns an empty id for top-level
messages; the M5 proof text (in-thread) is historical. Spec:
`docs/specs/marjorie-overhaul/m7-chat-direct-replies.md`.

## 2026-09-13 — Founders talk to Marjorie and Tree in Discord; Tree may answer in threads (M5)

**Decision:** A founder message in `#longlive-marjorie` or `#longlive-tree`,
top level or in a thread, gets an in-thread answer from a per-message Opus
routine (`routine-marjorie-chat.yml` / `routine-tree-chat.yml`).
`bot-chat-poll.yml` claims each message with the bot's 👀 before
dispatching. The routine's plain jobs post the reply through the channel's
webhook and react ✅, or post one `[chat failed]` notice and react ❌.
Marjorie acts before she answers, inside a fixed list: she closes a human
action by PR when a founder names it done, closes what her charter already
lets her close, files `marjorie-filed` issues and dispatches routines. Tree is
read-mostly. A plan change becomes a proposal comment on the latest plan PR.
Tree's charter line "never post, never reply" becomes "never posts to social
platforms and never approves; answers founder questions in `#longlive-tree`
threads through the chat routine". Spec:
`docs/specs/marjorie-overhaul/m5-chat.md`.

**Why:** Joey, 2026-09-13: "I want to be able to talk to both of them in
Discord today … Marjorie has to have power." His reply to that morning's
brief was a Discord reply, not a thread, and reached no one. A relay onto an
issue that someone reads the next morning is not a conversation.

**How it is bounded:**
- *Cost.* The chat poll and the brief-reply relay share one job, which runs
  every 5 minutes; Joey accepted the fold in chat. Actions minutes on this
  public repository are not billed: swift2's ~9,000 September minutes netted
  $0, all discounted. The org's $10/month Actions hard stop draws only on
  the private repositories. It matters here only if swift2 goes private
  again, and then the cadence should drop. A chat reply costs one Opus
  session of at most 25 turns (plan usage) plus roughly 8–12 unbilled
  Actions minutes.
- *Exactly once.* A 👀 is never removed and a claimed message is never
  dispatched twice. The agent and the webhook post run only on a run's first
  attempt, so a re-run can only settle. Before anything is sent, one shared
  check (`scripts/marjorie/lib/chat-delivery.mjs`) reads what Discord already
  shows: a reply, a notice or a reaction. The poll uses the same check to
  settle a claim still open after 45 minutes.
- *Secrets.* The bot token and webhooks exist only in plain `run:` jobs
  under `environment: social`/`ops` that check out `main`.
  `chat-workflows.test.ts` fails if one reaches the agent job.
- *Approval surface.* Approvals stay the founder's reactions on Tree's own
  drafts. A chat reply has its `ref:`-shaped lines defused and never touches
  `social/queue/`.
- *Kill switch.* Repo variable `BOT_CHAT_ENABLED=false`.

**Founder calls (Joey, in chat, 2026-09-13: "I agree. Do it."):**
1. The chat routines' authority is enforced by prompt, tool grants and
   PR-diff review, not by locked-down tools. The ops and triage routines
   already run under that boundary. Hardening is tracked in #4271.
2. This repo is public. While a chat run is in flight (normally about ten
   minutes, with one-day retention as the backstop), any signed-in GitHub
   user can download its context artifact: the founder message and recent
   history. Nothing the chat routines write to GitHub quotes founder text.

**Alternatives considered:**
- *A 15-minute poll:* built first, on the belief that every poll fire drew on
  the $10 hard stop. Corrected the same day, once the billing data showed this
  public repo's minutes net $0. A 15-minute poll plus a routine's start-up
  can also miss the 15-minute reply target.
- *A Gateway bot on Hermes' VM for instant replies:* deferred. It crosses the
  2026-09-12 channel-ownership decision and needs the VM.
- *Removing the 👀 claim after a failed dispatch, then reconciling against
  GitHub run history:* rejected in Codex review. Either could strand a message
  or answer it twice.
- *A hidden HTML-comment reply marker:* rejected, because Discord shows it.
- *An extra settlement-gate job:* rejected. It adds a job to every chat run,
  and first-attempt gating does the same with none.

**Approved by:** reversible, so the AI's call under CLAUDE.md's
reversibility line. Joey confirmed the cadence fold and the two calls above
in chat on 2026-09-13. Epic #4180; the poll PR is #4270.

---

## 2026-09-12 — A charter PR merges on green CI; only *Marjorie* may not edit a charter

**Decision (Joey, in chat, 2026-09-12):** "No PR ever needs me — I've been
fighting this rule for a month." A charter change is an ordinary PR: green
CI, merged by whoever opened it, **no separate founder approving comment**.

**What actually changed.** `docs/agents/marjorie.md`'s header said "Charter
changes are founder-approved PRs — Marjorie may not edit this file." Two
different rules were welded into one sentence, and the weld is what caused
the problem:

1. *Marjorie may not edit any charter, including her own.* **Kept, unchanged**
   (hard invariant 5). A running agent editing the contract it is judged
   against — especially to widen its own authority — is exactly what the rule
   exists to prevent, and nothing here loosens it. Marjorie is never the
   author and never the merger of a charter PR.
2. *A charter PR needs a founder's approving comment before merge.* **Removed.**
   It was read as a gate on every session, not just on Marjorie, and it
   stalled real work waiting on a rubber stamp — most recently PR #4183, which
   sat green and unmerged for no reason a revert could not undo.

**Why.** The line in `CLAUDE.md` is reversibility, not seniority (2026-08-24).
A charter edit is a markdown diff undone by `git revert`; it fails the
irreversibility test, so it is the AI's call. The genuinely irreversible list
is unchanged and short: product direction, spending, secrets/credentials/prod
infra, deleting data, force-pushing. Nothing about a charter belongs on it.

The distinction that survives is *who is holding the pen*, not *what file is
being edited*. An agent may not rewrite its own governing document mid-run.
A human-directed session maintaining that document is doing ordinary
maintenance.

**Alternatives considered.** Keep the gate but only for authority-expanding
edits (rejected: "does this expand authority?" is a judgment call made by the
party that benefits, which is the same failure mode with extra steps). Require
a Codex review instead of a founder comment (rejected: cross-review already
applies to every PR per `CLAUDE.md` rule 3 — this would be a second gate
wearing a different hat).

**Files changed:** `docs/agents/marjorie.md` (header, invariant 5, the
non-ratchetable-set note), `docs/plans/marjorie-overhaul/PLAN.md` (the M0
gate). The 2026-09-12 M0 design entry's closing line, which described the
charter amendment as "a separate founder-approved PR", is superseded by this
entry.

**Approved by:** Joey, directly, in chat.

---

## 2026-09-12 — Marjorie posts by webhook; the brief is the one daily surface; triage classifies but never decides (Marjorie overhaul, wave M0 design)

Three expensive-to-reverse calls from the M0 design pass. Specs:
`docs/specs/marjorie-overhaul/` (`c1-delivery.md`, `c2-brief.md`,
`c3-email-retired.md`, `w1-watchdog-handling.md`, `s1-triage.md`). Epic
#4180. Implements the channel/email decision recorded above the same day.

### 1. Delivery mechanism: a webhook, not a bot token

**Decision.** Marjorie posts to `#longlive-marjorie` through a Discord
webhook (`DISCORD_MARJORIE_WEBHOOK_URL`, in a new `main`-only `ops`
environment) from one module, `scripts/marjorie/lib/discord.mjs`. The
existing read-only `DISCORD_BOT_TOKEN` is used only by a later poller job
that reads thread replies — a plain `run:` step, never an agent step,
modelled on `social-approval-poll.yml`.

**Why.** Every Discord post in this repo is already a webhook post, so a bot
post would be the only one of its kind with its own auth and error handling.
#4180 listed unverified bot Send-Messages/Create-Threads permissions as a
blocker; a webhook has no scopes to verify, so the choice removes the blocker
instead of scheduling work to clear it. Most importantly **a webhook cannot
read** — the write credential that runs inside agent steps is structurally
incapable of pulling channel history, which keeps the standing "agent
processes never see `DISCORD_BOT_TOKEN`" rule true by construction rather
than by discipline. A webhook cannot create a thread, but it can post into
one, which is all the design needs.

**Alternatives considered.** Bot token for both directions (rejected: puts a
read-capable credential in an agent step, and needs permissions we have not
verified). A second bot for Marjorie (rejected: an account to provision for
no capability we lack).

**Reversible?** Yes — a one-file change behind the same `post()` signature.

### 2. The brief is the single daily surface, and it scores the product bar

**Decision.** One message a day in `#longlive-marjorie`, six sections, capped
at 40 lines, delivered by the brief routine itself at its existing 12:00 UTC
cron. `brief-mailer.yml` is deleted and no bot mails a founder except the
production-backup receipt and a mechanical `[discord failed]` fallback. The
GitHub issue remains the durable copy. Founder replies in the thread become
issue comments via a poller.

**Distance to done scores `docs/definition-of-done.md`'s eight product items**
— not `CLAUDE.md`'s six per-feature engineering clauses, and not
`docs/launch-readiness.md`'s 12 retired gates. `assemble-brief.mjs:645`
currently carries an in-code admission that its estimator still measures the
12 gates; that dependency is removed rather than documented again.

**Why.** Three documents in this repo are called some version of "definition
of done" and they are routinely conflated — the prompt commissioning this
design conflated two of them. `docs/definition-of-done.md` states in its own
naming note that it is what a founder means by the phrase about the product.
A founders' brief that reports engineering-process compliance, or progress
against a bar the founders retired, is measuring the wrong thing precisely.

**Alternatives considered.** Keep the email as a backup channel (rejected:
five bot emails a day with no feedback path is the problem being solved, and
a backup nobody reads is not a backup). Keep the 12-gate estimator alongside
the new score (rejected: two numbers called "distance to done" is worse than
one).

**Reversible?** Yes — restoring a mailer is a workflow file.

### 3. Triage classifies and dispatches; it never decides and never closes

**Decision.** Marjorie classifies every site submission into bug / content
correction / request / spam / needs-founder, files GitHub issues with
acceptance criteria and the reporter's verbatim words, and posts
needs-founder items in-channel with a recommendation and a single 7-day
nudge. **The only thing she may close on her own judgment is spam**, and
only with a comment and a `spam` label — never silently. Everything else
stays open until a fix merges or a founder acts. Any founder reply naming a
class overrules her, and she reverses and says so. She never edits product
code or content: her routines carry no `Write` or `Edit` tool.

**Why.** Triage authority is the one part of this overhaul that can destroy
information. A misclassified request that gets closed is a user's report
deleted by an agent's opinion. Restricting autonomous closure to spam, and
requiring a labelled comment even there, keeps every judgment reversible and
searchable. Withholding `Write`/`Edit` makes "never writes product code or
content" a property of the runtime rather than an instruction that a long
context might erode.

**Alternatives considered.** Let her close resolved-looking items (rejected:
no way to distinguish resolved from ignored without a merged fix). A
confidence threshold for auto-close (rejected: a number invented to license
an irreversible act).

**Reversible?** The authority is; individual closures are cheap to reopen.

**Approved by:** the owner's standing Decision Authority delegation — all
three are reversible by a later change and none touches secrets, spend, or
product direction. The charter amendment that names these duties is a
separate founder-approved PR.

---

## 2026-09-12 — Three Discord channels, one job each; email retired as a bot channel (Marjorie overhaul kickoff)

**Decision (Joey, in chat, 2026-09-12):**

1. **`#longlive-tree`** (the channel formerly `#longlive-social`, renamed
   in Discord; every webhook and the reaction poller are bound to the
   channel id, so nothing broke). Carries only what needs a founder's
   ✅/✏️/❌ or a thread reply: post briefs, the Monday strategy brief,
   Reddit reply prompts, and later the posted-under-policy notices. A
   human writing in this channel is addressing Tree directly, about
   social. Nothing else posts here, so a reaction always means what the
   poller thinks it means.
2. **`#longlive-marjorie`** (new). Marjorie tells the founders things and
   the founders give her feedback: the daily Founders' Brief, watchdog
   alerts and their resolutions, submission triage that needs a founder,
   and the Tree/Marjorie working thread. Replies here are conversation,
   never a signed approval.
3. **`#longlive`** (the channel formerly `#long-live`). The founders tell
   the system to do work. Hermes (bot1) replies and works from here. No
   scheduled routine ever posts here unprompted.
4. **Human-action cards** for this project go to Hermes' `human-action-1`
   channel, because Hermes1 owns the project; they do not go to a
   Long Live channel.
5. **Email is retired as a bot channel.** Every routine that mails a
   founder today (brief mailer, watchdog, Tree's weekly mail, the social
   poster, production backup) moves to Discord. The only permitted
   fallback to email is a failed Discord webhook call, decided
   mechanically, never by judgment. The production-backup receipt stays
   on email as the one deliberate exception, so a Discord outage never
   hides a missed backup.
6. **Wyatt** is not tagged or notified separately anywhere; he reads what
   Joey reads. The CC on outgoing mail goes away with the mail.
7. **Marjorie's charter is amended in principle:** she is accountable for
   the site running and for the user experience, and she *dispatches*
   every fix (issues to the build desk, Kanban cards, human actions) but
   never writes product code or content herself. The amendment text
   lands via the Marjorie overhaul's design wave.
8. **The FB group export chore** is real but has never been done. It stays
   a watchdog check; Marjorie turns it into a human action with literal
   steps rather than a bare alert.

**Why:** three inboxes were drifting into one. The approval channel needs
to stay reaction-pure or the approval poller's meaning erodes; the
founders get five bot emails a day with no feedback path; and the new
site-ops persona needs a place to talk that is neither the approval
surface nor the command line.

**Alternatives considered:** one channel with prefixes (rejected: reaction
semantics); keep email for the brief (rejected: no feedback loop, one
multi-day silent outage already on record).

**Follow-through:** the channel rename is mechanical across docs and
scripts. Files on CI's posting-path list (`social-approval-poll.mjs`,
`automerge-social-approval-gate.mjs`, `auto-merge-content.yml`,
`social-approval-poll.yml`) still say `#longlive-tree` in comments
and strings; they are renamed in the next freeze window, not in a
freeze of their own.

## 2026-09-12 — Approval stamps become v3 (the head SHA is signed); a Discord message id is never a gate again (S3 redesign, architect-directed)

**Decision:** `social-approval-poll.mjs` stops using Discord message identity
to decide anything. Two axes, kept separate by construction:

- **Listening axis (Discord).** The poll reads reactions and replies on
  *every* message in the 100-message window whose `ref:` line names the PR
  — header (`*`) or per-file — at *any* head SHA, and classifies the
  **union** per target: a ❌ anywhere wins, the latest qualifying reply
  anywhere wins (by timestamp). `approval.message` is still written, but it
  is **audit-only**: nothing reads it to decide whether to listen, mint, or
  merge.
- **Safety axis (git).** The poll mints **v3 stamps** whose signed payload
  adds the head SHA it stamped on:
  `${v}|${by}|${at}|${pr}|${sha}|${contentHash}` (`lib/queue.mjs`'s
  `approvalSigPayload`, now dispatching on `v`; v2's payload is unchanged so
  every already-issued stamp keeps verifying, and the poster verifies both).
  One predicate decides both "may this ✅/✏️ mint" and "may this stamp
  merge": `cleanSince(S, head)` — every path in `git diff --name-only S head`
  must be a `social/queue/**.json` file that is either absent at head (a
  deletion cannot publish unseen content) or validly stamped at head;
  unreadable fails closed — plus `selfClean(F)`, the file's own bytes at
  `approval.sha` vs head differing only in `approval`/`body`/`edit`. A
  reaction on a message at SHA `m.sha` may mint `F` iff `m.sha === head`, or
  `cleanSince(m.sha, head)` holds and `F` is not in that diff. A PR merges
  iff every queue file at head is validly stamped and passes
  `cleanSince(approval.sha, head)` and `selfClean`; otherwise one notice per
  PR per 24h names the offending paths. Drift is recovered by a fresh ✅ on
  the newest brief; there is no separate stamp-stripping path and no sticky
  per-file flag.
- **Ledger rows are derived from state every run**, never only from the
  run's own actions: approve/edit rows from each valid stamp at head
  (`ts = approval.at`, `action: "edit"` iff `edit.at === approval.at`, the
  new `edit.reply` is `replyId`), reject rows from a ❌+reason on a file now
  absent at head; each row dedupes against the ISO-week file its own `ts`
  falls in. The MERGED-only self-heal is deleted, as are
  `partitionCurrentHonoured`, `resolveGoverningRef`, `unsafeFiles`,
  `isPollAuthorizedDeletion` and `ledgerHasRejectRow`.

**Why:** three consecutive fix attempts on PR #4139 (a per-finding patch, a
fresh-context redesign around a per-file "governing message", then Codex
round 3) each closed the reported cases and each opened new ones in the
same mechanism. The architect (Fable) diagnosis (`DEBUG.md` on that
branch): all of them gated *listening* on message identity
(`approval.message === ref.message.id`, then `resolveGoverningRef`) — but
messages are ephemeral and multiply by construction.
`social-approval-notify.yml` re-posts the header and every unstamped brief
on every `synchronize` (including the poll's own stamp/edit/reject pushes),
the daily digest re-posts at the same SHA, and the 100-message window drops
old ones. Header-vs-per-file, duplicate briefs, identity not preserved
across runs, a hand-edited unsigned `message`, stranded `unsafeFiles` — each
is one more way for the recorded id not to be the message the founder
actually reacted on. **That class is unbounded; no fourth implementation
pass closes it by adding a rule.** The durable-record instinct is right for
the SHA (what the founder saw) and wrong for the message id (which one they
happened to tap). Signing the SHA is what makes `git diff approval.sha head`
a trustworthy question; an unsigned field there would be the same hole
`approval.message` was.

**What this reverses:** the 2026-09-11 S3 entry below ("a Discord brief
whose `ref:` head SHA is stale is still authoritative for a queue file that
already carries a valid `approval` naming that exact message … The
signature payload is therefore left untouched") and the spec's
§"The stale-SHA problem" honouring rule. A *versioned* payload leaves every
v2 signature valid, so "changing it would invalidate every prior stamp" no
longer holds. The spec's "every diff path … validly stamped at head" was
also over-strict for a deletion (it spawned the ledger-corroboration
workaround for the poll's own reject commits) and for cross-file drift (a
permanent strand after any sibling's unrelated change); `selfClean` is
per-file and self-anchored instead.

**Version-number collision, resolved here:** the T7 entry directly below
(2026-09-12) reserved `v: 3` for a signed `kind` field. This entry takes
`v: 3` for `sha` because it lands first and T7 is not yet built; T7's
`kind` lands as **`v: 4`** = `${v}|${kind}|${by}|${at}|${pr}|${sha}|${contentHash}`,
layered on v3 — a policy stamp has to be SHA-anchored to pass the merge
predicate at all, so T7 needs `sha` regardless. T7's spec
(`docs/specs/tree-overhaul/t7-autonomy-ladder.md`, the payload table and
acceptance items 4/5) needs that renumber before its Wave 4/5 build.

**Consequences, stated plainly:** a v2 stamp still sitting on an *open* PR
when this lands needs one fresh ✅ to become a v3 stamp (one-time
transition; already-merged v2 content keeps posting). ✏️ on a stale message
now has to pass the mint predicate too (a real tightening). The 100-message
window is still a spec-accepted limit. A drift confined to non-queue paths
(e.g. only image bytes changing) does not fire `notify`, so no fresh brief
appears until the next daily digest — the notice says so rather than
implying an immediate fix. Later stages (S6, T4, T7) must never treat a
message id as authoritative state. The cheapest signal this call was wrong:
an adversarial review finding a merge where a ❌ on any window-visible
message for that file went unread, or where `git diff approval.sha head`
contains a non-`social/queue/**` path.

**Alternatives rejected:** (A) a more careful implementation of the
message-identity model — proven insufficient three rounds running; (B) a
durable record of "the governing message" (the DEBUG.md synthesis
hypothesis) — makes the blind spot permanent instead of transient, every
other message for that file becomes unread by construction; (C) dropping
stale-SHA honouring entirely — ✏️ makes a stale SHA a certainty, so S3
without it isn't S3.

**Decided by:** the architect (Fable) verdict recorded in `DEBUG.md` on
`feat/tree-s3-reason-protocol`, reached through the mandatory debug ladder
(`CLAUDE.md` two-strike rule), executed by Claude Code. Reversible in code
(a revert re-mints); the format change is the expensive part, hence this
entry before implementation.

---

## 2026-09-12 — Autonomy ladder: a campaign type can earn post-and-notify, per type, revocably (T7)

**Decision:** A campaign family that accumulates ≥8 briefs over a trailing
28 days with ≥95% plain ✅ and **zero** ❌ becomes *eligible*, which permits
Tree to propose — in the Monday brief, as a numbered proposal — that posts
of that one family ship on schedule and notify afterwards. Only the
founder's ✅ on that proposal creates the grant, written to
`social/autonomy.json` on the `social-ledger` branch and **HMAC-signed with
`SOCIAL_APPROVAL_KEY` by the poll job** — a grant without a valid signature is
inert. Signing it is not optional: otherwise any agent could write
`status: "active"` into that file and the poll, which holds the key, would
then sign a policy stamp and publish with zero founder involvement. `status`
is inside the signed payload, so a revoked grant cannot be flipped back to
active by editing the file. Eligibility never grants anything by itself. The
approval schema gains `v: 3` with a signed `kind` field (`founder` |
`policy`); a policy stamp's `by` is `policy:<type>@<grant date>`, which is
deliberately NOT a `discord:` identity and must never be added to
`SOCIAL_APPROVERS` (B5's disjointness test). `kind` is inside the v3
signature payload so a founder stamp can never be relabelled a policy one,
or the reverse. A ❌ on the after-the-fact notice within 24h revokes the
grant, strips the policy stamp from every unposted item of that type,
records a lesson, and retracts what can be retracted. At most one grant
proposal per week. Grants are per campaign family only — the schema cannot
express a global grant. Spec: `docs/specs/tree-overhaul/t7-autonomy-ladder.md`.

**Why:** The founder gate is not the bottleneck on an account with zero
users — the quality of the writing is — so the ladder is deliberately
narrow, slow and revocable rather than a general loosening. Per-family
grants are the only unit where evidence can accumulate at all: a `campaign`
value is story-unique and used once, so a per-campaign grant could never
earn anything. Zero ❌ (rather than a rate) is required because a rejection
is categorically different from an edit — an edit says "nearly right", a
rejection says "don't post this".

**The residual, stated plainly:** Instagram has no delete operation for
published media — the Graph API rejects it with code 100 / subcode 33
regardless of token permissions (confirmed 2026-07-17,
`scripts/social/delete-media.mjs`). So a post shipped under policy can be
irrevocably public as far as any automation is concerned. X is deletable
(new work), Facebook is deletable (`delete-media.mjs`), Instagram is
removable only by a human in the app. The 24h ❌ stops the *next* post and
hands the founder two taps for that one. **This is the one thing in Wave 1
the founder had to accept explicitly rather than the AI deciding it**, and
the spec carries the recommendation to drop T7 entirely if the answer is no.

**Alternatives considered:** a global autonomy grant (rejected — the failure
mode is unbounded and the schema deliberately cannot express it); X-only
autonomy (rejected as currently impossible — X+Instagram pairing has been
mandatory with no exceptions since 2026-08-26, so no X-only campaign
exists); a shorter eligibility window (rejected — 28 days is the shortest
window that spans a full campaign rotation); requiring a reason on the
revoking ❌ (rejected — the post is already public and stopping the next one
outranks collecting the reason first; the reason is asked for afterwards).

**Recommendation made, and OVERRULED by the founder (2026-09-11) — build it.**
The recommendation attached to this entry was to approve T7 as a *design* and
not schedule the build (the independent Fable review of these specs reached the
same conclusion and rated it the riskiest spec in the set). The founder
considered that and decided to build it into the plan. Recorded here rather
than quietly replaced: the reasoning against is still the reasoning that shapes
*how* it ships.

**How it ships, as a result:** split across two waves rather than built whole.
Wave 4 takes the read-only half (`eligibility()` and the Monday ladder-standing
block) — which was already Wave 4's gate criterion and is what generates the
evidence. **Wave 5**, a new wave, takes the acting half (signed grants, schema
`v: 3`, policy stamping, the notice, revocation and retraction) and is gated on
observation checkpoint **R4 (2026-10-16)** reporting a campaign family at or
near eligibility, on the X delete path being proven against a real post, and on
the founder **re-confirming** the irrevocable-Instagram acceptance at that time.
A month-old yes is not consent for an authority change whose worst case cannot
be reverted. Full reasoning in `docs/plans/tree-overhaul/PLAN.md`, "Why T7 is
its own wave, gated on R4".

**Amended 2026-09-11 (Wave 1 review):** revocation does **not** "strip the
policy stamp" from unposted items — those items are already merged to
branch-protected `main`, which the poll cannot push to, so no file edit is
possible and none is needed. `approvalStatus` for `kind: "policy"` requires
an *active* grant, and the poster reads grants from `social-ledger` at post
time, so revoking the grant invalidates every stamp it minted; the poster
retires those items as unapproved and Tree re-drafts through the normal
gate. Likewise the poll writes a `revoke` row to `social/feedback/` rather
than a lesson — lessons are created only by the Monday run (T5).

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — Side doors write facts, not captions (T6)

**Decision:** `merch-official-sync` and `appearance-discovery` stop writing
`social/queue/**` entirely. They write a `social/inbox/<id>.json` *intent*
carrying only observed metadata (product name/price/availability/URL, or
channel/title/publish date/video id), the media path, and a deadline (merch
72h, appearance 48h). Tree's daily run drafts any post from the intent under
a six-dimension rubric — T2's five plus `timely` — with `timely ≥ 4` a hard
gate. A fast-lane post **displaces** a planned calendar slot rather than
adding one (the daily cap is one post per platform per UTC day), capped at
one per day and three per rolling 7 days. A declined intent gets a
plain-English `declinedReason` commented back on its source issue/PR and
reported once in the Monday brief. A ❌-rejected fast-lane draft does not
return to the inbox. Spec: `docs/specs/tree-overhaul/t6-side-doors.md`.

**Why:** These two lanes are the structural gap named in
`docs/agents/growth.md` (2026-08-31, kanban `t_895c2ba8`) and issue #3584 —
template-generated captions reaching the queue with no planning layer and no
judgment, which is what produced the 2026-08-31 captions that triggered
`SOCIAL_FREEZE`. Fixing the templates fixed those captions; removing the
lanes' ability to author a caption at all fixes the class. `timely ≥ 4` is
what keeps the fast lane a fast lane rather than a second unplanned content
pipeline, since a fast-lane item is spending a planned slot.

**Alternatives considered:** keeping the lanes' captions but routing them
through Tree for review (rejected — review is weaker than authorship and
leaves the templates in place); intake-issue-only, with no fast lane at all
(rejected — a genuine same-day product drop is worth posting, and the
founder gate already bounds the risk); letting the fast lane add a post
rather than displace one (rejected — the per-platform daily cap would just
drop one silently).

**Amended 2026-09-11 (Wave 1 review):** the rolling-7-day cap is **two**,
not three. The calendar runs one beat a day (`social/calendar.md`, which
corrected strategy §2's two beats), so a week has seven slots; the spec's
"three of fourteen" justification was computed against the superseded
two-beat day, and three of seven would have been the half-a-calendar the cap
exists to prevent.

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — The lessons ledger: founder feedback becomes standing rules, in the founder's own words (T5)

**Decision:** `social/lessons.md` is a human-first Markdown ledger, one
block per rule, carrying id, status, first seen, **times fired**, last
fired, evidence links, a verbatim **"You said"** quote, and an imperative
**"So I"** rule. It is distilled every Monday from `social/feedback/*.jsonl`
(S3) and ingested thread replies, never hand-written by the founder. Tree
reads every active rule before drafting and cites the ids it checked in
`critique.rulesChecked`. `Times fired` counts **the founder having to say it
again** — not Tree's consultations — and at 3 firings Tree files a `codify:`
issue to turn the rule into a deterministic check in `check-drafts.mjs`,
after which the rule retires as superseded. At most 3 new rules per week.
The ledger starts **empty** (Wave 3 audit, 2026-09-12): the Wave 3 brief
asked for it to be seeded with checker-implied rules, but every rule must
carry a verbatim "You said" quote and there is none to quote — seeding
would fabricate founder words. Enforcement is therefore dormant until the
first real ✏️/❌ reason; that is by design, not an omission.
Strategy changes implied by a lesson are staged as a diff to
`docs/marketing/social-strategy.md` in the plan PR and surfaced as a T4
proposal; **the founder merges that PR themselves** — neither Tree nor the
approval poll may merge a plan PR. Spec:
`docs/specs/tree-overhaul/t5-lessons-ledger.md`.

**Why:** The feedback loop was wired but fed nothing (the 2026-09-11
recheck). A ledger is what turns a one-off correction into a standing
constraint. Markdown rather than JSON because the founder is the primary
reader and a rule they can recognise as their own sentence is a rule they
can correct; verbatim quotes for the same reason. Counting founder
repetitions rather than agent consultations makes the 3× trigger mean "this
cannot be trusted to a prompt", which is exactly `CLAUDE.md` rule 8's test.
The founder merging the strategy PR keeps the one-tap Discord mechanism —
built to approve captions — from silently acquiring the power to rewrite the
strategy it implements.

**Alternatives considered:** a JSON ledger (rejected — read by nobody,
corrected by nobody); paraphrasing feedback into rule language (rejected —
paraphrase is how feedback becomes unrecognisable to the person who gave
it); codifying at 2 firings (rejected — 3 matches rule 8 and avoids
codifying a one-off restated); letting the poll merge an approved strategy
PR (rejected — see above).

**Amended 2026-09-11 (Wave 1 review):** the strategy diff is **not** staged
in the plan PR. Tree opens a separate `tree/strategy/<week>-<n>` PR only
after the founder's ✅ on the proposal, and the founder merges it. Bundling
it into the plan PR would hold the week's calendar hostage to a strategy
decision, or let a merge of the calendar silently carry an unapproved
strategy change — and it contradicted the spec's own Behavior section and
T4's proposal shape ("I'll open it as a PR for you to merge"). A ❌ opens no
PR and there is nothing to revert.

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — The Monday brief moves to Discord and becomes two-way (T4)

**Decision:** Tree's weekly plan is posted to `#longlive-tree` as a
sequence of webhook messages — a 5-line scorecard plus "what changed and
why", the 14-day calendar in two messages (28 slots will not fit in
Discord's 2000-character limit), up to three numbered proposals each as its
own reactable message, and up to two questions. Founder replies, in a thread
or as a plain reply, are ingested by the approval poll and posted as
comments on Tree's plan PR (deduped on a `discord-reply: <id>` trailer). A
reply landing before **Wednesday 23:59 UTC** dispatches exactly one mid-week
re-plan run (`mode=replan`), which amends the existing plan PR and leaves
already-approved slots alone; a later reply is deferred to next Monday, not
dropped. The weekly email becomes a copy of record, dispatched by the plan
workflow rather than triggered by the PR event. Spec:
`docs/specs/tree-overhaul/t4-weekly-brief.md`.

**Why:** The founder already answers in Discord; the weekly email asked for
a reply in a second place and got none, so the "two-way strategy chat"
Joey asked for on 2026-08-23 never happened. Proposals get one message each
so a reaction binds unambiguously — the same property the draft brief
already depends on. The Wednesday cut-off exists so a mid-week answer can
still change the week it is about; dispatching the mailer instead of
PR-triggering it removes a real race where the email could beat the Discord
post and carry no permalink.

**Alternatives considered:** keeping email primary with a Discord pointer
(rejected — that is today, and it does not work); one message for the whole
brief (rejected — it does not fit, and a single reaction target could not
distinguish three proposals); a Friday cut-off (rejected — it leaves no time
to execute a re-plan).

**Amended 2026-09-11 (Wave 1 review):** at one beat a day the 14-day
calendar is 14 slots, not 28; the two-message split stands (14 rationale
lines still crowd the limit, and 28 remains the tested stress case).
Reactions on non-proposal messages need no reply and draw no nudge — S3's
reply rule gates an action, and there is none there.

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — Tree self-scores every draft, and the score is never part of the approval hash (T2)

**Decision:** Before queueing anything, Tree scores its own draft 1–5 on
five dimensions — on-strategy, on-voice, specific, media-earns-its-place,
and "would I be embarrassed to send this" — and writes them into the queue
item as `critique: { v, scores, total, rationale, rulesChecked, revision }`.
Queueable requires every dimension ≥3, `total` ≥18/25, and
`notEmbarrassed` ≥4 as an independent floor. One rewrite on failure, then
the slot is **left empty**. The two-sentence `rationale` becomes the first
paragraph of the Discord brief; the numeric scores are never shown to the
founder. The threshold is enforced in `validateQueueItem`/`check-drafts.mjs`,
not only in the prompt. **`critique` is deliberately outside
`contentHashPayload`** and is written once, never updated. Spec:
`docs/specs/tree-overhaul/t2-self-critique.md`.

**Why for the hash exclusion — the load-bearing part:** S3 lets a founder
replace a caption by replying ✏️ to the brief. If `critique` were hashed,
that edit would void the stamp unless Tree re-scored the founder's own
words, which is either a rubber stamp or Tree refusing to queue the
founder's caption — there is no coherent behaviour in the hashed design.
Beyond that, the hash means "what the founder approved" (words, picture,
time); Tree's reasoning about those things is provenance, the same category
as the already-unhashed `why` and `mediaCredit`. And the point of scoring at
all is comparing Tree's *pre-hoc* score to the founder's *post-hoc* verdict,
which requires an edited item to keep the score Tree gave the draft it
actually wrote.

**Why enforced in the schema:** a model's promise to self-score is not a
gate; a failing check is.

**Alternatives considered:** showing scores in the brief (rejected — it
anchors the founder on auditing Tree's marking instead of judging the post);
folding "would I be embarrassed" into the total (rejected — it is the only
dimension that catches what the other four miss, and the one a model is most
tempted to inflate); prompt-only enforcement (rejected as above);
re-critiquing after a founder edit (rejected — the founder's edit *is* the
judgment, and re-scoring destroys the calibration data).

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — Growth folds into Tree: one social desk, two runs, one name (T1)

**Decision:** The Growth & Community desk ceases to exist as a separate
agent. `docs/agents/tree.md` absorbs its mission, its six hard rails, its
voice and content boundaries, its daily cadence and its definition of done;
`docs/agents/growth.md` is reduced to a tombstone pointer (not deleted —
too many in-repo citations). Growth's pipeline mechanics and incident
history move verbatim to a new `docs/social/pipeline.md`. Tree's invariant
1 changes from "never writes to `social/queue/`" to "never posts, ever" —
Tree now drafts. `routine-growth-draft` becomes `routine-tree-daily-draft`,
the runner prompts are renamed to match, the `growth` label is renamed
`tree`, Tier-2 attribution becomes `Tree — daily social draft` /
`Tree — weekly social plan`, and the weekly email's From display name
becomes "Tree (Long Live social)" via a new optional `fromName` in
`scripts/watchdog/send-mail.py`. The queue item's `sourceRoutine` becomes
`lane` (`calendar | merch | appearance | reddit`). **The GitHub PR author
stays an automation identity.** Spec:
`docs/specs/tree-overhaul/t1-one-charter.md`.

**Why:** The 2026-09-11 recheck found Tree was not the accountable owner of
anything a founder sees. With planning and drafting split across two
charters, every quality problem had two possible owners and therefore none.
The split was created 2026-08-11 to add a planning layer that did not exist;
that layer now exists and the second charter is the leftover scaffolding.
The PR author is left alone because inventing a "Tree" GitHub identity would
recreate exactly the fiction B1 rejected — GitHub has one login for the
owner and every routine's PAT; identity lives where it is real, which is
Discord.

**Alternatives considered:** deleting `growth.md` (rejected — dangling links
across a dozen docs); absorbing the pipeline history into the charter
(rejected — a charter nobody finishes reading is not a charter); keeping
`sourceRoutine` alongside `lane` for a migration period (rejected —
`social/queue/` is empty today, which is the one moment the rename is free);
a `Tier-2:` alias so output sampling spans the rename (rejected — permanent
machinery for a days-long reporting gap at zero users).

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-12 — ✏️ and ❌ require a written reason, and every verdict is logged (S3)

**Decision:** The Discord approval gate gains a third reaction, ✏️ (edit),
and both ✏️ and ❌ require a **reply to the brief message from an approver**
before anything happens. ✏️ replaces the caption with the reply text
verbatim, records an unhashed `edit` provenance object, re-stamps against
the edited content and merges. ❌ removes the file (or closes the PR, on the
header) with the founder's reason carried into the `reject:` comment. A
reaction with no reply is `pending`: nothing happens, and the poll posts one
nudge per target per 24 hours, finding its own prior nudges in the channel
rather than keeping a state file. **A bare ❌ never closes a PR again.**
Every resolved verdict — including plain ✅ — is appended to
`social/feedback/<ISO-week>.jsonl` on the **`social-ledger` branch** (`main` is
branch-protected and nothing can push to it; `social-ledger` is the pattern
issue #2040 already established for the posted/failed ledger, and readers
overlay it exactly as `social-poster.yml` does). The reaction→action table is
generalised so the third field of the `ref:` line is a scope token, letting
Reddit items (S6) and Monday brief proposals (T4) reuse the same mechanism.
Spec: `docs/specs/tree-overhaul/s3-reason-protocol.md`.

**Also decided, and required by ✏️:** a Discord brief whose `ref:` head SHA
is stale is still authoritative for a queue file that already carries a
valid `approval` naming that exact message. Freshness is required to
*create* an approval, never to keep honouring one. This closes #4127's
second finding, which ✏️ turns from a race into a certainty — the bot's own
edit commit always moves the head SHA. It does not widen what an automation
can approve: the honoured path can only merge a file that already carries a
valid signature over its own content, never mint one, so the fact that
`approval.message` is outside `approvalSigPayload` grants nothing. The
signature payload is therefore left untouched (changing it would invalidate
every prior stamp).

**Why:** The recheck found the feedback loop wired but fed nothing. A ❌
with no reason teaches nothing and, worse, silently destroyed the PR that
was the only record of what was rejected. Logging ✅ rows too is what makes
the edit-rate trend and T7's eligibility computable at all — a ledger of
failures alone has no denominator.

**Also decided:** the ✏️ edit path runs `checkDraft` on the founder's
caption *before* stamping. Without it an over-length or duplicate caption
commits, CI goes red, and the draft strands forever with nothing said in the
channel. On a failing check the poll writes nothing and says why in the
channel. Related: ✏️ on the PR-wide header is unsupported — one reply cannot
be the new caption for an X item and its Instagram sibling at once.

**Alternatives considered:** a slash command or modal for the reason
(rejected — it is more ceremony than the tap it replaces, and the bot is
read-only by design with no write scope at all); keeping the ledger on the
PR branch (rejected — a rejected PR's branch is deleted, destroying the
record of the very thing it documents); acting on a bare ❌ and asking for
the reason afterwards (rejected for drafts — nothing is public yet, so
waiting costs nothing; **note the deliberate opposite call in T7**, where
the post is already live and stopping the next one outranks collecting the
reason first).

**Amended 2026-09-11 (Wave 1 review):** the reaction table gains ⏭️ for
Reddit items (skip — no reason asked, never a rejection, never a lesson),
and the `reddit` scope is `reddit:<postId>` with `pr: null`, because
Reddit prompts have no PR, no per-item file and — today — no `ref:` line;
S6 adds a second ref-line form (`ref: reddit · <postId>`) with its own
regex rather than stretching the PR form. Latest reply wins for a reason as
well as for an edit (the spec's open-questions bullet had said otherwise).

**Approved by:** the owner, on the Wave 1 spec PR. Epic #4117.

---

## 2026-09-11 — Approval is the founder's Discord ✅, signed (B1); supersedes A2's merge-keyed stamp

**Decision:** Social-post approval is no longer "a founder merged the
draft PR" — it is the owner's own ✅ reaction, on Discord, on the exact
brief message that names the PR/head-SHA/file, verified by a read-only bot
token and minted into an HMAC-signed v2 stamp (`scripts/social/lib/
queue.mjs`'s `signApproval`/`verifyApprovalSig`, keyed by
`SOCIAL_APPROVAL_KEY`, an environment secret restricted to `main`).

**Why:** GitHub has exactly one identity for the owner (`sffan15-sys`) —
the same login every agent session's `gh`, every content routine's PAT, and
the auto-merge actor also run as. `scripts/automerge-branch-author-gate.
mjs`'s `KNOWN_CONTENT_AUTHORS` already listed `sffan15-sys` as a content
author; A2's `SOCIAL_APPROVERS = ['sffan15-sys']` sat inside that same set.
No GitHub-recorded event — `merged_by`, a review, an environment approval —
can ever distinguish the owner's own tap from an agent's `gh pr merge`
running under his login. Discord is the only channel in this system where
the owner holds an identity no agent or routine holds: agents have the
write-only webhook URL, not his user account.

**Alternatives considered:** a second GitHub account (rejected — puts the
burden on the owner to be logged into the right account on whatever client
opens the link, and fails silently-ish on the wrong one); an
email-approval link (rejected — this harness's Gmail MCP tools make a
mailed link clickable by an agent too, so it carries the same hole).

**Residual, stated plainly:** an agent that rewrites a `main` workflow and
merges it can still read the environment secrets — that is the
deliberate-sabotage threat, outside this decision's model (agents doing
their instructed jobs), and the A6 freeze check makes it a two-step,
logged act.

**Definition of done for any future identity-keyed gate:** list every
actor that can produce each input the gate trusts; if any is an automation
identity, the gate is not done. Today's five (precedent): `sffan15-sys`,
`wjduvall-cmd`, `claude[bot]`, `github-actions[bot]`, `app/claude`.

**Who approved:** the owner, via the docs/social/RULINGS-SOCIAL-2.md architect
ruling (B1/B2/B3/B5).

---

## 2026-09-11 — Approval is data (A2), superseding "merge IS the approval" — SUPERSEDED BY THE ENTRY ABOVE

**Decision:** Social-post approval is no longer "the PR was merged" — it is
a stamped, content-bound `approval` object written into the queue item
itself, ONLY by a merge-triggered workflow (`.github/workflows/social-
approval-stamp.yml`), never by a drafter, never by `post-queue.mjs`. `by`
is checked against a hardcoded `scripts/social/lib/approvers.mjs` list;
`contentHash` covers `platform`/`body`/`media`/`altText`/`scheduledAt`/
`campaign`, so editing any of those after the stamp voids it.
`post-queue.mjs` reads only this object — no GitHub API call at post time —
and refuses (loud `unapproved` outcome, red past 24h overdue, retired to
`social/failed/` at 48h) anything without a currently-valid one. A
pre-2026-09-11 draft has no `approval` key at all, so grandfathering is
impossible by construction. The dead `scripts/social/lib/
git-provenance.mjs` (queried `commits/{sha}/pulls`, which never carries
`merged_by`) is deleted along with the `approvedBy`/`approvedAt` fields it
populated with `null` on every real run.

**Why now:** the 2026-09-10 "merge IS the approval" decision (entry below)
could not actually distinguish the owner's own "Merge" tap from an agent's
`gh pr merge` — `auto-merge-content.yml` arms auto-merge with
`SOCIAL_POSTER_PAT`, the same identity every agent session's `gh` CLI also
runs as, so both a hand-merge and a bot-merge recorded the identical
`merged_by`. An agent merged a social PR on 2026-09-10 night under the old
rule. Separately, four drafts that landed on `main` BEFORE the 2026-09-10
gate existed were retroactively invisible to it (approval was "is merged,"
and they already were) — see the A1 entry and `scratchpad/RCA-social-
brief-image.md` §0 for the near-miss this produced (an unapproved pair
~25h from auto-publishing to live IG/X, held off only by an unrelated daily
cap). Both holes close under A2: approval is now data the poster itself
checks, not a predicate inferred from a different system's (GitHub's)
state.

**Fencing the shared identity (owner's kit, not a Swift2 PR):** `Projects/
.claude/hooks/guard.sh` denies `gh pr merge` on any PR that adds or modifies
`social/queue/**.json`, and denies an agent writing an `"approval"` key
anywhere. `CLAUDE.md`'s "Never babysit your own PR" section carries the same
carve-out for human sessions running through this repo. A Discord-reaction
approval mechanism (giving the owner an identity agents genuinely cannot
hold) is deferred, not rejected — build it if the guard above ever logs a
denied queue-PR merge attempt by an agent.

**Definition of done for any future gate PR:** the PR's CI output must show
`validate-queue`'s unstamped-draft warnings for whatever already sits on
`main` at merge time — the list that would have named the four pre-gate
files on #4090/#4097 before A1 deleted them.

**Requires the owner (A5, unfreeze conditions — NOT all met by this PR):**
the queue must be empty or fully stamped; PR-B1 (this PR) must be merged
green with the two named refusal tests; one real `social-approval-notify`
run must log `approval-prompt: embeds accepted: N` for a founder-visible
brief with the image; and the owner must say in chat that he saw the image
in `#longlive-tree`. `SOCIAL_FREEZE` stays `true` until all four hold —
this PR does not flip it and does not claim to.

**Approved by:** architect (Fable) ruling, `docs/social/RULINGS-SOCIAL.md`,
2026-09-11T00:10Z.

---

---

## 2026-09-10 — Marjorie explicitly excluded from social/queue merges

**Decision:** Marjorie's standing merge authority (Merge authority amendment, 2026-07-14) is explicitly carved out for `social/queue/` drafts. She must never merge a PR that adds, modifies, renames, or otherwise changes any file under `social/queue/` — those require a founder's own hand per the social-approval-gate decision (2026-09-10 entry below). The gate's guarantee is "no *automated* path arms or merges a queue draft" as a matter of routine instructions, not something enforced solely by a GitHub branch-protection ruleset. Since Marjorie holds `SOCIAL_POSTER_PAT` for other social-posting duties (posting approved content from `social/posted/`), she could technically merge a queue draft anyway, and the audit trail would show only `merged_by: <PAT-owner-login>` — indistinguishable from a real founder merge. This carve-out closes the one routine that was actually instructed in a way that could trigger it.

**Why:** The social-approval-gate relies on founder-visible, founder-executed merges to provide a clear audit trail that a human reviewed and approved each queued post before it reached the live pipeline. Allowing an automated routine to merge queue drafts via a shared PAT, even if the routine is generally trusted, silently breaks this visibility guarantee for the subset of posts that run through an unattended automation path.

**Approved by:** Fable-level review of PR #4090 (the social-approval-gate implementation); this carve-out closes finding B from that review.

---

## 2026-09-10 — Trial routine resolutions: Austin reverted, News Triage recall retired

**Austin (model trial): reverted to `claude-fable-5`.** `routine-austin-build.yml`'s Actions run history showed 3 of 4 runs failing (75% failure rate, over the decision rule's 25% cap), root-caused to a missing `CLAUDE_CODE_OAUTH_TOKEN`/OIDC token fetch failure (`HUMAN-ACTIONS.md` item #49, BLOCKING) — an infra plumbing bug, not a quality problem with `claude-opus-4-8` itself. The decision rule's failure-rate condition is dispositive regardless of the merge-rate ambiguity, so the workflow's `model` input reverts to `claude-fable-5`. Austin is a re-trial candidate on `claude-opus-4-8` once HUMAN-ACTIONS #49 is fixed — this is not a permanent verdict on the model.

**News Triage recall check: retired.** 3 recall-check issues exist on record (#3628, #3661, #4027), with zero verified false negatives attributable to News Triage's own judgment — the one gap on record (#4027) was caused by the same infra outage that hit Austin, not a real miss. Per the decision rule's bias-to-retire on ambiguous/null evidence, and per the routine's own header instruction to disable or delete it once the trial resolves, `routine-news-triage-recall.yml` and `docs/agents/runner-prompts/news-triage-recall-check.md` are deleted; references in `docs/agents/runners.md` and `docs/TIER2-OPTIMIZATION.md` updated to point here instead of the deleted files.

**Approved by:** research pass on this track (evidence-based recommendations), implemented per instruction.

---

## 2026-09-10 — Social posting requires founder approval before publish (reverses #2316)

**Decision:** `social/queue/**.json` drafts may no longer reach `main` without a founder merging their PR. `auto-merge-content.yml` will decline auto-merge for any PR that adds, modifies, or renames a queue draft. Approval prompts are delivered to the `#longlive-tree` Discord channel via the existing `DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL` secret, which already routes Reddit community prompts through the same channel (verified in `community-mailer.yml` and `scripts/community/discord-delivery.mjs`).

**Why:** Joey, in chat: "I agree we should reverse the fully automated social approval, and I want all social approval routed to the same channel where our other social questions from Reddit go, #longlive-tree. The channel is already setup with a hook."

**Explicitly supersedes:** the `## 2026-08-25` entry (issue #2316, line 1214) and the 2026-07-25 mechanics decision it rests on. That entry's "Alternatives considered (2): require human merge on social/queue/ PRs specifically while auto-merging everything else — rejected" is exactly the design now being adopted.

**What does NOT change:** `social/posted/` and `social/failed/` remain auto-merge-allowlisted (they are machine-written bookkeeping; stranding them caused the 2026-08-11/12 Instagram triple-post, issue #2031, verified in `social-poster.yml` lines 184-198). `SOCIAL_FREEZE` kill switch and the per-post founder email both stay.

**Approved by:** Joey (direct instruction, in chat, 2026-09-10).

---

## 2026-09-10 — Routine spend is plan usage, not billable dollars; budget in turns, not dollars

**Decision:** all 15 `routine-*.yml` workflows authenticate via `CLAUDE_CODE_OAUTH_TOKEN` (verified in `routine-template.yml` lines 14–19: "uses CLAUDE_CODE_OAUTH_TOKEN (Joey's Claude Pro/Max plan usage, via `claude setup-token` — see HUMAN-ACTIONS.md), NOT ANTHROPIC_API_KEY. This draws from the SAME shared plan-usage pool as Joey's own interactive Claude Code sessions, not metered per-token billing"). There is no dollar figure to cap and no invoice to read — the shared plan-usage pool is not metered per-token. A per-routine dollar hard-cap is therefore not implementable on this auth path (unlike `merch-audit-authoring.yml`'s `ANTHROPIC_API_KEY`-based $5/run cap in `scripts/merch-engine/audit-matches-authoring.mjs`, which IS real metered billing — a different system). The enforceable levers are `max_turns` and `timeout_minutes`.

**Evidence:** `routine-template.yml` header (lines 14–19) explicitly states this is shared plan-usage, not metered billing. `fleet-telemetry-snapshot.yml` (lines 10–14) documents: "It does NOT and CANNOT see Claude Code routine token spend — that has no repo-visible API. The Routine Auditor's own weekly issue comment carries the other half (enabled-trigger count + cadence sum) per docs/agents/routine-invariants.md § Auditor arithmetic."

**Approved by:** routine-spend-classification documentation (already checked in).

---

## 2026-09-10 — Playable-first widened to playable-OR-watchable: 4 of 8 hidden tour films/documentaries now show a watch-link card (#3476)

**Decision:** the 2026-08-13 "Playable-first timeline" rule ("if a video card
is visible, it plays") stays in force, but "plays" now means "a reader can
actually watch it" rather than "embeds inline on this site". `VideoNote`
gains two optional fields, `watchUrl` and `platform`, always set together: a
canonical official watch page (Netflix, Disney+, Apple Music, a retailer's
official DVD/Blu-ray page) and the label the UI renders it under.
`videosForEra()` now returns a record when it has EITHER a verified YouTube
embed OR a complete `watchUrl`+`platform` pair (`isWatchable`, widening the
narrower `isPlayable` at that one call site — see
`packages/content-enrichment/src/videos.ts`). `VideoMomentCard` renders the
existing click-to-play facade for an embed, or a "Watch on {platform}"
link-out card (external link icon, `target="_blank" rel="noopener
noreferrer"`) for a watch-link-only record. A record with neither signal
stays exactly as hidden as before this change — nothing about the underlying
invariant weakened, only what counts as satisfying it.

**Why:** issue #3476 (filed by Nils, a routine content-gap walk) found that 8
records the 08-13 decision hid — *The Eras Tour* film, *Miss Americana*,
*reputation Stadium Tour*, *City of Lover*, *Journey to Fearless*, *The 1989
World Tour Live*, *Speak Now World Tour – Live*, and *The Official Release
Party of a Showgirl* — are Taylor's most significant visual works, hidden by
a narrower-than-intended reading of "played" as "embeds on this site", not by
the rule itself. This redo (the original PR #3708 closed stale after
OS-014/OS-014b/OS-021/OS-022 restructured every file it touched) re-verified
each of the 8 against live watch destinations as of 2026-09-10 rather than
reusing the original PR's citations verbatim, and found the situation had
changed: only 4 have a currently-live official watch destination —
*Miss Americana* (Netflix), *The Eras Tour* film (Disney+), *Journey to
Fearless* (retailer Blu-ray/DVD page), and *Speak Now World Tour – Live*
(retailer DVD page). The other 4 do not: *reputation Stadium Tour* was
removed from Netflix 2023-12-30 with no replacement, *The 1989 World Tour
Live* was removed from Apple Music 2020-05-22 with no replacement, *The
Official Release Party of a Showgirl*'s one-weekend theatrical run (Oct 3–5,
2025) has no announced streaming/digital release as of this writing, and
*City of Lover* only ever streamed on Hulu/Disney+ for a limited window in
May 2020 and has no live destination today (a cross-provider review pass
caught an initial draft that cited a stale `disneyplus.com` URL still
resolving from an old crawl — JustWatch confirms the title itself, not just
that one URL, is currently unavailable to stream anywhere). Those 4 stay
hidden — the fix restores the reader's actual ability to watch for the
records that genuinely have somewhere to watch; it does not fabricate a
watch destination that doesn't exist. Each of the 4 still-hidden seed
records carries a dated comment explaining why and inviting a
`watchUrl`/`platform` pair the moment a real destination appears.

**Scope discipline:** `musicVideosForEra()` (the dated chronological-timeline
merge) stays `isPlayable`-only — that surface embeds inline via `MomentVideo`
and has no slot for a link-out. Only the Videos-rail path (`videosForEra` →
`eraVideoFeed` → `VideoMomentCard`) widened. `sync-longlive-videos.mjs`
normalizes `watchUrl`/`platform` as a matched pair — a seed record with only
one of the two degrades both to null rather than shipping a link with no
label or a label with no link. Guardrail test added
(`apps/web/lib/longlive/videos.test.ts`, "#3476 guardrail") asserting every
generated record carries an embed or a complete watch-link pair, so a future
authored-but-unlinkable film fails CI instead of silently vanishing the way
these records originally did.

**Alternatives considered:** embedding official trailers for the unembeddable
works (the shipped `folklore: the long pond studio sessions` precedent, noted
as an option in the 08-13 decision) — not done, because a trailer is not the
work, and the issue's own concrete fix shape asked for the watch-link
affordance specifically. Deleting the records — never on the table; the repo
rule is to never discard sourced work. Citing the original #3708 PR's
watch-link URLs unverified — rejected: two of them (Netflix, Apple Music) had
gone stale between the PR's authoring and this redo, which is exactly the
kind of silently-wrong data the guardrail test and re-verification step exist
to prevent.

**Who approved:** routine content-completeness fix per issue #3476 — bounded,
successor to already-closed #721 (which deliberately dropped non-YouTube
films; this closes most of the resulting gap), no founder decision required.

---

## 2026-09-10 — Mandatory X+Instagram pairing restored; the 2026-09-05 appearance-lane X-only carve-out is superseded (kanban t_bac31b1a)

**Context:** Joey, 2026-09-10 (#taylor-social), founder directive: "There's
never a time where we post to only X, or only IG. Everything should be the
same" — one idea goes out to X and Instagram (which auto-cross-posts to
Facebook), together, no exceptions. This directly targeted the 2026-09-05
entry above, whose part 2 ("Appearance-lane posts go X text-only... no
longer manufactures an Instagram sibling at all") the founder had not
approved and reopened the exact single-platform exception the 2026-08-26
"Always an IG copy. Always." rule had already closed unconditionally.

**Decision (supersedes the 2026-09-05 entry's part 2 and the `mediaKind:
"video-thumb"` value entirely; part 1's underlying finding — a rehosted
thumbnail is not a "photo" — still stands and is unaffected).**
1. `mediaKind: "video-thumb"` is REMOVED from
   `scripts/social/lib/queue-schema.mjs`'s `MEDIA_KINDS` — no longer
   schema-recognized at all. A draft declaring it hard-fails like any other
   unrecognized `mediaKind`.
2. `checkCampaignPair`'s `appearance:`-family exemption
   (`scripts/social/check-drafts.mjs`) is removed. Every `appearance:
   <videoId>` campaign is now paired exactly like every other campaign —
   no exception, of any kind, for any lane.
3. `scripts/appearance-discovery/lib/social-draft.mjs`'s
   `buildSocialDraftPair` now sources a real credited photo from
   `social/photo-library.json` (the same rotation/selector every other
   campaign draws from) and stages BOTH an X and an Instagram draft, sharing
   the same `campaign` and `scheduledAt`. If the photo library has no
   eligible entry, it throws rather than silently staging an X-only draft —
   the lane simply cannot file until inventory exists, same posture as any
   other paired campaign that can't source a photo.
4. New: paired siblings must schedule within 5 minutes of each other
   (`checkSimultaneousPair`, `scripts/social/check-drafts.mjs`) — "all at
   once" is now a real scheduling constraint, not just a same-day one.
   `scripts/social/post-queue.mjs` treats a due campaign pair as ONE posting
   unit (exempt from the per-run item cap and the same-run media-reuse
   guard for its second sibling) so the poster can actually publish both
   within one run, not defer one 30 minutes to the next.

**Implementation:** `scripts/social/lib/queue-schema.mjs`,
`scripts/social/lib/queue-schema.test.ts`, `scripts/social/check-drafts.mjs`,
`scripts/social/check-drafts.test.ts`, `scripts/social/post-queue.mjs`,
`scripts/appearance-discovery/lib/social-draft.mjs`,
`scripts/appearance-discovery/lib/social-draft.test.ts`,
`scripts/appearance-discovery/discover.mjs`, `social/README.md`.

**Approved by:** founder directive (Joey, 2026-09-10, #taylor-social) +
Fable arbiter ruling FR-t_bac31b1a-1 (kanban t_bac31b1a) on the residual
opener-rule collision-margin tradeoff in the Instagram caption template —
review-cycle procedural point only, does not touch this policy decision.

---

## 2026-09-06 — Structural fix for recurring stranded-PR problem: proactive branch keep-up + faster watchdog escalation (t_21a0cd6f)

**Context:** Joey, 2026-09-06, in response to t_dcb1f2c0's root-cause
writeup on 7 stranded PRs that day ("Solve it however you want. Use your
best judgment. I just don't want it to recur"). t_dcb1f2c0 found 6 of 7
failed `build` for the identical reason: opened against an older `main`
while bot content lanes merge every ~2-5 minutes, so each PR's own CI kept
checking stale assumptions. `git merge main` fixed all 6 with zero
conflicts — proof this was pure staleness, not real content collision.
`watchdog.yml`'s existing "PRs stuck" step only detects this 24h+ later and
does not repair anything.

**Fix (two parts):**
1. **New `.github/workflows/auto-merge-keepup.yml`** — runs every 15
   minutes, lists open PRs, and for every PR that (a) targets `main`, (b) is
   `BEHIND` main, (c) is not `hold`/`cie:escalate`/`founder-decision`
   labelled, and (d) passes the SAME branch/author content-lane gate
   `auto-merge-content.yml`'s `enable` job already uses
   (`scripts/automerge-branch-author-gate.mjs`, now with a CLI entry point
   reused via `scripts/automerge-keepup.mjs`) — merges `origin/main` into the
   branch and pushes, using `SOCIAL_POSTER_PAT` (not `GITHUB_TOKEN`, so the
   push actually re-triggers `build`). A real merge conflict is left
   completely untouched (dry-run merge first, abort on conflict) — this
   workflow never resolves content, only mechanically re-syncs. Bounded to 8
   PRs/run (Actions-minutes discipline, same reasoning as watchdog.yml's
   `RERUN_BUDGET`).
2. **`watchdog.yml`'s "PRs stuck on failing or missing checks" step** now
   runs on every hourly trigger (previously daily-only) and its
   `RED_AFTER_H` threshold dropped 24h → 6h: with the staleness class
   structurally prevented by (1), a PR still red after 6h is far more likely
   a genuine failure that deserves a founder's eyes sooner. The CI re-run
   sub-step (`gh run rerun`, `RERUN_BUDGET`) stays gated to the daily cron
   only, so the more frequent alert pass does not multiply re-run spend.

**Why this is safe to run unattended:** the keep-up job reuses the exact
same eligibility gate auto-merge already trusts to land a PR unattended once
green — it does not expand who/what may merge, only keeps already-eligible
branches from drifting stale before auto-merge gets the chance. It never
opens a PR, never resolves a conflict, never touches content.

**Alternatives considered:** widen `RED_AFTER_H` re-run frequency instead of
adding a keep-up job (rejected — a CI re-run against the same stale base
proves nothing; the actual defect is the stale base itself, not a flaky
check); have each content-lane agent self-rebase before re-running
(rejected — agents no longer babysit their own PRs by design, 2026-07-25
decision, and re-arming that would reintroduce the ~69%-of-token-spend
self-check-in problem that decision eliminated); lower `RED_AFTER_H` without
adding keep-up (rejected — would alert MORE on the exact staleness noise this
fix is meant to eliminate).

**Approved by:** Joey ("solve it however you want", 2026-09-06, kanban
t_21a0cd6f).

---

## 2026-09-06 — Future-dated Showgirl moment pulled; blocking future-date gate added (t_187359e9)

**Context:** Joey, 2026-09-06: "our engine for producing content is still
posting stuff without images. Last two posts, one of which is dated IN THE
FUTURE (9/12/26 = wtf?) dont have pictures." Verified against the live site
and a local CIE run (`node scripts/content-engine/run.mjs all --no-images`):
the two newest `the-life-of-a-showgirl` moments were, in order —
1. `florida-orchestra-taylor-swift-symphony-era-mahaffey`, dated 2026-09-12
   (six days after the 2026-09-06 authoring run that added it, PR #3910/#3906)
   and with `thumbnailUrl: null` — the future date AND the missing photo.
2. `i-knew-it-i-knew-you-country-radio-double-meanings`, dated 2026-09-05,
   also `thumbnailUrl: null` — the second no-photo item Joey saw.

**Fix:**
- Pulled the Florida Orchestra moment entirely rather than back-dating it —
  there is no true date to move it to since the concert has not happened
  yet. Left a dated comment in the seed file for whoever re-authors it after
  2026-09-12.
- Marked the radio-interview moment `photosReviewed` (no reusable,
  allowlisted subject photo exists for this specific interview; the era
  already carries verified photos for the same song elsewhere) so
  `content.top-of-feed-photo` stops re-flagging a reviewed decision as a gap.
- Added a blocking check to `scripts/validate-content.mjs` (CI's
  `check:validate-content` step, part of the required `build` check): any
  seed moment dated after the CI run date is now a hard `ERROR`, not just a
  nightly-scan finding someone has to notice. The existing deterministic CIE
  checker (`fact.claim-risk`) already caught this pattern but only surfaces
  in a scheduled report; this closes the gap between "detected" and
  "blocks the merge."

**Why not also fix `amc-leawood-films-eras-tour-inspiration` (the 10th-newest
no-photo item) here:** it is not one of the two items Joey reported (it's
already several positions back in the feed) and is already inside the
existing photo-backlog lane (open PR #3902 and its siblings are actively
working the `content.top-of-feed-photo` ticket queue). Fixing it here would
duplicate that in-flight work.

**Alternatives considered:** leave the future-dated item and just add a
photo (rejected — the event genuinely has not happened yet, so no real photo
can exist and shipping any image would misrepresent an unconfirmed future
event); rely on the nightly CIE scan catching future dates going forward
(rejected — that is the exact detection-without-enforcement gap that let
this one reach the live site, per RC-3 in
`docs/audits/2026-09-05-newest-posts-no-images-root-cause.md`).

**Approved by:** Joey (direct escalation in chat, 2026-09-06, routed via
kanban t_187359e9).

---

## 2026-09-06 — Fable triage of the Founders' Brief: 7 of 13 "waiting on you" items were never founder items

**Context:** Joey, 2026-09-06: "Dispatch one card to assess which of the
issues can be solved without a founder. Be aggressive, make decisions."
Brief #3893 listed 13 open founder asks. Kanban t_a0ad2392 (Fable 5.1)
ruled each one against the reversibility test (2026-07-11 operating
model) and the human-only list (credentials, real spend, irreversible
external actions, legal exposure). Rulings are binding on agents; a
founder may overrule after the fact by commenting the ruling id.

| Ruling | Item | Verdict | Why |
|---|---|---|---|
| FR-t_a0ad2392-1 | HA#41 / #3616 Karen trigger rename | **Done by agent** | The live runner is now `.github/workflows/routine-karen-nightly.yml` (routines migration, HA#47); renamed there + `runner-cadence.json`. The claude.ai trigger is on #47's *disable* list — you never rename something you are retiring. |
| FR-t_a0ad2392-2 | HA#42 / #3631 Kevin comment-edit tool | **Done by agent** | Kevin's desk now runs as a GitHub Action with `Bash` + `GH_TOKEN`; `gh api -X PATCH …/issues/comments/{id}` is edit-in-place with no connector change. Revert to edit-in-place is a child card. |
| FR-t_a0ad2392-3 | HA#9 keep PRs required on `main` | **SKIP — precedent** | `CLAUDE.md` ("`build` gates every merge") and the 2026-08-22 merge-authority entry already assume PR-only landing. Reversible via the ruleset UI any time; verified `protect-swift2-main` (id 21672404) active. |
| FR-t_a0ad2392-4 | HA#23 / #680 BACKUPS gate | **Founder half done; engineering half found broken** | Step 1 was Joey's 2026-08-30 report. Step 3 (`workflow_dispatch`) needs no founder — ran it: backup of production bytes PASSED (35 tables / 8298 rows / 11.27 MB), restore FAILED on `auth.users` (Supabase-only schema), and the workflow **masked the failure** (`\| tee` without `pipefail`). Two child cards. "Accept the risk" is not a founder decision either: a scheduled Layer-B backup artifact at zero spend mitigates it — child card. |
| FR-t_a0ad2392-5 | HA#16 Facebook groups checklist | **Converted** | Seed from `sources.md`'s researched groups (child card); the real export needs Joey's login and belongs on the Sunday `fb-export-reminder.yml` issue, not the daily brief. |
| FR-t_a0ad2392-6 | HA#4 Reddit API account | **Dependency removed** | Reddit is already read without a key (`reddit-rss.ts`, `fanmade-discovery.mjs`); Etsy + Awin keys exist. E5 marketplace research unparked — child card. |
| FR-t_a0ad2392-7 | #1955 Midnights + TTPD depth spot-check | **Agent QA, not founder taste** | The J3.5 bar is the rubric's "Active" tier (2–4 sourceable items/month). That is measurable: a depth audit script + report (child card). The merge sequence that blocked it landed 2026-08-12; the ticket was stale. `founder-task` label removed; re-add only if the audit finds a gap that needs editorial judgment. |
| FR-t_a0ad2392-8 | #138 CSAM enrollment (PhotoDNA + NCMEC) | **Deferred with trigger** | The on-file recommendation is "defer until the site accepts user photo uploads" and it does not. 58 days unanswered *is* deferral; deferral is reversible. `founder-decision` label removed so it leaves the daily brief; `cie:safety` stays. Hard trigger: any card/PR that adds user image upload must reopen the ask first (noted on the issue + `docs/definition-of-done.md`). Enrollment itself remains human-only when that day comes. |
| — | HA#43–46 mobile release train (EXPO_TOKEN, iOS signing, Play key, push creds) | **Human-only — consolidated** | Credentials on Expo/Apple/Google accounts. Reduced to one decision card instead of four line items; `PLAY_SERVICE_ACCOUNT_JSON` already exists as a repo secret (2026-09-06), so the Android submit can be wired from Actions once `EXPO_TOKEN` exists (child card). |
| — | #3891 SOCIAL_FREEZE | **Already cleared** | Joey flipped it 2026-09-06 19:01; verified posting resumed. |

**Net:** 13 → 4 founder items (#47's 15 routine disables, `EXPO_TOKEN`,
Wyatt's iOS credential upload, push credentials). Everything else is
either done or on the swift2 kanban as children of t_a0ad2392.

**Alternatives considered:** leave items as founder asks until answered
(rejected — 5 of them had aged 13–58 days with no decision content); ask
Joey to confirm each ruling before acting (rejected — every ruling is
reversible and the directive was "make decisions").

**Approved by:** Fable arbiter (claude-fable-5-1), per
`policy/escalation-matrix.yaml`; founder overrule by comment.

---

## 2026-09-05 — #3584 checker hole closed: rehosted video thumbnails can't be `mediaKind: "photo"`; appearance lane is X-only

**Decision (Fable 5.1 ruling, kanban t_36d74b87 → t_503ff677, binding, reversible design/policy call — no founder reply needed).**
1. A rehosted YouTube/broadcaster thumbnail is NOT a `photo`. This entry's
   2026-08-15 definition of "photo" (a license-cleared local file) and
   `docs/marketing/social-strategy.md` §2 (no typography/designed cards
   standing in for real media) already said so — #3584 is a checker hole,
   not a new policy. `scripts/social/check-drafts.mjs`'s `checkMedia` now
   hard-fails a `mediaKind: "photo"` tile whose `mediaCredit`/`mediaSource`
   reads like a rehosted video thumbnail, or that isn't in an explicit
   allowlist of the genuinely cleared corpus files under
   `/social/library/photos/` (`CLEARED_PHOTO_ALLOWLIST`) — either signal
   alone fails. `scripts/social/lib/queue-schema.mjs` carries a matching
   `mediaKind: "video-thumb"` value (the new declared kind for this shape):
   Instagram drafts reject it outright; X drafts may only carry it with no
   attached image (a bare link preview).
2. Appearance-lane posts go X text-only. Instagram is skipped unless a
   cleared photo exists (the calendar's "empty IG slot beats a failed one"
   rule) — this lane has none to offer, so it no longer manufactures an
   Instagram sibling at all. `checkCampaignPair`'s otherwise-unconditional
   cross-platform pairing rule (Joey, 2026-08-25/26, "always an IG copy,
   always") now exempts `appearance:`-family campaigns by name, since this
   is the one lane the ruling deliberately carves an X-only shape out for.
3. The lane may keep running unattended (2026-08-25 decision stands)
   PROVIDED the checker enforces 1 and 2 mechanically (now true — see
   above). Caption copy must not claim engagement with unwatched media
   ("come watch with me", "my whole day is now about") — that template was
   already dropped from `scripts/appearance-discovery/lib/social-draft.mjs`
   in the 2026-08-31 entry below; this entry only removes the leftover
   Instagram/thumbnail machinery around it (the thumbnail fetch, the vision
   "Taylor is really in the frame" verification call, and the
   `mediaKind: "photo"` declaration it fed).

**Implementation:** `scripts/social/check-drafts.mjs`,
`scripts/social/check-drafts.test.ts`, `scripts/social/lib/queue-schema.mjs`,
`scripts/appearance-discovery/lib/social-draft.mjs` (rewritten X-only, pure,
no network/vision dependency), `scripts/appearance-discovery/lib/social-draft.test.ts`,
`scripts/appearance-discovery/discover.mjs` (drops the thumbnail fetch/write
step for this lane). Deleted 4 stale queue files past the 48h stale window
that would never post: `2026-08-31-appearance-ldBrFonU8NA-{x,ig}.json`,
`2026-09-01-appearance-T6iTnTV-Rgw-{x,ig}.json` (the GMA Dolly-memorial card
never shipped).

**Approved by:** Fable 5.1 arbiter ruling on kanban t_36d74b87, implemented
on t_503ff677 — reversible checker/policy-enforcement fix under standing
agent authority (`merge_authority: agent`). Issue #3584 commented with this
ruling and closed.

## 2026-09-05 — ADR: the content bundle is a versioned artifact, not a database (OS-010)

**Context:** D1 (ratified 2026-09-05, `docs/specs/2026-09-05-one-source-
three-surfaces.md` §4) already decided content's source of truth is git
seeds → published bundle, not Supabase at runtime. OS-010 is the first
implementation card under D1: define the typed contract (`packages/content`)
every surface (web, iOS, Android) validates the bundle against.

**Decision.** `packages/content/src/schema.ts` defines zod schemas mirroring
the hand-authored types already shipping in `apps/web/lib/longlive/
{types,content,tracks,theories,videos,era-secrets,merch,song-moods,
clownbot-lore}.ts`. A bundle is a `manifest.json` (`{ schemaVersion,
bundleVersion, generatedAt, files: { name -> { path, sha256, bytes } } }`)
plus one JSON file per domain (content is split per era; tracks/theories/
videos/era-secrets are also per-era; merch/song-moods/clownbot-lore are
whole-catalogue). `bundleVersion` is a content hash (sha256 of the sorted
per-file hashes), not a timestamp or counter, so two builds from
byte-identical seed content are byte-identical bundles — this is what lets
OS-011's "run it twice, get identical hashes" done-when be literally true,
and it is what makes `current.json` (OS-012) a safe, cacheable pointer: a
client can compare `bundleVersion` strings to know whether it already has
the content, with no clock or counter to get out of sync across three build
pipelines (Vercel, EAS, CI).

**Why an artifact, not a DB.** Three independent reasons, each sufficient on
its own:
1. **Determinism across three runtimes.** Web (Next.js/Vercel), iOS, and
   Android must render byte-identical content from the same input. A shared
   read-only JSON artifact, versioned and hashed, guarantees that trivially;
   a live DB query does not — different query timing, different replica
   lag, or a mid-release write could serve three surfaces three different
   answers to "what does the app look like right now."
2. **The stale-production failure this avoids is not hypothetical.** D1's
   own rejected-alternative note (`docs/specs/2026-09-05-one-source-three-
   surfaces.md` §4) cites issues #723/#725 — Supabase-as-runtime-content
   already produced a stale-production incident once on this project. An
   artifact with an explicit, hashed version number cannot silently drift:
   a client either has bundle X or it doesn't, and re-fetching `current.json`
   is the entire cache-invalidation story.
3. **Offline-first mobile.** `packages/content`'s loader (OS-013) caches the
   last-good bundle on-device (`expo-file-system`); a native screen renders
   from that cache with the network off. A live DB call has no equivalent
   fallback without re-implementing an offline cache ON TOP of Supabase,
   which is strictly more moving parts for the same result an artifact gives
   for free.

**N-1 schema support.** `schemaVersion` is a small positive integer, bumped
ONLY on a breaking change to the shapes in `schema.ts` (a field changing
type or a previously-optional field becoming required — additive optional
fields do NOT bump it). A loader built against schemaVersion N must still be
able to read a bundle published at schemaVersion N-1: this is what lets a
mobile client running an older EAS Update (D4) continue rendering correctly
against a newer web-published bundle for the one release cycle before it
catches up, instead of hard-failing on every schema bump. OS-041 owns the
CI check that enforces this ("a schema change ships with a loader that
still reads the previous version"); this ADR fixes the mechanism
(`schemaVersion` field + N-1 contract) that check enforces.

**Alternatives considered:**
- *Supabase as the runtime content source* — rejected by D1 itself (re-
  creates #723/#725's stale-production failure; a DB round-trip on every
  page load).
- *A single monolithic JSON file instead of per-domain files* — rejected:
  every surface would download the whole catalogue (all eras, all tracks,
  all lore) to render one era, defeating OS-011's per-era split and
  inflating the mobile bundle-size risk called out in spec §8.
- *`bundleVersion` as a build timestamp or monotonic counter* — rejected:
  neither is reproducible from the same input (a rebuild with no content
  change would still bump the version, breaking client-side cache reuse
  and OS-011's determinism done-when).

**Consequences:** `scripts/build-content-bundle.mjs` (OS-011) must produce
output that validates against every schema in this file byte-for-byte
identically across runs. `packages/content`'s loader (OS-013) is the only
place that touches `zod` at runtime on the client; UI code continues to
consume the same TypeScript shapes it already does today (the schemas here
are structurally compatible with `apps/web/lib/longlive/types.ts`, not a
new/competing type system) until OS-014/OS-015 switch the read path.

**Approved by:** no separate founder approval required — this is scoped,
reversible implementation work under D1's already-ratified decision, per
`CLAUDE.md` decision authority; OS-010 land-your-own-green-PR authority
covers it (`docs/specs/2026-09-05-one-source-three-surfaces.md` registry
constraints).

---

## 2026-09-02 — Nonce-based CSP removes inline-script exception

**Decision.** `apps/web/proxy.ts` generates a fresh nonce for each rendered
request and sends it in the enforcing CSP. The App Router receives the same
nonce in its request headers, automatically applies it to framework-generated
scripts/styles, and `app/layout.tsx` applies it to the static JSON-LD script.
`script-src` no longer permits `'unsafe-inline'`; it uses the request nonce and
`'strict-dynamic'` instead.

**Why.** The security-hardening task explicitly required removing the inline
script exception. Next.js documents nonce support as the supported App Router
path, even though it changes static rendering to per-request rendering. This
is a reversible implementation choice within the approved security task.

**Bounded exception.** `style-src-attr 'unsafe-inline'` remains: the shipped UI
uses numerous dynamic React style attributes for coordinates, colors and layout,
which CSP nonces cannot authorize. `style-src` itself is nonce-based. Removing
the attribute exception requires a separate visual refactor and is not claimed
by this hardening change.

**Alternatives considered:** retaining script `'unsafe-inline'` (rejected — it
does not meet the audit remediation); converting every dynamic style attribute
in this card (rejected — broad UI refactor outside the bounded security change).

**Approved by:** no founder approval required — reversible technical hardening
within Kanban task `t_07025f1e` under `CLAUDE.md` decision authority.

---

## 2026-09-01 — Merch Autonomy provenance-snapshot reconciliation (#3460, Fable-ruled): all 4 conflicts were stale attachment drift, not new decisions

**Context:** GitHub issue #3460, per binding Fable ruling
`ARB-t_b2461a5a-01` ("merge PR #3459 verbatim; reconciliation is a
follow-up, not a precondition"). PR #3459 adopted the 2026-08-29 PLAN/SPEC
Discord attachments byte-for-byte as a provenance snapshot; this reconciles
that snapshot's language against this operative decision record. All four
listed conflicts turned out to be stale attachment-doc prose that the
codebase and earlier decisions had already superseded — no product-direction
change was needed for any of them, so no founder call was required (per the
ruling's own test: "a Joey decision is needed only if resolving this would
amend or reverse docs/decisions.md or change product direction").

1. **Alternate-listing affiliate routing.** The attachment's `networkFor()`
   doc comment described resolution as if it were purely per-retailer.
   `apps/web/lib/longlive/shop.ts` (merged in #3474, "wire affiliate render
   context") already implements listing-scoped routing: every wrap call
   carries an explicit `ShopLinkContext` and a D1-a `altListing` is wrapped
   independently of its primary listing, using its own retailer plus the
   same `{ bucket: 'official' }` context — see `shop.test.ts`'s
   `describe('listing-scoped affiliate wrapping', ...)`. Fixed:
   `docs/SPEC.merch-autonomy.md` §2 now documents this explicitly.
2. **E3 lane split.** The attachment's workflow table and prose described
   `merch-audit.yml` as one scheduled vision workflow. The 2026-08-30
   FR-MERCH-5 ruling (recorded below, "SPEC's workflow table put vision
   scoring + PR output inside scheduled `merch-audit.yml`... Disposition: E3
   splits into `merch-audit-detect.yml` (scheduled, zero-LLM)... and a
   separate authoring lane") already settled this, and the repo already
   ships `merch-audit-detect.yml` + `merch-audit-authoring.yml` as separate
   workflows (`.github/workflows/`, `scripts/merch-engine/audit-matches.mjs`
   + `audit-matches-authoring.mjs`). Fixed: `docs/SPEC.merch-autonomy.md` §5
   and the workflow table (§10) now describe the two-lane split instead of
   the superseded single workflow.
3. **Unscored representation.** The attachment described a mismatch-scored
   product as `tier: null`. The shipped implementation instead uses
   `matchTier: 'unscored'`, an explicit member of the `matchTier` union
   (`apps/web/lib/longlive/types.ts`), which is what actually distinguishes
   "nothing comparable to score" from "not yet audited" — see the generated
   vault's real `matchTier: "unscored"` rows and `MerchCard.tsx`'s
   `item.matchTier !== 'unscored'` badge-suppression check. Fixed:
   `docs/SPEC.merch-autonomy.md` §5 point 4 now documents the real
   `'unscored'` state instead of the never-implemented `tier: null`.
4. **D1/D3 status.** The attachment's PLAN still framed D1 and D3 as open
   options for Joey to pick. Both were already decided in the 2026-08-30
   entry below ("Merch autonomy: full official catalog with verified Amazon
   alternatives; fan-made line is inspired-by, never bootleg" — "D1 is
   **D1-a**... D3 is approved as the hard fan-made curation rule"). Fixed:
   `docs/PLAN.merch-autonomy.md` now states both as settled, citing this
   entry, instead of presenting them as pending choices.

**Why no founder call:** every fix above brings a stale provenance-snapshot
description into line with a decision or implementation this log already
recorded before the snapshot was adopted verbatim in #3459 — none of them
reverses or amends an existing entry, and none changes what ships.

**Approved by:** Fable ruling `ARB-t_b2461a5a-01` authorized proceeding
without a precondition founder review; this entry documents that no founder
decision was triggered by the reconciliation itself, consistent with the
ruling's own test.

**Implementation:** `docs/SPEC.merch-autonomy.md`, `docs/PLAN.merch-autonomy.md`.

---



**Founder decision (t_19f99249):** Joey ruled build REAL photo content
verification — not just filename/credit-string checks — for the
`appearance-discovery` fast lane, and explicitly ruled the lane **stays
auto-posting** (no downgrade to review-first/draft-only). Trigger finding:
`appearance-XwCWKSO0F8s`'s thumbnail was a Pixar-style animated tree/tire-
swing illustration with zero Taylor in it, declared `mediaKind: "photo"`,
and passed every existing gate (path prefix, credit string, aspect ratio) —
none of which is a content check — see the 2026-08-31 SOCIAL_FREEZE entry
above.

**Design chosen (of the two options weighed):** a vision-model verification
step inside `scripts/appearance-discovery/lib/social-draft.mjs`, not a
human-confirm step. A human-confirm step would have amounted to converting
the fast lane to review-first, which Joey explicitly ruled out; a vision
check fits inside the existing zero-approval auto-posting flow.

**Implementation:**
1. `scripts/appearance-discovery/lib/social-draft.mjs` — new
   `verifyTaylorPresence(bytes, mediaType, { apiKey, fetchImpl })`: one
   `claude-sonnet-5` tool-call vision request (`thinking: disabled`,
   `max_tokens: 128`) asking whether Taylor Swift is visibly, photographically
   present (explicitly false for animation/illustration/a different
   person/text-graphics). Fails CLOSED — throws if `ANTHROPIC_API_KEY` is
   unset or the response is malformed, never silently treats "unknown" as
   "yes."
2. `fetchAppearanceThumbnail` now calls `verifyTaylorPresence` on every
   shape-valid candidate thumbnail (after the existing size/aspect-ratio
   check, so a junk-shaped image never reaches the paid vision call) and
   only returns a thumbnail when `taylor_present === true` at confidence
   ≥ 0.6. A thumbnail that fails verification is never written to
   `social/queue/`; `discover.mjs`'s existing `draftFailures` path (loud,
   non-fatal — logged and counted, does not stop the run or the intake
   issue) reports it, unchanged code path, no new failure mode class.
3. `.github/workflows/appearance-discovery.yml` — passes
   `ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}` to the "Discover new
   appearances" step (the only step that calls `fetchAppearanceThumbnail`,
   FILE mode only — a dry run never reaches the network call, so the key is
   inert on manual dry-run dispatches). No new secret: this is the same
   Anthropic credential/account already standing-authorized for E3 match
   auditing (`docs/decisions.md` 2026-08-30 "E3 vision judgment uses Claude
   Sonnet 5…") — a second authorized use of an existing one, not a new spend
   channel.
4. `docs/marketing/social-strategy.md` §2 — documents the gate under "the
   source ladder" as a subsection of the existing `mediaKind: "photo"` rung.
5. `social/queue/2026-09-01-appearance-XwCWKSO0F8s-{x,ig}.json` and
   `apps/web/public/social/library/photos/appearance-XwCWKSO0F8s.jpg` —
   removed. The now-known-bad instance cannot be re-verified after the fact
   (the fast lane's job is a fresh detection, and this video's own queue
   slot has already slipped its 72h `SCHEDULE_DELAY_MS` window once); simplest
   correct fix is deleting it rather than inventing a replacement photo by
   hand. If the video still merits a post, the slower Content Shift intake
   lane already has its own issue for the same video (unaffected by this
   change) and can author one with a human-sourced photo.
6. Test coverage: `scripts/appearance-discovery/lib/social-draft.test.ts`
   gained `verifyTaylorPresence` (fails closed without a key, throws on a
   non-ok/malformed response, returns a well-formed judgment) and
   `fetchAppearanceThumbnail` cases covering the XwCWKSO0F8s scenario
   directly (a shape-valid thumbnail rejected by content verification),
   low-confidence "yes," and confirming verification is never called for a
   shape-invalid candidate (no wasted spend).

**Why the confidence floor (0.6) and not a bare boolean:** the tool schema
already lets the model express uncertainty; treating a low-confidence "yes"
as a pass would reintroduce exactly the "looks plausible, wasn't checked"
failure mode this fix exists to close.

**Approved by:** Joey, 2026-08-31 (kanban t_19f99249 → t_ac1281ef). Registry:
`merch_authority: agent`, self-merge once CI green; human_gates already
satisfied for this scope.

**Follow-up (2026-08-31, same task, review round 2):** codex review flagged
that the vision spend had no ceiling independent of `discover.mjs`'s
operator-settable `--max` dispatch input, contrary to CLAUDE.md's "Cost
discipline" rule that any product LLM call be worker-side and hard-capped.
Fixed with two independent caps: `discover.mjs` now clamps `--max` to a
`HARD_MAX_PER_RUN` of 25 regardless of the dispatch input, and
`verifyTaylorPresence` itself enforces a process-local
`MAX_VERIFY_CALLS_PER_PROCESS` of 60 (fails closed, same posture as a
missing API key) as a safety net at the actual spend site.

---



**Founder complaint (verbatim):** "Please stop this social media post from
going out. Also please figure out why our social media is so bad that it
would write this crap. Must be better!! Our whole social kinda sucks atm. I
want just pictures of Taylor and Taylor related stuff, no more pictures of
our website." `SOCIAL_FREEZE` was set live by the operator before this
investigation began and is **not** touched by this entry — lifting it stays
a founder call.

**Root cause #1 — the bad caption.** The post that triggered the complaint
(`social/queue/2026-08-31-appearance-ldBrFonU8NA-ig.json`, caption "my whole
day is now about Taylor Swift, beyonce and more pay tribute to dolly
parton!!") is **template-generated, not desk-authored.** It came from the
`appearance-discovery` fast lane (`scripts/appearance-discovery/discover.mjs`
→ `scripts/appearance-discovery/lib/social-draft.mjs`), added 2026-08-25 —
a fixed-string template that fires on every new official Taylor YouTube
upload with **zero LLM judgment and zero planning-layer review** (it bypasses
Tree's calendar entirely — see the open incident Tree itself flagged in
`social/calendar.md` this same week, issue #3584). The template's fixed
hook lines ("i hit play SO fast", "drop everything because…") plus its fixed
closer ("i haven't watched yet — come watch with me!!") are exactly the
"generic breathless fan-account voice" failure the 2026-08-11 Growth/Tree
split was built to prevent — except this lane sits outside that system,
so none of the quality machinery (Tree's calendar, the desk's own judgment)
ever touched it. It also literally disclosed in the caption that nobody had
watched the video, which reads as glib over a Dolly Parton tribute video.
This is **not** the Growth desk's judgment failing — Growth-authored posts
(`social/posted/*.json`, the heartbeat/thread/mood/launch lanes) do not
carry this voice; every "did you know"-class regression on that side was
already caught and fixed in the 2026-08-11 Tree rebuild.

**Root cause #2 — website screenshots as post media.** `docs/marketing/
social-strategy.md` §2 already said a `site-screen` (a screenshot of
longlivets.com) is only legitimate "for posts whose subject IS a product
surface (a launch, a how-to)" — but nothing on the merge path enforced that
scope. `scripts/social/check-drafts.mjs` only checked that a `site-screen`
tile lived under `/social/library/` and NOT under the credited-photo prefix;
it never checked which campaign was using it. Result, audited this run
against `social/posted/*-ig.json`: **7 of the last 10 posted Instagram
items used a website screenshot, 3 used a real Taylor photo** (target is
≥70% real photo) — heartbeat and era-deep-cut posts, which strategy §2 never
authorized for `site-screen`, were shipping site screenshots anyway because
the gate didn't know the difference. Separately, and worse: the
`appearance-discovery` fast lane declares its rehosted YouTube thumbnails
`mediaKind: "photo"` (not `site-screen`) — `check-drafts.mjs`'s photo check
only verifies the file lives under `/social/library/photos/` plus a credit
string, it never verifies Taylor is actually IN the image. One of the three
queued items (`appearance-XwCWKSO0F8s`) is a Pixar-style animated tree/tire
swing thumbnail with no Taylor in the frame at all, declared "photo" and
would have shipped as one — verified visually this run.

**Fixes shipped in this PR (small, mechanical, reversible — under standing
agent authority per project registry `merge_authority: agent`):**
1. `scripts/appearance-discovery/lib/social-draft.mjs` — rewrote both the X
   and Instagram caption templates. Calm and factual, still title/channel/
   URL-only (this lane must never claim anything about a video's content —
   nobody has watched it), no forced enthusiasm, no longer disclosing "i
   haven't watched yet" as if that's charming. Verified against
   `check-drafts.mjs`'s real gates (voice, opener-collision, cross-post
   similarity) via its own test suite plus the fixed queue items below.
2. `scripts/social/check-drafts.mjs` — new gate: an Instagram `site-screen`
   tile is only accepted when the draft's `campaign` starts with `launch:`
   (the one place strategy §2 actually authorizes it). Every other campaign
   family must use a real Taylor `photo` or go text-only on X. This is the
   enforcement strategy §2 always described but the code never had.
3. The three queue items already staged by the fast lane
   (`2026-08-31-appearance-ldBrFonU8NA-*`, `2026-09-01-appearance-
   T6iTnTV-Rgw-*`, `2026-09-01-appearance-XwCWKSO0F8s-*`) had their bodies
   regenerated with the new template so, if/when the founder lifts
   `SOCIAL_FREEZE`, they no longer carry the old voice. `SOCIAL_FREEZE`
   itself is untouched.

**Left as a founder decision (not implemented here — this is exactly the
kind of product-direction call that shouldn't be unilaterally decided):**
1. **Whether the `appearance-discovery` fast lane should keep auto-posting
   at all**, or be downgraded to intake-issue-only (the slower, human-
   reviewed Vault-authoring lane already exists per-video) until it can
   route through Tree's calendar/judgment layer like every other post. This
   PR only makes its existing captions calmer; it does not add a planning
   or verification layer to the lane itself.
2. **Whether `mediaKind: "photo"` should require a human (or a vision
   check) to confirm Taylor is actually in the frame** before a fast-lane
   thumbnail can be declared "photo" — today the check is purely
   path+credit, which is how `XwCWKSO0F8s`'s Taylor-free animated thumbnail
   almost shipped as a "photo."
3. **Growing the cleared-photo corpus** — `apps/web/public/social/library/
   photos/` has only 4 genuinely license-cleared Taylor photos (the
   `appearance-*.jpg` YouTube thumbnails are NOT part of that corpus and
   were never meant to count toward it). With ~16 Instagram slots a
   fortnight and 4 real photos, the ≥70%-real-photo target is arithmetically
   unreachable regardless of the new `launch:`-only gate above — Tree
   flagged this the same run (`social/calendar.md`). Sourcing more CC-
   licensed Taylor photos is real ongoing work, not a one-line fix.

**Approved by:** Joey's 2026-08-31 complaint is the founder direction being
implemented here ("no more pictures of our website" = settled scope, not
re-litigated). The three items above are new founder decisions this entry
raises, not yet made.

**Implementation:** `scripts/appearance-discovery/lib/social-draft.mjs`,
`scripts/social/check-drafts.mjs`, `scripts/social/check-drafts.test.ts`,
`social/queue/2026-08-31-appearance-ldBrFonU8NA-{x,ig}.json`,
`social/queue/2026-09-01-appearance-T6iTnTV-Rgw-{x,ig}.json`,
`social/queue/2026-09-01-appearance-XwCWKSO0F8s-{x,ig}.json`.

---

## 2026-08-31 — D3=A, D4=B, D5=A, D6=A: Tier-2 founder decisions from `TIER2-OPTIMIZATION.md`

Joey ruled on all four founder-gated Tier-2 recommendations from the Fable
cost/benefit analysis (`docs/TIER2-OPTIMIZATION.md`) in one pass:

**D3 = A → T-6: create "Karen Deep."** Full dial (`--factual-batches 2
--image-batches 1`), ≈$114/month on `claude-sonnet-5`, on the same
Anthropic account the fleet already runs on (Joey's, per D1=B above — not a
new vendor/service). The spec was already fully written in `runners.md` §
"Karen Deep — trigger config to create"; this decision is the founder yes
the spend gate (`AUTOMATION.md` § Adding-a-routine) required. Prompt file
(`runner-prompts/karen-deep-review.md`) already existed; the "NOT YET
CREATED" registry warnings are struck in this PR since the spec is now
approved, but the live `RemoteTrigger` still needs a session authenticated
to Joey's Claude account to actually create it (same account-access
constraint every other trigger creation in this repo has hit — see
`runners.md` § "Tree's routine does not exist yet").

**D4 = B → T-7: Nils cadence = twice weekly (Mon+Fri).** The Fable analysis
recommended twice-weekly over the weekly status quo or a daily restore;
Joey picked B (twice-weekly) — it halves the worst-case unreviewed-content
window on auto-merged content for ~1 extra Opus session/week. `nils.md`'s
charter and `runners.md`'s live-trigger table are updated to match.

**D5 = A → T-11: run the 2-week Austin Fable→Opus 4.8 trial.** `austin.md`
§ Cadence pins Austin to Fable "unless founders say otherwise" — this is
that recorded founder yes. Judge by the charter's own existing metrics
(Codex findings-per-PR, rework rate) against the Fable baseline weeks;
**any counted degradation in findings-per-PR reverts the trial** (a
one-field trigger change back to Fable). T-19's stale "×2/day `0 16, 0 21`"
entry in `runners.md`'s historical split table is fixed in the same pass
(rides along per the analysis).

**D6 = A → T-16: create the weekly notification-quality desk.** Sonnet 5,
weekly, on the standard desk pattern: reads last week's sends/open-rates via
`/api/notifications/metrics` and `deliveries`, files tickets on
over-firing or under-performing categories (≤5/run), one log issue. New
charter (`agents/notification-quality.md`), prompt file
(`runner-prompts/notification-quality-run.md`), and registry row added.
**Sequencing note:** the analysis said this should launch *after* REC-1's
notifications-dispatch watchdog heartbeat lands
(`docs/automation/review-2026-08-31.md#rec-1`) — verified in this PR that
REC-1 has **not** landed yet (no `dispatch_runs` table, no watchdog step, no
`notifications-freshness.mjs`). Per the founder instruction not to block
indefinitely on that precondition, the desk's charter/prompt/registry are
built now and its `runners.md` row is marked `⚠️ NOT YET CREATED — sequence
after REC-1 lands` rather than creating the live trigger ahead of its own
data-quality dependency.

**Why (all four):** these are the four founder-gated items the Fable
analysis could not resolve on its own — two new-spend calls (Karen Deep,
notification desk) and two charter/model-pin overrides (Nils cadence,
Austin's Fable pin) — everything else in the analysis was already inside
standing agent authority.

**Alternatives considered:** per-item alternatives are recorded in
`TIER2-OPTIMIZATION.md` §§ B6/T-6, B2/T-7, C5/T-11, T-16 (weekly vs.
twice-weekly vs. daily for Nils; full vs. half-batch dial for Karen Deep;
declining either new-spend item; skipping or further delaying the Austin
trial).

**Approved by:** Joey, 2026-08-31, D3=A/D4=B/D5=A/D6=A (recorded on Kanban
task t_e698ab19, in response to the Fable analysis referenced above).

**Implementation:** `docs/agents/runners.md`, `docs/agents/nils.md`,
`docs/agents/austin.md`, `docs/AUTOMATION.md`, new
`docs/agents/notification-quality.md`, new
`docs/agents/runner-prompts/notification-quality-run.md`.

---

## 2026-08-31 — D1=B: scheduled routine fleet correctly runs on Joey's account

**Decision:** the automated routine fleet (~24 Claude desk triggers) stays on
**Joey's** account, permanently. Do not migrate any routine to Wyatt's
account. This makes explicit, as the intended standing policy, what has been
the live reality since the fleet was consolidated onto Joey's account
~2026-08-23 (after issue #2258, the prior account's routine loss) and
verified live 2026-08-27 ("Nothing remains on the other founder's account").

**Why:** the 2026-08-31 automation audit (PR #3593, `docs/AUTOMATION.md` +
its companion `docs/automation/review-2026-08-31.md` and
`docs/automation/doc-quality-2026-08-31.md`) flagged that the written policy
in `CLAUDE.md` and `docs/agents/runners.md` still said Wyatt's account while
the live fleet had been on Joey's for weeks — an unresolved, Joey-only
recurring-spend call. Joey's ruling: the consolidation was a reasonable
outcome of the #2258 incident and should stand; migrating ~24 triggers back
to Wyatt's account (each needing a full `job_config` round-trip per the
RemoteTrigger footgun in `runners.md`) is real, error-prone work with no
offsetting benefit. Correct the docs to match reality instead.

**Alternatives considered:** (a) migrate the fleet back to Wyatt's account to
match the original 2026-07-12 policy — rejected, real work with no benefit
and the original policy's premise (freeing Joey's weekly token limit) no
longer needs a dedicated second account now that spend is Sonnet/Haiku-tiered
and metered. (b) leave the gap flagged but unresolved — rejected, it's a
standing invitation for a future agent to "fix" the fleet by migrating it
somewhere worse.

**Approved by:** Joey, 2026-08-31, D1=B.

**Implementation:** `docs/agents/runners.md`, `docs/AUTOMATION.md`,
`docs/automation/doc-quality-2026-08-31.md`, `MAP.md`, `docs/agents/tree.md`,
`docs/agents/paul-blart.md`, `docs/agents/laura.md`, and
`.github/workflows/watchdog.yml`'s alert text corrected in PR #3598.
`CLAUDE.md`'s two references (§ Operating habits, § Parallel fleets) remain
stale pending a separate protected-file write — that file's write tool
hard-blocked the edit with an unresolved approval prompt.

---

## 2026-08-30 — Standing authorization: E3 *** runs at the $5/run cap


**Decision:** `merch-audit-authoring` runs are standing-authorized by Joey at
the existing $5.00/run reservation cap, existing model (`claude-sonnet-5`)
and pre-call reservation policy. Agents dispatch runs whenever new eligible
image pairs exist (for example after product-image re-sourcing) without a
fresh founder ask. Anything beyond this lane — a higher cap, a model or
policy change, or vision spend outside E3 authoring — still requires Joey's
approval, requested with a concrete reason.

**Why:** The first two capped runs proved the lane safe and cheap (~$5.06
and ~$1.47 reserved) while per-run founder asks added latency without adding
control: the cap, not the ask, is the real safety mechanism. Joey set the
standing approach on 2026-08-30 after authorizing the second run.

**Alternatives considered:** per-run approval (rejected: redundant with the
circuit breaker); unlimited authorization (rejected: cap changes and new
lanes stay founder-gated).

**Approved by:** Joey, 2026-08-30 (recorded on kanban card t_6faf515d).

---

## 2026-08-30 — HUMAN-ACTIONS section structure

**Decision:** `HUMAN-ACTIONS.md` contains exactly one `## OPEN` heading and one `## DONE` heading, with OPEN before DONE. Every numbered item lives in the section matching its status; closing an item moves its complete block into the existing DONE section rather than adding another heading.

**Why:** Marjorie reads the first matching section and stops at the next heading. Duplicate OPEN/DONE headings silently omit real pending work or surface closed work in the founder brief.

**Approved by:** Fable arbitration, 2026-08-30 (FABLE-CONSULT-01a0535c), preserving Joey's already-recorded decisions for #15.

---

## 2026-08-30 — Retain CI-gated auto-merge for eligible UI and client-code changes (closes HUMAN-ACTIONS #6)

**Decision:** Retain the existing `auto-merge-content` behavior, including
automatic landing of eligible UI and client-code changes when the current CI
checks pass.

**Why:** The existing workflow already excludes server-executing and
secret-reading paths while preserving a fast, CI-gated delivery route for
eligible client-side work. Joey chose to retain that scope rather than restrict
it to content files or rename the workflow.

**Approved by:** Joey (direct instruction, 2026-08-30).

---

## 2026-08-30 — Clownbot/Mood/era-reader ratification (closes HUMAN-ACTIONS #5)

**Decision:** Joey's direct statement, “I'm good with these as is,” ratifies
all five dispositions in HUMAN-ACTIONS #5: (1) retain Clownbot's
`claude-sonnet-5` model tier; (2) retain its 200/day/instance cap; (3) retain
the existing Mood route pattern; (4) approve and retain the existing
2026-08-13 Clownbot rebuild decisions entry; and (5) ratify the shipped era
reader bottom navigation as the authoritative override of
`docs/specs/2026-08-13-landing-page-brief.md` §3.2/D3.

**Why:** The listed dispositions were already shipped or documented and had
lost their former owner. Joey's direct acceptance closes the remaining
ratification record without changing their implementation, model/provider
configuration, cap, routing, or the superseded specification text.

**Approved by:** Joey (direct instruction, 2026-08-30).

## 2026-08-30 — Knowledge-engine source and Clownbot state decisions

**Decision:** Reddit denied the knowledge engine's Data API request. Retain
the disclosed RSS-only interim today while a separate sustainable-source
research lane investigates alternatives. Clownbot's current stateless operation
is accepted until it has users; do not enable Supabase anonymous sign-ins or
its server-side conversation-memory feature.

**Why:** Joey directly supplied both dispositions. The RSS interim remains
transparent while a sustainable replacement is evaluated, and there is no
current user need to enable anonymous identities or stored conversation data.

**Scope:** This records only the current source and Clownbot-operation posture.
It does not change Reddit access, Supabase settings, authentication, database
schema, server-side memory, or application behavior.

**Approved by:** Joey (direct instruction, 2026-08-30). Closes
HUMAN-ACTIONS #15.

---

## 2026-08-30 — Community coverage includes creator accounts; refresh is automation-first

**Decision:** Instagram and TikTok creator-account coverage is in scope and
requires an automated solution. Group and invite refresh must be automated. If
full automation is not feasible, the fallback is automated human-action
reminders containing specific instructions. Retain the exclusion of
`r/TravisAndTaylor` and additionally exclude `r/GaylorSwift`.

**Why:** Joey resolved the three open questions recorded in HUMAN-ACTIONS #7
after the community-map research landed. Creator accounts are distinct from
joinable communities, and invites and group availability decay; automation is
therefore the required operating posture rather than a founder-owned manual
cadence.

**Scope:** This records the product-direction and operating posture only. It
does not activate a source, alter `data/communities.json`, configure social or
API access, create schedules, use credentials, or implement the separate
automation-design work.

**Approved by:** Joey (direct decision, 2026-08-30).

---

## 2026-08-30 — FR-MERCH-6: E5 fan-made discovery round-2 repair ruling (t_fe545cfd) — four bounded repairs, no third Codex review

**Context:** Fable arbiter ruling for Kanban task t_fe545cfd (E5 fan-made
discovery lane). Both Codex review rounds are spent; per workflow rule 3 the
escalation path is this ruling, not a round 3. Four round-2 findings were
verified against the code before disposition. The E5 hold recorded in
FR-MERCH-5 ("held on the canonical Etsy key save and the commercial gate")
is settled and is not weakened here.

**Finding 1 — scheduled runs file live while E5 is held.** On the cron
trigger `inputs.dry_run` is empty, so `merch-fanmade.yml` falls through to
`--file`. **Disposition: fail-closed dry-run.** The run step defaults to
dry-run whenever `DRY_RUN` is unset or empty (`${DRY_RUN:-true}` semantics,
compared against an explicit `"false"`); live filing is reachable only via
manual `workflow_dispatch` with `dry_run=false`, which stays behind
HUMAN-ACTIONS #27/#28. The daily schedule may remain as a dry-run freshness
probe (no filing, no spend; Etsy is skipped while the key is absent).

**Finding 2 — `fanmade-candidate` label may not exist (422 on filing).**
**Disposition: idempotent ensure-label.** The filing path creates the label
via the REST API before first use, tolerating already-exists; covered by
`issues: write`, no human step.

**Finding 3 — Reddit intake admits non-shop links.** Any `post.url`
(self-posts, i.redd.it images) becomes a candidate. **Disposition:
deterministic shop-domain allowlist.** A checked-in
`SHOP_DOMAIN_ALLOWLIST` in `fanmade-sources.mjs` gates Reddit-sourced
candidates; reddit-internal and non-allowlisted domains are dropped at
normalization. Zero-LLM; the judged curation lane (D3) is unchanged.

**Finding 4 — dedupe checks only open issues, first page.** Curated-then-
closed candidates would re-file daily. **Disposition: `state=all` with full
pagination** in the dedupe query (same function, same correctness surface).

**Completion:** the four repairs above, plus unit tests for each, are the
exact permitted change set. After local verification (suite green + a
dry-run execution of the script), the task may be declared complete
**without a third Codex review** — these are point defects, not an approach
defect. Any repair outside this set re-opens escalation. Human-only
remainder unchanged: #28 (Etsy key save) and #27 (commercial/counsel gate)
must both clear before anyone dispatches a live filing run.

**Approved by:** Fable arbiter, under Decision Authority's reversibility
line (all four repairs revertible by follow-up PR; the hold and D3 are
untouched).

## 2026-08-30 — E3 reserves the full vision cost before each authoring request

**Decision:** The unscheduled E3 authoring runner
`scripts/merch-engine/audit-matches-authoring.mjs` reserves **$0.03408** before
each Claude Sonnet 5 request: two 4,784-token images plus 512 prompt tokens at
$3/MTok, and 256 output tokens at $15/MTok. If the next reservation would
reach the $5.00 run cap, it does not call the model. The runner records the
reservation total separately from any provider-observed usage and leaves the
remaining pairs unresolved.

**Why:** The prior CLI run only detected its cap after provider usage reached
$5.0562825, before it produced a valid score. A pre-call reservation makes the
documented $5.00 circuit breaker enforceable rather than retrospective. The
125-pair zero-cache maximum remains $4.260, so this cap does not require a
change in approved spend.

**Guardrails:** Thinking remains explicitly disabled; exactly one request is
made per eligible detector cache key; pairs without both image URLs and a
detector cache key are never judged; malformed or failed responses remain
unresolved rather than gaining a fabricated score. The scheduled detector is
unchanged and remains zero-LLM.

**Approved by:** Binding Fable arbiter ruling `FBL-ARB-t_6c7b159c-E3-01`
(2026-08-30), under the existing E3 cost-model decision.

---

## 2026-08-30 — E3 vision judgment uses Claude Sonnet 5 with a $5.00 per-run circuit breaker

**Decision:** The E3 Match Auditor's separate, unscheduled authoring lane uses
Claude Sonnet 5 (`claude-sonnet-5`) for each product-image/moment-image pair.
It sends one call per pair, with two images, `max_tokens: 256`, and thinking
explicitly disabled (`thinking: { type: "disabled" }`). The runner
has a hard **$5.00 USD** estimated-cost cap per run. This is a documentation
policy only: it neither invokes scoring nor changes the zero-LLM scheduled
detector.

**Thinking must be explicitly disabled.** On `claude-sonnet-5`, adaptive
thinking is ON when the `thinking` field is omitted, and `max_tokens` caps
thinking and the structured response together.
`apps/web/lib/longlive/mood-client.ts` records a production truncation from
exactly this interaction at `max_tokens: 400` — the model spent the budget
thinking and was cut off before emitting its structured output — and 256 is
lower still. Disabling thinking keeps the full 256-token budget for the
structured score and is required for the cost reservation below to be exact.
This does not change the reservation itself: with thinking disabled, 256
output tokens per call remains the correct worst-case bound, so the
32,000-output-token ($0.480) figure, the $4.260 total, and the $5.00 cap all
stand unchanged.

**Cost model:** The estimate deliberately uses Claude Sonnet 5's normal,
post-intro pricing: $3.00 per million input tokens and $15.00 per million
output tokens (the $2.00/$10.00 introductory rate expires 2026-08-31).
Anthropic documents a 4,784 visual-token maximum for each high-resolution
image. Each request reserves at most 512 input tokens for the fixed prompt.
At the worst case for the current 125-pair queue: `125 × (2 × 4,784 + 512) =
1,260,000` input tokens, costing $3.780; `125 × 256 = 32,000` output tokens,
costing $0.480; total **$4.260**. The $5.00 cap therefore covers the fully
bounded run with $0.740 headroom while remaining a circuit breaker rather than
a budget to fill.

**Cache and cap behavior:** Results are cached by `(product-image hash,
moment-image hash)` as required by SPEC R5, and a pair is re-scored only when
either image changes. An unchanged steady-state queue costs $0; incremental
runs should cost pennies, while the $4.260 bound applies to a zero-cache-hit
125-pair run. The runner must estimate cumulative cost before each call using
these normal rates and its actual token reservation; if
the next call would reach the $5.00 cap, it stops without retrying or raising
the cap, preserves completed cached results, marks the run partial, and
files or updates a GitHub issue for the remaining pairs. A cap increase needs
a new decision-log entry.

**Evidence:** Anthropic's official [vision documentation](https://docs.claude.com/en/docs/build-with-claude/vision)
sets the high-resolution 4,784-token image ceiling for Claude 4.7 and later;
its official [pricing documentation](https://docs.claude.com/en/docs/about-claude/pricing)
lists Claude Sonnet 5 pricing. The checked-in 2026-07-16 assessment records
the normal $3.00/$15.00 rates and the $2.00/$10.00 introductory rates' stated
2026-08-31 expiry.

**Approved by:** Binding Fable arbiter ruling for `t_475ffa1d` (2026-08-30),
under the reversible documentation-policy authority. The existing approved
Claude access is used; no new provider, account, credential, or spend channel
is created.

**Routing receipt:** Policy revision: dcce3a6; Mode: active; Project: swift2;
Owner: Hermes1; Route: risk-lane; Risk: T3 paid vision-judgment enablement;
Budget: implementation max turns 8; review max turns 3; one writer/worktree;
Gate: R1/R2/R5/R6; cost model before E3 judge calls; Reason: SPEC §5 requires
one vision judgment per comparable pair and CLAUDE.md requires a cost model
before a new AI feature ships; State: cost_model_recorded.

---

## 2026-08-30 — External IP-counsel sign-off recorded for the merch affiliate layer

**Decision:** Record external IP-counsel sign-off for the merch affiliate layer,
covering the right-of-publicity, false-endorsement, and FTC affiliate-disclosure
gate in HUMAN-ACTIONS #27.

**Why:** Joey directly instructed in chat, “Counsel signed off.” This records the
approval without naming counsel, disclosing advice, or inferring conditions.

**Scope:** This removes only the HUMAN-ACTIONS #27 counsel gate. Credential,
spend, CI, independent-review, and all other phase gates remain binding.

**Approved by:** External IP counsel, as reported by Joey in direct chat,
2026-08-30.

---

## 2026-08-30 — X site-screen posts are permanently prohibited; remove the two already live

**Decision:** Delete exactly the two owner-identified live X posts
`2092348505243160881` and `2092276284667691117`, which use product site
screenshots. New X drafts with `mediaKind: "site-screen"` must fail both the
draft-time and queue-schema validation gates. This rule changes neither
Instagram's permitted product screenshots nor X text-only and real credited
photo posts.

**Why:** Joey identified the two live site-screen posts as unwanted and directed
that future X site-screen posts must be impossible. A documented, tested
validator rule prevents a queue path from recreating them; the separate,
parameter-free manual workflow can delete only the two explicitly approved IDs.

**Alternatives considered:** Leaving this as drafting guidance was rejected:
prose alone cannot stop a future queue item. Banning all X media was rejected:
real credited photos remain allowed. Changing Instagram was rejected: its
site-screen use remains allowed for product surfaces.

**Approved by:** Joey (direct instruction, 2026-08-30).

---

## 2026-08-30 — FR-MERCH-5: merch-autonomy source-gate ruling (#3440) — counsel gate binds the PLAN, canonical credential names, R1 lane split for E3

**Context:** Fable arbiter ruling for task t_45978f0b / issue #3440, on the
adopted merch-autonomy PLAN/SPEC (#3439). Successor to FR-MERCH-4. Three
defects; three dispositions; the amendments land in the same PR as this
entry. Scope was authoritative-source amendment only — no engines, wiring,
or schedules were built.

**Defect 1 — PLAN vs the IP-counsel gate.** PLAN Phase 2 claimed the Awin
affiliate branch was "unblocked today" the moment credentials land. That
contradicted the standing 2026-07-08 §3 rule ("nothing monetized ships
without external IP-counsel review") and FR-MERCH-4 (counsel before
affiliate/commercial *implementation*). **Disposition: the PLAN is
subordinate and is amended, the gate is not weakened.** Credentials landing
does not open Phase 2; counsel sign-off does. New SPEC ruling R7 encodes
it; PLAN Phase 2 and the automation table now say so; HUMAN-ACTIONS **#27**
files the counsel engagement (also a spend call, Joey-only). The counsel
gate itself remains human-only — nothing in this ruling substitutes for it.

**Defect 2 — credential-name split.** SPEC uses `AWIN_API_TOKEN` /
`ETSY_API_KEY`; HUMAN-ACTIONS #4 recorded saves as `AWIN_API` /
`ETSY_KEYSTRING` (+ `ETSY_SHARED_SECRET`). **Disposition: the SPEC's
descriptive set is canonical** (`AWIN_API_TOKEN`, `AWIN_FEED_API_KEY`,
`AWIN_PUBLISHER_ID`, `ETSY_API_KEY`, `SEARCH_API_KEY`, plus the two
`NEXT_PUBLIC_*` ids); `ETSY_API_KEY` holds the Etsy keystring value;
`ETSY_SHARED_SECRET` keeps its name (OAuth-only, unused by E5); `AWIN_API`
is retired as ambiguous — the Publisher API token was still pending
generation anyway. **No alias shim and no code migration**: no code reads
any legacy name today, so aliases would be pure standing debt to avoid a
two-minute save Joey performs at provisioning time (HUMAN-ACTIONS **#28**).
Names are non-secret metadata — deciding them is a reversible AI call;
saving values stays human-only.

**Defect 3 — E3 scheduled an LLM.** SPEC's workflow table put vision
scoring + PR output inside scheduled `merch-audit.yml`, violating its own
R1 and the CLAUDE.md freshness-vs-judgment rule. **Disposition: E3 splits
into `merch-audit-detect.yml` (scheduled, zero-LLM — enumerates
new/changed image pairs, files a scoring queue) and a separate authoring
lane (vision judgment, writes tiers, gated PR).** SPEC §5 and §10 amended;
a §10 footnote clarifies that every scheduled trigger is zero-LLM and the
LLM column marks the authoring-lane half (same shape governs E5's curation
and E6's matcher).

**Gate disposition for #3440: PASS with these amendments applied.** Engine
starts: **E1, E2, E3 may start now** (editorial, credential-free, E3 under
the amended lane split). **E0 remains blocked** (affiliate infrastructure —
counsel gate + Awin tokens not yet generated). Joey's D1-a/D3 owner decisions
are recorded separately in the 2026-08-30 decision immediately below: E4 and
E5 are no longer source-blocked by those decisions. **E5 remains held** on the
canonical Etsy key save and the commercial gate. **E6 remains blocked** until
both the search-API account (spend, human-only — HUMAN-ACTIONS **#29**) and
the counsel gate are complete; only then may it run degraded (brand-direct +
paid search, skipping the Awin-index first pass) until E0 unblocks.

**Approved by:** Fable arbiter, under Decision Authority's reversibility
line (doc coherence, naming, lane split — all revertible by follow-up PR).
The human-only remainder is exactly HUMAN-ACTIONS #27 (counsel), #28
(canonical credential saves), and #29 (E6's search-API spend);
later-phase signups already recorded in the PLAN's human-surface list
(Amazon Associates, the deferred D2 catch-all, `vercel env` saves) file as
their phases open, each behind the #27 gate where monetized.

**Addendum — superseded attachment sources.** Per Fable ruling task
`t_b765e7fb`, the PLAN attachment SHA-256
`97e90c682de3d0f69d7d0c9b6801623846aa07298038002463c56b0d11467938`
and SPEC v2 attachment SHA-256
`2c06dd48e8bea781714c1c24170cf4b85fa44dfeaeb98216d165b528a4d989b4`
are superseded by the amended `docs/PLAN.merch-autonomy.md` and
`docs/SPEC.merch-autonomy.md` merged on `origin/main` after #3442. Any
mandate for byte identity to those old attachment hashes is void.

---

## 2026-08-30 — E6 matcher is staged dispatch-only pending its existing gate

**Decision:** Per binding Fable ruling `FABLE-E6-t_0b6b4d6a-2026-08-30-01`,
the E6 matcher may ship as a zero-network, `workflow_dispatch`-only artifact
builder. Its automatic fashion-content trigger remains absent until Joey has
recorded completion of the existing counsel and Search API account gates.

**Why:** This preserves the deterministic matcher and re-source handoff for
review without activating the paid-search-dependent engine contrary to the
existing FR-MERCH-5 decision.

**Approved by:** Fable arbiter under the reversible decision-authority line.

---

## 2026-08-30 — Merch autonomy: full official catalog with verified Amazon alternatives; fan-made line is inspired-by, never bootleg

**Decision:** D1 is **D1-a**. E4 lists the full `store.taylorswift.com`
official-store catalog without affiliate links to the official store. When the
same official item is verifiably available on Amazon, E4 adds a secondary
Amazon affiliate alternative; no Amazon twin means the official item remains
listed with only its direct official-store link. D3 is approved as the hard
fan-made curation rule: **"inspired-by" yes, bootleg no.** E5 must reject
items that reprint official artwork, tour graphics, or photos of Taylor, and
may curate original lyric-reference, era-color, and original-design items.

**Why:** the official-store affiliate posture preserves a complete, useful
official catalog and drop coverage without inventing an unavailable programme,
while verified Amazon alternatives recover monetization where it is real. The
fan-made line keeps the marketplace useful without promoting obvious
reproductions of protected official material.

**Alternatives considered:** D1-b (list only official products with a verified
Amazon twin) was rejected because it would omit official-store exclusives. A
more permissive fan-made line was rejected; it would admit reprints of
official artwork, tour graphics, or Taylor photos.

**Approved by:** Joey (direct instruction, in chat, 2026-08-30).

---

## 2026-08-25 — Social posting stays fully automated; no human review gate before publish (closes #2316)

**Decision:** social posting has no human-review/approval step before a post
goes live, and none is being added. `social/queue/` drafts auto-merge on
green (`.github/content-automerge-allowlist.txt`, per the 2026-07-25
decision below) and ship automatically at their `scheduledAt` via
`social-poster.yml` — no founder reads a caption before it posts. The only
safeguard is the existing founder-notification email the poster already
sends on every post, success and failure, so a founder can check what went
out after the fact. This closes issue #2316's open question ("should the
human-merge gate stand?") — the answer is no, there was never meant to be
one going forward, and the docs conflict that issue flagged is fixed by this
entry plus the companion doc sweep in the same PR.

**Why:** Joey's exact words, in chat: "there is no human review required for
social... social is fully automated, I consider social reversible. all I
want is an email whenever social goes out so I can check it. that email is
working, so we don't need any human overview on social besides that." This
reaffirms and makes explicit what the 2026-07-25 decision already did in
mechanics (`isDue` no longer checks `approvedBy`/`approvedAt`; autoposting
turned on for X and Instagram) but left ambiguous in prose — `social/README.
md` and `docs/agents/growth.md` both still carried language a reasonable
reader could take as "the PR merge is the human gate," which is exactly the
conflict issue #2316 reported when an auto-merge fired on a `growth`-labeled
queue PR nobody had read. Per Joey's authority as sole active decision-maker
for this repo (2026-08-25 governance decision, PR #3154) and his stated
reversibility judgment (a bad post can be deleted/corrected; the account is
not the product), the appropriate control is detection-after-the-fact (the
notification email), not prevention-before-publish.

**Alternatives considered:** (1) keep a discretionary "hold" escape valve
where the drafting run can flag a genuinely alarming item for a human look
before it ships (`docs/agents/runner-prompts/growth-draft.md` step 6) —
kept, since it's the desk's own judgment call on rare content, not a default
review requirement, and doesn't contradict "no review required by default";
(2) require human merge on `social/queue/` PRs specifically while
auto-merging everything else — rejected, this is the exact gate Joey just
said isn't needed, and it would leave `social/README.md`'s "the content gate
stays on `queue/`" language actively misleading again.

**Approved by:** Joey (direct instruction, in chat, 2026-08-25).

---

## 2026-08-25 — Era placement is decided by real-world date, never by subject/catalog era

**Decision:** for every content type and every content-authoring pipeline —
worker extract stage (`current_item`/`live_theory`/`fan_signal`), rumor-desk,
video seeds, moment seeds, theory seeds, all of it — the era a piece of
content is filed under is determined SOLELY by the real-world date of the
event/content itself. It is never determined by the subject matter, catalog,
or songs being covered. A piece of content about an older era that happens
IN a later era's window goes in the later era; the reverse never happens
either.

**Why:** "The Icon Sessions at the Grammy Museum" video — a real August 2026
performance during The Life of a Showgirl era, of a medley of "I Knew It, I
Knew You," "august," and "All Too Well" — was filed in
`supabase/seed/videos/folklore.mjs` because "august" is a folklore song. That
reasoning inverted the rule: the event happened 2026-08-24, inside
`the-life-of-a-showgirl`'s date range, so it belongs in
`the-life-of-a-showgirl.mjs` regardless of which eras the performed songs
come from. This rule already existed in one place
(`docs/agents/content-shift.md`'s YouTube-appearance-intake section, "place
it by published date, not by vibe") but wasn't stated as a blanket rule
covering every content type/pipeline, which is how this entry slipped
through despite it. This decision makes the rule explicit and universal
rather than scoped to one intake lane.

**Alternatives considered:** none — this is a correction of an authoring
error against an intended rule, not a new trade-off.

**Approved by:** Joey (direct instruction, in chat, 2026-08-25, ~10:20 PDT).

---

## 2026-08-25 — Landing page rethink closed: current landing page stays as-is

**Decision:** DoD item 1 ("Landing page rethink — scroll-first + obvious
nav") is closed with no rework. The current landing page (`#684`/`#740`,
eyebrow + subtitle `#1225`, the ModeToggle) is the shipped landing
experience going forward; no new design spec, mockups, or nav rebuild.

**Why:** Joey reviewed the live site and judged the current landing page
already meets the bar — "the landing page is perfect as is." The rethink's
original problem statement (a new user may not immediately understand
"threads," nav visibility) is superseded by this direct read of the shipped
product, not by a design exercise.

**Alternatives considered:** none — this is a founder call reversing planned
scope, not a design trade-off; no rework was started, so there is nothing to
unwind.

**Approved by:** Joey (direct instruction, in chat, 2026-08-25).

---

## 2026-08-25 — Social caption register: from lowercase-warm-detached to "a fan in love, out loud"

**Decision:** the social voice's *register* changes — captions must read as
first-person fan reaction first, fact second (lead with the feeling, then
the one concrete detail that earns it), with exclamation points,
caps-for-emphasis, and up to 1-2 emoji welcome. The test: if a caption could
be read aloud by a documentary narrator without sounding wrong, it's in the
old voice and needs a rewrite. Everything else about the voice is
unchanged and stays binding: sourcing is absolute (never invent a stat,
quote, or event), the `#36`/Clownbot blocklist, Taylor never bare "Swift",
no AI-tell phrases, never speak as Taylor or her team. Landed in
`docs/marketing/social-strategy.md` §Voice, `docs/agents/runner-prompts/growth-draft.md`
§Voice, and `docs/agents/runner-prompts/tree-plan.md` step 3's caption-judgment
check (added: "does every caption sound like a fan in love with Taylor, not
a historian? Detached-clever is drift.").

**Why:** the prior register ("lowercase-warm... a fan telling a fan, not a
brand announcing") had drifted toward flat, detached-clever copy that reads
closer to a museum placard than a fan account. Joey's direct call: fans gush,
and the account should sound like it.

**Alternatives considered:** none — this is a voice/tone correction, not a
new mechanism; no sourcing, blocklist, or attribution rule changes.

**Approved by:** Joey (direct instruction, in chat, 2026-08-25).

---

## 2026-08-24 — Single active decision-maker (Joey); authority line is reversibility, not seniority; every work request funnels to issues or HUMAN-ACTIONS.md

**Decision.** (1) Joey is the sole active founder-level decision-maker for this
project, product and engineering alike. Wyatt remains an owner but takes no
actions and makes no decisions here; all forward-looking "ask Wyatt / Wyatt
decides" language is removed from the governing docs (`CLAUDE.md`,
`docs/cto-role.md`). Historical `(Wyatt, <date>)` attributions in this log and
elsewhere are left intact as factual record. (2) The decision-authority line is
now **reversibility, not seniority**: almost nothing is truly irreversible, so
the AI makes any reversible call itself (architecture, data model, naming,
merging, deploying — anything a `git revert`/redeploy/follow-up can undo), and
founder sign-off is reserved for the short irreversible list (secrets/prod
infra, spending money, product direction, deleting data, force-push). (3) Every
change request — from a founder, an agent brief like Tree's mailer, or anyone —
funnels into a GitHub issue (fleet picks it up) or `HUMAN-ACTIONS.md` (owner-only
actions), never a mailbox; `HUMAN-ACTIONS.md` is Joey's single action pane
(issue #3146).

**Why.** The two-human-founder / human-CTO model the docs encoded no longer
matches reality — Wyatt is disengaged, and routing calls to him stalls work.
Consolidating decisions on Joey and pushing the reversible majority onto the AI
keeps velocity high while preserving founder control over the few calls that
actually can't be undone. The funnel rule closes the gap Tree's 2026-08-24 brief
exposed: an engineering request arriving over email that no queue monitors.

**Alternatives considered.** Keep the CTO role vacant-but-named (rejected — it
just reintroduces a decision bottleneck); leave merge/deploy on the may-not
list (rejected — already dropped 2026-08-22/23 and both are reversible); capture
Tree's asks ad hoc in chat (rejected — that is exactly the lost-in-the-inbox
failure being fixed).

**Approved by:** Joey, in chat, 2026-08-24.

---

## 2026-08-24 — Retired the last 6 live `media.gettyimages.com` comp URLs from seed content; replaced with real, verified, non-Getty images

**Decision:** the 6 remaining `media.gettyimages.com` comp-image URLs still
live in `supabase/seed/**` (surfaced by issue #935 / `HUMAN-ACTIONS.md` #19)
are retired and REPLACED with real, verified, non-Getty images — not
stripped blank. This follows the same retire-and-replace direction as the
2026-08-15 "No rehosted third-party press photos" entry above, extended
here to seed-content hotlinks the earlier pass didn't reach (that entry
closed the `apps/web/public/social/library/**` rehosting practice; this one
closes the remaining `supabase/seed/content/**` hotlinks issue #935 flagged
separately on 2026-07-20).

**Scope:** issue #935 was filed against 17 distinct Getty URLs (33
references) across `fearless.mjs`, `speak-now.mjs`, `debut.mjs`,
`reputation.mjs`, plus 2 in `supabase/seed/candidates/00-orbit.mjs`. A fresh
grep on 2026-08-24 found only 6 distinct URLs (11 live references) still
present — the rest had already been retired by prior "Image-fix pass" /
"Kevin Stream 1" work sessions referenced in this repo's own seed-file
comments. This entry covers those final 6:

1. **Fearless — Taylor Lautner, Dec. 3, 2009** (`fearless.mjs`): replaced
   with the same People.com CDN photo already verified for this repo's
   "Benihana and Menchie's" item, which documents the identical outing —
   no new sourcing needed, avoided a redundant second image of the same day.
2. **Fearless — John Mayer, Z100 Jingle Ball, Dec. 11, 2009** (`fearless.mjs`):
   discovered mid-pass that `origin/main` had already retired this one
   independently (a YouTube concert-footage still, `i.ytimg.com`, credited
   to Samantha Faigen) — kept that existing fix rather than duplicate it.
3. **Speak Now — 2011 Teen Choice Awards white halter dress** (`speak-now.mjs`):
   replaced with People.com's own CDN copy of the same dress/event.
4. **Speak Now — Wonderstruck fragrance launch, Macy's Herald Square, Oct.
   13, 2011** (`speak-now.mjs`): replaced with WWD's own hotlink from its
   contemporaneous launch-day coverage of the same event (allowlisted via
   `PHOTO_HOST_LEGACY`).
5. **Reputation — the "cotton candy" tinsel-fringe dress, Reputation Stadium
   Tour** (`reputation.mjs`): no equivalent single, unwatermarked press
   photo of this exact costume could be verified on an allowlisted host
   after checking Wikimedia Commons' Reputation Stadium Tour categories
   (including the MetLife date itself), Billboard, WWD, and People — those
   turned up other costumes from the same "Delicate" segment, not this
   rainbow take. Reused this item's own `thumbnailUrl`
   (`tayswiftstyle.wordpress.com`, already an allowlisted host and the
   correct dress) for the `photos[]` entry too, rather than force a
   wrong-costume substitute. Left a TODO in the seed file for a cleaner
   single-photo replacement if one turns up.
6. **`00-orbit.mjs` — NYC street style, Aug. 2019** (unpublished candidates
   file, `sourceUrl` was already `null`): no equivalent real photo of this
   specific outfit could be verified on an allowlisted host after checking
   People.com, E! News, Yahoo, and Wikimedia Commons. Set `thumbnailUrl:
   null` / `photos: []` (an established pattern already used 200+ times in
   this same file) with a TODO comment, rather than force a mismatched
   image into an unpublished, never-sourced candidate entry.

Every replacement was verified live via this repo's own `probe()`
(`scripts/content-engine/checkers/image-liveness.mjs`) before use — all
resolve HTTP 200/206, `image/jpeg`. `grep -r "gettyimages.com"
supabase/seed/` returns nothing as of this entry.

**Why:** the exposure this batch carried was the same class the 2026-08-15
entry closed for the social library — unlicensed Getty comp thumbnails,
hotlinked and shipped as the product's own asset on a site that carries
affiliate links (commercial use). Tied to the #800 LEGAL launch gate.

**Approved by:** Joey, in chat, 2026-08-24 (`HUMAN-ACTIONS.md` #19) —
retire-and-replace, not license.

---

## 2026-08-24 — Knowledge engine vendor picks: GNews free tier + engineered daily cap; Tumblr consumer-key-only, no OAuth

**Context:** PLAN.md Stage 6 (fan adapters). The 2026-08-23 kickoff entry
left both vendor calls deferred to `HUMAN-ACTIONS.md` #12 items 1 and 4;
Joey answered both live in chat 2026-08-23 22:31 PDT (recorded in that
item's DONE note) — this entry logs the technical decision each answer
implies, per rule 6, not a repeat of the chat exchange itself.

**Decision 1 — GNews free tier, not the paid Business tier the original
proposal recommended.** The free tier's 100-req/day hard vendor cap is
sufficient at this pipeline's actual cadence (6 scheduled runs/day, 1+
query per run) as long as usage is engineered around, not merely
estimated: `apps/worker/src/sources/gnews.ts` reserves budget through a
real durable counter (`api-usage-daily.ts`, a generalized, `scope`-keyed
sibling of `classify/usage-store.ts`'s existing `news_llm_usage`-backed
`UsageStore` — same class, reused, not forked) hard-stopped at 80/day
(`GNEWS_DAILY_CAP`), leaving real margin for retries and a failed run
without ever touching the vendor's actual 100 ceiling. If real usage
patterns later show the free tier is genuinely too thin, upgrading is a
one-line env/cap change, not a re-architecture.

**Decision 2 — Tumblr ships consumer-key-only, no OAuth token exchange.**
`TUMBLR_CONSUMER_API_KEY` (a real repo secret as of 2026-08-23) is enough
for the two public read-only endpoints this adapter needs (`/v2/tagged`,
`/v2/blog/<id>/posts`) — neither requires user authorization.
`TUMBLR_SECRET_API_KEY` (also set) is reserved for a future OAuth flow
that would be needed only for endpoints this build doesn't use (posting,
private/authenticated reads); building that exchange now would be
unused surface area for no present capability gain.

**Approved by:** Joey, in chat, 2026-08-23 22:31 PDT (`HUMAN-ACTIONS.md`
#12 DONE note); this entry is the technical decision record rule 6
requires, filed alongside the Stage 6 build that implements it.

---

## 2026-08-23 — Removed the Claude_Code_Remote-restricted-to-Auditor invariant

**Decision:** Removed invariant #2 from `docs/agents/routine-invariants.md`
("no trigger carries the `Claude_Code_Remote` connector — except the
auditor"). All 22 routines recreated for the issue #2258 migration are
enabled with that connector left in place, rather than requiring a manual
per-routine UI strip first. The invariant is deleted outright, not
"paused" or "waived for this batch" — nothing in the fleet enforces the
one-exception rule going forward, and the Auditor's weekly check no longer
looks for this violation.

**Why:** Joey's direct instruction, in chat, after I flagged what the
connector grants and the incident it was written to close off (below) —
he judged the risk acceptable and asked for the rule removed rather than
worked around. Presented as an explicit choice with the consequence named
plainly (`AskUserQuestion`, both options previewed); he picked removal.

**What this invariant was for, for whoever reads this later:** on
2026-07-25, scheduled routines that could create new triggers via the API
armed self-check-in loops that burned ~144 cloud sessions/day for days,
leaving no trace in git, issues, or CI because they were explicitly
instructed not to comment when nothing changed. `Claude_Code_Remote` is
the connector that grants trigger-creation — the invariant made that
failure mode structurally impossible (no routine could spawn another)
rather than merely forbidden by prompt text. Restricting it to the
Auditor alone (list/get only, by its own prompt's absolute limits) was
the fix. Removing the invariant does not reintroduce the 2026-07-25
incident directly — that required a routine's prompt to actually instruct
self-arming — but it does remove the structural backstop: a routine whose
prompt drifts, is edited carelessly, or is otherwise compromised can now
call `RemoteTrigger create` and nothing stops it before invariant #3 (≤35
enabled triggers) or a founder notices.

**Not touched:** invariants #1 (no `send_later*` names), #2 (no
`persist_session: true`), #3 (≤35 enabled), #4 (no `Task` in
`allowed_tools`) — renumbered from #1/#3/#4/#5 but otherwise unchanged.
The Auditor's own operating limits (list/get only, narrow `allowed_tools`,
cheapest model) are unchanged.

**Approved by:** Joey (direct instruction, in chat, 2026-08-23)

---

## 2026-08-23 — Corrected stale "merge always prompts" claim; AI lands its own PRs directly

**Decision:** Rewrote three passages in `CLAUDE.md` that told sessions
`git merge`/`gh pr merge` "always prompt" as a platform-level "founders'
merge gate" and instructed "open the PR and stop" without merging it:
§ "Never babysit your own PR", § Decision authority, § Agent shell
discipline. The rule now reads: land the PR yourself in one terminal
action — merge immediately if checks are already green, otherwise set
`gh pr merge --auto` and exit — rather than opening it and leaving it for a
human. The "don't babysit" intent (no self-check-ins, Monitors, or wake-ups
to revisit a PR after opening it) is unchanged; only the "don't merge it
yourself" part is removed.

**Why:** Joey spent time last night trying to remove this restriction and
found it still governing sessions today (2026-08-23), during the repowise
install for Swift2 (`#2283`) — a session opened the PR and stopped short of
merging, citing this exact text. The underlying premise was already stale:
the 2026-08-22 entry below claims `gh pr merge` "always prompts for approval
regardless of this list (a platform tool-permission behavior, not governed
by this file)" — but `gh pr merge <n> --squash --delete-branch` on `#2283` ran
and merged with no prompt or friction. `.claude/settings.json` allowlists
`Bash(gh pr *)` and `Bash(git merge *)` directly; there is no separate
confirmation step left to describe as a "gate."

**Not touched:** the other four Decision authority items (product direction,
secrets/credentials/production infra, spending/account creation, data
deletion/force-push) are unchanged. Branch protection on `main` (`build`
must be green) is unchanged — auto-merge still waits on it.

**Approved by:** Joey (direct instruction, in chat, 2026-08-23)

---

## 2026-08-23 — kit-v3.2 orchestration layer restored, superseding the 2026-08-22 "nothing replaces it" decision

**Decision:** Joey asked directly, in chat, to reinstall the kit-v3-lineage
orchestration layer: the `architect`/`executor`/`reviewer` agents,
`triage.sh`/`checkpoint-gate.sh` hooks, `pause`/`human-actions`/
`debug-protocol` skills, `STATE.md`/`PLAN.md` restored as living per-session
files, and a `CLAUDE.md` orchestration section (triage ladder, two-strike
debug rule, context/session-limit discipline). Landed via PR #2279
(`kit-v3.2` branch), merged 2026-08-23.

**Why:** This reverses the 2026-08-22 entry below only in effect — "nothing
replaces it" becomes "kit-v3.2 replaces it" — not in premise; that entry's
"if ever wanted" recovery note anticipated exactly this. Joey's direct ask is
the condition CLAUDE.md's own note required before reintroducing an
orchestration framework. Not a third competing system: same lineage as kit-v3
(retired 2026-08-19), picked back up because AI Dev OS's removal left nothing
in its place.

**What's different from the 2026-08-19 archive:** hooks/skills pulled fresh
from the current kit template (v3.2, not the stale 2026-08-19 copy);
`STATE.md`/`PLAN.md` restored empty, not with their old (already-migrated)
content.

**Approved by:** Joey (direct instruction)

---

## 2026-08-22 — Decision authority loosened: AI may merge/push to `main` and deploy; HUMAN-ACTIONS.md status edits may be delegated

**Decision:** removed two items from `CLAUDE.md` § Decision authority's "AI may
NOT, without explicit human approval" list — "merge or push to `main`" and
"deploy anything." Also amended § HUMAN-ACTIONS.md: format v2 has no
`**Status:**` field to flip, so this now reads as closing authority — a
session may run `ha close` (or post the Discord `done`/`skip <why>` reply)
directly when Joey says so in chat, not only when he closes the card himself
— a session still may not close an item on its own judgment.

**Why:** Joey's call, made in chat 2026-08-22 while working the Wyatt-account
routine handoff (issue #2258) — he wants Claude executing this class of work
end-to-end rather than routing every merge and every HUMAN-ACTIONS.md
reconciliation back through him. `git merge`/`gh pr merge` still always prompt
for approval regardless of this list (a platform tool-permission behavior, not
governed by this file), so a live human confirmation still gates the merge
click itself.

**Not touched:** the other four Decision authority items (product direction,
secrets/credentials/production infra, spending/account creation, data
deletion/force-push) are unchanged. Branch protection on `main` (`build` must
be green, no bypass actors — HUMAN-ACTIONS.md #9) is unchanged.

**Also fixed the same day:** three places in `docs/agents/runners.md` claimed
"live triggers are founders-only" / "creating cloud routines is a Wyatt-account
action" as a hard rule. That was wrong — the `RemoteTrigger` API creates,
updates, lists, and runs routines fine for whichever account the session is
authenticated as (verified against Joey's account 2026-08-22 while working
issue #2258); the actual constraints are (a) it's account-scoped, so a session
can't touch an account it isn't authenticated as, and (b) detaching the
`Claude_Code_Remote` connector is genuinely UI-only, since the API silently
no-ops `mcp_connections: []`. Corrected in place rather than left to mislead
the next session working that file.

**Approved by:** Joey

**Superseded in shape, not in authority, by format v2 (2026-09-10):** the
mechanism changed from "edit a Status word" to "run `ha close` / reply to
the card," but the rule this entry states — closes only with Joey's
explicit say-so in chat, never an agent's own judgment — is unchanged and is
the authority `ha close` exercises.

## 2026-08-22 — AI Dev OS removed entirely; no orchestration framework replaces it

**Decision:** Joey declared the AI Dev OS project a failure and asked for every
trace of it removed from Swift2. All of it is gone: the `CLAUDE.md`
orchestration section, `.claude/rules/ai-team-coordination.md` (the
`REPO-001`…`REPO-007` bundle), the `.gitattributes` LF pin for that rules dir,
and `docs/migrations/2026-08-19-ai-dev-os-v3.2-inventory.md`. The user-level
wiring (global `CLAUDE.md` section, `UserPromptSubmit` hook, `ai-dev-os` MCP
server, `ai-dev` CLI) was already uninstalled at machine scope.

**Nothing replaces it.** kit-v3 was **not** restored — `CLAUDE.md` above the
separator plus GitHub Issues/PRs is the whole contract now. The useful habits
the `REPO-*` rules encoded (branch → PR → green `build` → merge, one editing
agent per isolated worktree, GitHub as shared truth) were already present in
`CLAUDE.md` and survive there, not as a rules bundle.

**Review routing:** the 2026-08-19 entries below say review "is now routed by
AI Dev OS" — that routing no longer exists. Joey's 2026-08-14 ruling stands on
its own: Claude code review of the diff before the PR opens satisfies
cross-review; Codex stays available via `codex:rescue` for risky/architectural
changes. Do not re-raise this with Joey.

**Recovery, if ever wanted:** the deleted files are in git history (migration
landed in `d508f1c8`, removal in this entry's PR); the kit-v3 archive stays at
`docs/archive/kit-v3-2026-08-19/` and the pre-migration tag
`pre-ai-dev-os-migration-2026-08-19` was left in place.

**Approved by:** Joey (removal requested directly)

---

## 2026-08-19 — `main` keeps its PR requirement; the "unprotected" finding was wrong

**Correcting an entry written earlier the same day.** That entry recorded a
decision to leave `main` with force-push/deletion protection only, so direct
pushes would keep working. It was built on a false premise and the decision it
described was never actually available.

**The false premise.** The migration reported `main` as "completely
unprotected", based on:

```
gh api repos/JW-Incorporated/swift2/branches/main/protection
-> 404 {"message":"Branch not protected"}
```

That endpoint only reports **classic branch protection**. `main` was — and
is — protected by a repository **ruleset**, `protect-main` (id `18819106`,
enforcement `active`), which that endpoint does not report. The correct query is
`gh api repos/{owner}/{repo}/rulesets`.

**What was actually true the whole time:**

| Rule in `protect-main` | Effect |
|---|---|
| `pull_request`, 0 approvals | A PR is required; **direct push to `main` is blocked** |
| `required_status_checks` → `build` | `build` must be green |
| `non_fast_forward` | No force-pushes |
| `deletion` | `main` cannot be deleted |
| `bypass_actors: []` | Nobody bypasses, including admins and Actions |

The corroborating evidence was in plain sight and was not checked: **every
commit on `main` carries a `(#NNNN)` PR number.** The error was proven when a
direct `git push origin main` of the migration was rejected with
`Required status check "build" is expected`.

**The standing decision, restated correctly.** `main` requires branch → PR →
`build` green → merge. That is unchanged, was never changed, and matches
`.claude/rules/ai-team-coordination.md` `REPO-004`.

**Joey's stated preference is recorded but not in force here.** He said: *"I
like my claudecode to push to main on my projects that arent live… So I cant
lose that."* Swift2 is live (longlivets.com) and has never permitted it.
Nothing was lost, because nothing was there to lose. Whether to relax
`protect-main` for this repo is left open as `HUMAN-ACTIONS.md` #9, with a
recommendation to leave it alone.

**Workflow rule 2 was amended by Joey the same day** to read *"Never commit
directly to `main` but you can push to 'main' when the branch work is
complete."* That amendment stands as his intent, but note it does not describe
what the repo currently permits — a push to `main` is rejected by the ruleset.
Reconcile the wording, or the ruleset, when he next picks this up.

**Method lesson, recorded in `docs/engineering-lessons.md`:** a 404 from an API
means "not configured *this* way", never "not configured".

**Approved by:** Joey (preference recorded); no ruleset change was made.

---
---

## 2026-08-19 — AI Dev OS v3.2 is the sole orchestration authority *(SUPERSEDED 2026-08-22 — AI Dev OS removed; see the entry above)*

**Decision:** the kit-v3 ORCHESTRATOR CONTRACT inside `CLAUDE.md` was retired.
Routing, model selection, agent spawning, Fable decision authority, task and
runtime state, review loops, checkpointing, pause/resume, supervisor/stall
recovery and team coordination are now owned by AI Dev OS v3.2. `CLAUDE.md`
keeps project policy, project facts and Swift2-specific safety only.

**Why:** the two systems defined the same nine concerns in incompatible ways,
and both were live simultaneously — two `UserPromptSubmit` hooks asserting
different routing ladders, two model authorities, and a direct `REPO-006`
violation (kit-v3 made the mutable `STATE.md` authoritative shared state; the
shared team rule forbids exactly that). Layering was not an option.

**What moved:** `STATE.md`, `PLAN.md`, `PLANtemplate.md`,
`docs/OPERATINGMANUAL.md`, `.claude/hooks/{triage,checkpoint-gate}.sh`,
`.claude/agents/{architect,executor,reviewer}.md` and `.claude/skills/pause/`
were archived to `docs/archive/kit-v3-2026-08-19/`. `guard.sh`, `post-edit.sh`,
`scout`/`researcher`/`grunt`, `MAP.md` and `HUMAN-ACTIONS.md` were kept.

**Alternatives considered:** (a) run both and let precedence sort it out —
rejected, the two hooks fire on every prompt and cannot both be authoritative;
(b) delete kit-v3 outright — rejected, it carried real Swift2 hardening worth
preserving. Archive-and-migrate keeps the work reversible.

**Reversal:** `git checkout pre-ai-dev-os-migration-2026-08-19`, or restore
from `~/.claude/backups/swift2-kit-v3-2026-08-19/`.

**Full inventory:** `docs/migrations/2026-08-19-ai-dev-os-v3.2-inventory.md`.

**Approved by:** Joey (migration requested directly)

---

## 2026-08-16 — Merch is a theme, not an opt-out

*(Migrated 2026-08-19 from `STATE.md`, which flagged both of these as rulings a
future session **will** be tempted to undo.)*

**Decision:** `MERCH_THEME` + `merchStyle()` flow through the **same `--era-*`
mechanism** as Threads' `VAULT_THEME`. `--merch-*` survives only for the three
section accents and the background gradients.

**Why:** that shared mechanism is what makes TopBar / BottomNav / SiteFooter
transition with the page. A page-scoped palette that opts out of `--era-*`
leaves the chrome behind — the first implementation did exactly that and Joey
overruled it. **Never re-separate them.**

**Second ruling, same session — the merch card splits ONLY when both images
exist.** 59 of 156 items have just one photo, so an unconditional split showed
a bare monogram on 38% of cards. `merchItemImage()` is the single source of
that decision. Monograms went 59 → 4.

**Approved by:** Joey (overruled the session's first approach)

---

## 2026-08-14 — Joey is the only merger; Codex is out of the review loop

*(Migrated 2026-08-19 from `STATE.md` § Merge authorization, which was retired.
Recorded here because it is a standing governance ruling, not session state.)*

**Decision:** Joey is the **only** merger, delegated to a session only for the
work that session produced. **Maximum two review rounds, never a third** —
standing and not spent. **Codex is out of the review loop** by his explicit
ruling: *"use claude code review… then just stop reminding me about it."*

**Why:** a four-round review loop on 2026-08-14 burned wall-clock without
converging; the third round was a signal that the fix approach was wrong, not
that more review was needed.

**Consequence, and the conflict it creates:** this **overrides Workflow rule 3**
in `CLAUDE.md`, which requires an independent Codex cross-review. The substitute
the ruling named — the in-house `reviewer` agent — was itself retired on
2026-08-19; review is now routed by AI Dev OS (`review_convergence`,
`delegate_review`, `deepseek_pro`). **Do not re-raise the missing-Codex gap
with Joey**; he closed it explicitly.

**Approved by:** Joey

---

## 2026-08-14 — Community dataset carries per-entry verification provenance

**Decision:** every record in `data/communities.json` carries a `verification`
block — `status` (`verified-live` / `third-party-cited` / `listed-only` /
`blocked-unverified`), `method`, `evidence_url`, `checked_at`. Verified and
unverified entries are never flattened into one list. Where a count cannot be
confirmed, the field is `null` — never an estimate, never an aggregator figure.

**Why:** the research brief required "no hallucinated links", and each platform
permits a different amount of truth. Discord exposes real counts via its invite
API; Reddit blocks this environment entirely (403 on `www.` and `oauth.`);
Facebook groups sit behind a login wall. Without per-entry provenance those
collapse into one confident-looking list and the dataset cannot be refreshed,
only redone.

The concrete evidence this was necessary: published member counts for
r/TaylorSwift ranged from 200k to 3.8M across sources fetched in the same week
(19x). Of 22 candidate Discord invites, 10 were dead or resolved to a different
server, and one directory serves its own promo invite on every page. Roughly
half a naively-sourced version of this dataset would have been fiction.

**Consequences:**
- Yield is 30 entries, the floor of the brief's 30-80 range. That is the honest
  number at this evidence bar; relaxing the bar roughly doubles it with fiction.
- Facebook, predicted as the largest category, is the smallest (5). The groups
  exist; they leave no verifiable trace from outside.
- Reddit entries carry names and stories but NO counts. **A Reddit API app
  would unblock this and make the dataset genuinely refreshable.**
- `r/TravisAndTaylor` excluded as an anti-fan snark board, not a fan community.
  `r/GaylorSwift` included but flagged as reportedly private since Aug 2025.

**Open, not decided here:** (1) the spec (`docs/definition-of-done.md` item 4b)
names Instagram and TikTok; the research brief omits them, and they are a
different shape — creator accounts, not joinable groups. (2) The spec requires
"an owner with a refresh cadence" and nobody owns it. This dataset is accurate
on 2026-08-14 and decays from there.

**Approved by:** pending — Joey (scope: Instagram/TikTok, refresh owner).

## 2026-08-14 — Karen's report path is hers alone, and the watchdog checks provenance

**The incident.** A watchdog email reported that the 2026-08-14 Karen run
"scanned, wrote its report, then died before filing," destroying 830 findings.
That diagnosis was wrong. Verified by `git log` on the report files themselves:

| Report | Added by |
|---|---|
| `2026-08-14-cie-run.md` | `c0477cc9` — photo-enrichment, PR #2088 |
| `2026-08-13-cie-run.md` | `5a4266b8` — rumor-desk, PR #2064 |
| `2026-08-12-cie-run.md` | `87692e81` — depth-audit, PR #2028 |

None of them is a Karen PR. **Karen's last actual run was PR #1850 on
2026-08-09** — she has been dark for five days. Other content-authoring agents
run `run.mjs scan` as a self-check and their PRs commit the report into the
path Karen owns, so the file keeps looking fresh while nothing runs.

Nothing was destroyed on 2026-08-14, because nothing was ever filed: that
report is a byproduct of a photo PR. The 2026-08-12 report's own verdict reads
`status=dry-run filed=25` — an agent running without `--create`, not a crash.

**Decision 1 — `docs/audits/engine/<date>-cie-run.md` is Karen-exclusive.**
A bare `scan` writes its report to a git-ignored scratch path instead. Other
agents keep their self-check; they lose the ability to clobber Karen's
evidence. Alternative rejected: asking each content runner not to commit the
file — that relies on every future runner remembering, and the failure is
silent when one forgets.

**Decision 2 — the report carries its own provenance, and the watchdog reads
it.** The engine stamps which command produced a report. The watchdog stops
inferring health from "newest file by name contains a marker," which cannot
distinguish Karen's output from an unrelated agent's. Alternative rejected:
checking the adding commit's PR title — works, but is archaeology the watchdog
should not have to do.

**Decision 3 — the real alarm is "Karen has not run," not "the last report
looks odd."** The watchdog gains a staleness check on Karen's own runs. This is
the check whose absence let a five-day outage pass unnoticed; the existing
freshness check was satisfied by other agents' files the entire time.

**Not fixable in this repo, and not fixed by this entry:** whether Karen's
cloud routine is enabled at all. She is a Wyatt-account routine
(`docs/agents/runners.md`), not an Actions workflow, so her trigger is not
visible from here — `CronList` only sees the current session. **Someone with
access to the routine dashboard must confirm she is live.** Every fix here
makes the next outage visible within a day; none of them restarts her.

Also noted: `docs/agents/runners.md` contradicts itself on cadence — :387 says
nightly `0 9 * * *`, :365 says a 2026-07-25 override to weekly `0 9 * * 0` is
still in force. The PR gap since Aug 9 (a Sunday) is consistent with weekly.
Resolved in the doc as part of this work; if weekly is wrong, the fix is a
trigger change, not a doc change.

Decided by: Claude, on Joey's instruction ("fix the mechanics of the system").

---

## 2026-08-13 — Era reader rework: bottom nav, one global filter, timeline doorways

Five decisions, all Joey's, taken on the consolidated team review of the "Time
Machine Mockups" artifact. Recorded before implementation per Workflow rule 6.
Implementation plan: `PLAN.md`; branch `feature/era-reader-rework`.

**Decision 1 — mobile navigation moves to a bottom tab bar. This overrides a
prior CTO-side rejection, deliberately.** `docs/specs/2026-08-13-landing-page-
brief.md` §3.2 and D3 record that a bottom-edge control was tested on-device and
rejected for colliding with mobile browser chrome and the home indicator, and
that it could return only "via a device-tested prototype and Wyatt's explicit
approval." Joey, as CEO, has now asked for it directly and unambiguously ("we
absolutely want mobile to have the navigation you show on the bottom"), on the
grounds that it clears up the top bar. That is a product call he is entitled to
make, and it is taken. **Wyatt has not signed off and is to be notified on the
PR** — per Workflow rule 5 this disagreement is surfaced, not settled quietly.
The three known collisions are treated as build requirements, not as things to
discover later: safe-area insets for browser chrome and the home indicator, and
hiding the bar while a text input is focused so Mood's keyboard clears it. The
FeedbackButton floats above the bar and gains a dismiss (below). If a collision
survives on a real device, the plan says stop and report rather than ship
around it. Alternative rejected: keep the sticky top rail (status quo, D3).

**Decision 2 — the Spotify era player is removed.** "Play the era"
(`EraMedia.tsx`, a click-to-load Spotify album embed) is deleted, and Track
guide takes its slot, its full width and its play affordance. Joey's reasoning:
"people don't want to listen to Spotify on our app — they can open a new tab
for that," and the track guide should be the single focal point between the
lyric and the filter, with song videos playable inside it. Consequence: the era
page has no first-party music playback at all; this is intended. Alternative
rejected: keep both, with the player demoted.

**Decision 3 — one global filter replaces the per-era filters.** Today each
`EraSection` owns its own `activeTags`/`videosOnly` React state, so the filter
resets every time you scroll into a new era. It becomes a single set in the
store, rendered once as a sticky bar, applying to every era at once and
persisting as you move between them. Changing it must leave you in the era you
were already in. The taxonomy is fixed at **six**: Music, Fashion, Tour,
Relationship, Lore, Videos. Joey explicitly scrapped the "Threads gets its own
filter" idea from his own brief; thread and egg doorway cards are instead
categorised under the same six. Alternative rejected: an eight-chip two-axis
row (topics + kinds), and a five-chip topics-only row that would have dropped
the Videos filter that ships today.

**Decision 4 — a synthetic anchor date may position a card but may never be
displayed.** Threads and eggs often have no date, and the era timeline is
strictly chronological. Undated items therefore get a resolved anchor —
borrowed from a related moment, else a related song's release, else the era
midpoint — used solely as a sort key. `displayDate` is null unless the date is
genuinely authored. Joey offered "you are welcome to assign a fake date to it";
this decision accepts the sort-key half and refuses the display half, because
the site's standing honesty contract is that nothing is ever labelled with a
date it does not have. This is not a new rule: `undatedAnchorDate()` already
feeds the scrubber an invisible anchor while the card renders "Date unknown".

**Decision 5 — Clownbot keeps a top-level tab, so the nav is sized for six.**
Bottom nav is four tabs today (Eras, Threads, Mood, Clownbot) and six at full
growth once Marketplace and Community exist. This reverses the mockup's
proposal to fold Clownbot into the feed and drop its pill. Known cost, accepted
with the decision: six labelled tabs do not fit a 390px phone — the bar is
built to degrade to icon-only at five and six rather than break, and is tested
with 4, 5 and 6 entries. Alternative rejected: three tabs now / five later,
with Clownbot reachable only from an in-feed theory board and the footer.

---

## 2026-08-13 — The video plays from the top of a detail page, and a card never shows a video frame it cannot play

Two follow-ups to the one-video-treatment decision below, both closing the same
gap from opposite ends: **a still of a video is not a photograph**, and the app
had been treating it as one.

**Decision 1 — a deferring card's video frame is suppressed, like an owner's.**
The #2057 de-dupe gives a video to exactly one card (the first in feed order),
and that stands. But the *other* card kept a frame of that video as its photo,
with no play control, because #2080's suppression only ever compared a card's
photo against the video that card PLAYS — and a deferring card plays none. So
`feedCardImageHidden` (`video-affordance.ts`) now answers both cases, comparing
against every video the era can play (`eraKnownVideoIds`), not just the card's
own — and it takes no `ownsVideo` argument, because the answer is the same on
both sides of the de-dupe (it replaces `cardImageDuplicatesVideo`, which is
gone). Ownership decides what REPLACES the photo — a poster, or nothing — which
is the tier question. Where suppression leaves a card with no picture, the tier
is re-scored without one (`assignFeedTiers(items, imageSuppressedIds)`) rather
than keeping an image silhouette it can no longer fill; `significance` still
outranks that, as it outranks the score.

Deliberately scoped to cards that CARRY footage. 20 moments hold a still of an
era video without carrying the video (a piece about the "22" video illustrated
with a shot from it); they promise no player, and the frame is their only
picture, so suppressing them would delete imagery rather than duplication.

**Decision 2 — a detail hero that is a frame of the moment's own video becomes
the player.** On 10 of the 16 video-carrying moments (8 with no other photo at
all) the ~42vh hero was a still of the very video embedded a screen below —
Photo Enrichment sourced frames as photos precisely because those moments ARE
the video. `heroVideoFor` promotes the video into the hero slot and
`detailVideoFor` yields the body slot to it, so the two are exclusive by
construction rather than by a component remembering to check. A video hero
PLAYS; the lightbox stays for photographs, and the promoted frame leaves the
photo viewer with it. Pages whose hero is a genuinely different photo are
untouched: hero photo, body video, no duplication existed there.

Two carve-outs, both found in review:

- **A sub-confirmed `confidence` outranks the promotion.** #2051 made it
  non-negotiable that the reader meets "Rumor — unconfirmed" *before* the media.
  The body slot sits under that banner; the hero sits above it. So on a rumored
  moment the video stays in the body and the banner still leads. No vault item
  carries both `video` and `confidence` today — which is exactly why the rule
  belongs in code rather than in the corpus.
- **Other frames of the same video leave the body too.** Dropping the hero's own
  `ImageRef` by identity was not enough: "'Elizabeth Taylor' goes to radio"
  carries `maxres3` (promoted) *and* `maxres2`, so the second was woven back into
  the article under a player of the very footage it is a still of.
  `imageDuplicatesPageVideo` matches on the id in the path — the same reason
  #2080 does — and applies whether the video sits in the hero or the body. It
  removes 2 images corpus-wide, both `archival` frames; photographs are
  untouched.

**Sizing:** a 16:9 player cannot honour a fixed 42vh band at both ends —
full-bleed it is 219px tall at 390px and ~850px on a desktop. The player is
aspect-driven with its width capped at `42vh*16/9`, so it fills the column on a
phone and lands at exactly 42vh on a desktop, keeping the page rhythm identical
to a photo page. The article's `-mt-10` overlap is dropped over a player, where
it would crop the frame and sit on the controls.

**Why:** Joey, on the detail pages — "it looks horrible… the site would feel
much more natural if you played the video from the top" — and, on the era feed,
the tloas card "'Elizabeth Taylor' goes to radio", a hero-sized still of the
Elizabeth Taylor music video that does nothing when tapped. A big video-looking
frame you cannot play is worse than the duplication #2080 removed: it promises a
player that does not exist.

**Alternatives considered:** (a) break the #2057 de-dupe so both cards play the
video — reintroduces the exact duplication #2057 fixed; (b) hunt for substitute
photographs for the 8 moments with no alternative — invents a sourcing project
to avoid showing the thing the page is about; (c) suppress every video frame
everywhere, including on the 20 moments that carry no footage — strips real
imagery from cards that were never promising a player; (d) letterbox the player
inside a rigid 42vh band — dead bars at both ends on a phone, where the player
is already shorter than the slot.

**Cost:** none at runtime. Still no iframe in prerendered HTML — the hero renders
`VideoPoster` (a plain `<img>`) and mounts youtube-nocookie only on a real
click, and the player is torn down when the sheet closes.

**Approved by:** Joey (product/UX, 2026-08-13). Implemented in #2081.

---

## 2026-08-13 — Clownbot rebuild — build B ships, in Joey's layout

Seven decisions from the re-spec on PR #1961 (`docs/proposals/2026-08-11-clownbot.md`):

**J1 — Build B, not a refit of build A.** Decided by Joey. The re-spec supersedes the shipped-but-gated build. Rationale: Joey's 2026-08-11 ruling, "get rid of all the old chatbot clown stuff. The items related to threads remain and will actually be inputs for the bot." Build A's safety module, red-team battery corpus, ledger derivation, lore dataset and name registry are ported forward; the rest is shelved to `docs/proposals/2026-08-13-clownbot-shelved-content.md` and deleted.

**J2 — The "current theories" column is derived from the existing corpus.** Decided by Joey. No new content authoring and no scoring engine. Joey: "reuse material we have for now… Long-term we need this to be auto-populated by an engine but that's phase 2 of the clownbot." Phase 2 is explicitly out of scope.

**J3 — Live on merge, gated on a red-team pass.** Decided by Joey, choosing this over shipping dark behind the kill switch. Consequence: the red-team battery becomes a REQUIRED CI check in the `build` job, because a posture that depends on a human remembering to run a script is not a gate.

**J4 — Delulu indicator only; Evidence and Confidence meters dropped.** Decided by Claude under discretion Joey granted. Source cards carry groundedness; three dials restate what the cards already show and fight the chat-box layout.

**J5 — The live-key red-team battery must pass once before merge.** Decided by Joey, 2026-08-13, after it emerged that the CI battery can only hold 30 of 53 attack cases deterministically; the remaining 23 attacks and all 21 Tier B probes are gate-invisible by design and need a real model to exercise. Build A's second-tier semantic output classifier (`clownbot-output-classifier.ts`) was NOT carried forward into build B, so runtime output screening is deterministic-only; the compensating defences are the index-build-time blocklist pre-filter, retrieval-only grounding (the model is handed corpus items and may not invent entities), the output gate's citation validation, and the model's own `offLimits` self-report. Joey chose the one-time live-key gate over porting the classifier forward, which would have doubled per-turn model cost. Porting the classifier remains available to Wyatt if he wants runtime rather than review-time coverage.

**J6 — Merge authorization granted for this work.** Decided by Joey, 2026-08-13, late session. `CLAUDE.md` § Decision authority normally reserves merging to `main` for a founder; Joey explicitly authorised this session to merge the Clownbot rebuild once CI is green, the J5 live-key battery has passed, and the Codex review is complete. This authorisation is scoped to THIS workstream only and does not generalise to other branches or future sessions — the standing rule in `CLAUDE.md` is otherwise unchanged.

**J7 — Codex review is capped at two rounds.** Decided by Joey, 2026-08-13, late session. Workflow rule 3 requires every Codex finding to be fixed before work is declared done; J7 bounds how many review cycles that may take. Reconciliation: at most two review rounds run; everything actionable from both rounds is fixed; anything still outstanding after round two is written into the PR body as a named open finding rather than triggering a third round. Unresolved findings are surfaced, never silently dropped, and they do not block the merge.

**Risk basis for J3 and J6:** Joey's standing instruction for this session was to finish and merge tonight, accepting that a rough or partly-working feature could go live, on the explicit basis that the site currently has zero daily users. If the user count changes, the reasoning behind both J3 (live on merge) and J6 (merge authorization) should be revisited.

**Cost model:** the model call is in the request path but capped and gated, reusing the Mood Chat route pattern — the precedent the re-spec ratifies. Rate limit per IP, a per-instance daily compose cap, a kill switch, and a deterministic zero-model fallback composer so the feature still works when over cap or when the model is down. Both prefill columns and every chip resolve with ZERO model calls.

**Supersedes:** `docs/definition-of-done.md` item 7's now-removed constraint ruling out a request-path model call, which was stale as of this decision.

**Still PENDING on Wyatt (architecture/cost), not decided here:** (1) model tier — Sonnet-class as Mood uses, or Haiku; (2) the cap numbers, proposed at 200 composes/day/instance; (3) ratifying reuse of the Mood route pattern; (4) sign-off on this entry.

**Approved by:** Joey (product call, 2026-08-13). Awaiting Wyatt (architecture/cost sign-off).

---

## 2026-08-13 — One video treatment in the era feed (ends the #2051 → #2055 → #2063 iteration)

**Decision:** every playable video in the era feed renders **the same way**,
regardless of whether the card is a video record or a story moment carrying
footage: a full-width 16:9 poster of the video's own YouTube thumbnail with one
large centered accent play glyph, inside the card. There is one implementation —
`VideoPoster`, exported from `components/longlive/MomentVideo.tsx` — and every
surface renders through it. Two supporting rules fall out of it and are part of
the decision:

1. **A card that plays a video is at least `media` tier** (`withInlineVideoTiers`
   in `feed-tiers.ts`). The `chip` tier is a ~56px dense row and the `text` tier
   is the no-photo breather; a full-width poster on either destroys the
   silhouette that IS that tier — and the claim it makes is wrong anyway, since
   a moment with watchable footage is not a slight item. It is a floor, never a
   cap: `hero` stays `hero`.
2. **A card's own photo is suppressed when it is a frame of the video it plays**
   (`cardImageDuplicatesVideo` in `video-affordance.ts` — superseded 2026-08-13
   by `feedCardImageHidden`, see the entry above). 8 of the 16 moments
   carrying `video` have an `i.ytimg.com/vi/<same id>/…` primary image: two are
   the byte-identical `hqdefault.jpg` url the poster requests, two more are
   `maxresdefault.jpg` (the same frame at another resolution), and four are
   other frames of the same video. Rendering both prints the same footage twice
   inside one card. A photo from anywhere else (album art, a press shot) is a
   different picture and is kept.

**Why:** Joey reviewed #2063 on his phone and rejected it. #2051 established
that a moment carrying footage looked identical to one that didn't; #2055 fixed
that with a text pill that rendered *outside* the card border and read as "no
video here"; #2063 moved it inside as a compact 96px thumbnail row. Each was a
new, different way of saying "this plays". His point is that the reader should
never have to learn a second vocabulary: the video-record cards (he pointed at
the Colbert interview card) already say it with a big poster and a play button,
and that is what every playable card should say. Reusing the component rather
than copying the look is what stops the two drifting apart a fourth time.

**Alternatives considered:** (a) keep the compact row for story moments and the
big poster for records — that is precisely the two-vocabulary state being
rejected; (b) render the poster *and* the moment's own photo everywhere — the
literal reading of "text as today, then the poster", but on Joey's own four
flagged cards it prints the same frame twice, reproducing in the feed the
duplication he separately complained about on detail pages; (c) let the poster
render inside `chip`/`text` unchanged — a 197px poster hanging off a 56px row
reads as a broken card, not as an editorial tier.

**Cost:** none at runtime. No new network calls, no iframes in prerendered HTML
— the poster is still a plain `<img>` and YouTube's player loads only on a real
click (the #1935 click-to-load posture).

**Approved by:** Joey (product/UX call, 2026-08-13, from his phone review of
#2063). Implemented in #2080.

---

## 2026-08-13 — Playable-first timeline: visible video cards always play (supersedes today's fan-re-uploads-are-citations entry)

**Decision:** if a video card is visible, it plays. A video record with no
verified embed is **hidden** from every reader-facing surface (era feed cards,
the Videos rail, the Videos filter, search) rather than rendered as a metadata
card, a link-out, or an "Not available to watch here" state. Hidden, not
deleted: the researched record keeps its summary, symbolism, eggs and citations
in `supabase/seed/videos/**`, and re-adding a verified upload brings the card
back with no code change. Enforced in one place — `videosForEra()` in
`apps/web/lib/longlive/videos.ts` — so no surface can opt out by forgetting.

**Why, in Joey's words (2026-08-13, verbatim):** *"I'm reversing my decision
about the fan re-uploads. I thought you were talking about re-uploads that were
duplicates of already existing content. I don't want anything on the timeline
that can't be played. It just doesn't make sense to show a piece of content
that a user can't view. So let's fix that. Reverse my decision and get all
pieces of content viewable, and anything that doesn't have a video either
deleted or hidden until the content is available. I'm looking for a simple fix
here, not a big in-depth rebuild."* Note his stated reason for reversing: he
had understood the earlier question as being about re-uploads that **duplicate
content we already have**, not about records whose only copy is a re-upload.

**What this REVERSES from the superseded entry:**

- The blanket ban on fan re-uploads as *presentation*. Presentation is now
  governed by playability plus honest attribution, not by channel class alone.
- PR #2055's `NoEmbedFallback` "Not available to watch here" card state, and
  the link-out affordance behind it (`watchAffordance` / `displayHost`). Both
  are deleted — they were built to satisfy "every card either plays or says why
  it can't", which this decision replaces with "every card plays".

**What SURVIVES the reversal, unchanged (scope guard):**

- **Sourcing-gate independence (#2036 / PR #2041):** a fan re-upload still
  counts *zero* toward source independence. This decision is about
  presentation, never about evidentiary weight.
- **The Videos-surface Taylor-on-screen rule (#2042):** if she is not the
  person on screen, it is a timeline moment, not a Videos-rail record. The
  Time Person of the Year TODAY reveal stays banned by video id.
- **`officialUrl` still means official.** A fan archive may never be an
  `officialUrl`. Where a fan upload is ever used as an embed, it must ride the
  `media` oEmbed path with attribution naming the real channel and labelling it
  a fan upload (the shape `folklore: the long pond studio sessions` already
  uses for its official-trailer embed).

**How it landed, in practice:** the reversal turned out to need *no* fan
uploads at all. All 19 unplayable records were audited; 11 were official music
videos that had simply shipped with `officialUrl: null`, and every one of them
has a real upload on Taylor's own YouTube channel (each oEmbed-verified
2026-08-13, `author_name` "Taylor Swift"). Those 11 now embed first-party. The
remaining 8 are the tour films, documentaries and the theatrical release party,
whose works exist only behind Netflix / Disney+ / Apple Music / DVD — no
official upload of the work exists to embed, so they hide. Each is annotated in
its seed file with why.

**Alternatives considered:** embedding official *trailers* for the 8 hidden
films (the shipped `folklore: the long pond studio sessions` precedent) — not
done here, because a trailer is not the work and the ask was explicitly a
simple fix; it is a data-only change if Joey wants those cards back. Deleting
the 8 records outright (Joey allowed "deleted or hidden") — rejected because
the repo rule is never to discard sourced work, and hiding is reversible.

**Who approved:** Joey, 2026-08-13, verbatim above.

## 2026-08-13 — Fan re-uploads are citations, never presentation (SUPERSEDED same day — see "Playable-first timeline" above) (decided by Joey)

**Decision:** a fan/archive re-upload of a video may be *cited* as a source on a
moment (a footnote link with the channel named honestly, e.g. "YouTube —
lionheart33026 (fan archive)"), but is never *presented* as media: no top-slot
placement on a detail page, no play badge, no inline embed, no `officialUrl`,
no Videos-rail entry. Presented media placement is reserved for official
first-party uploads. Concretely: when a moment's only video source is a fan
re-upload, the link stays in the citations, and the card/detail render as
non-video content.

**Why:** three rules landed this week now form one principle, and this entry
names it so future sessions stop re-deciding it piecemeal — (1) the Videos
surface is official-uploads-only (`officialUrl` rule; #2042 tightened it to
Taylor-on-screen-only); (2) a fan re-upload counts zero toward source
independence (#2036 / PR #2041 — footage is evidence, not reporting); (3) the
#2050/#2051 playback build deliberately DROPPED its lone-YouTube-citation
promotion after finding 6 of 29 affected moments cite fan re-uploads — that
drop is ratified here. Presenting a fan re-upload gives our imprimatur to a
link that can vanish on takedown and implies a provenance we haven't verified.

**Alternatives considered:** promoting any lone YouTube citation to the top of
a detail page regardless of channel (built, then dropped in the #2050/#2051
work); a per-case reliability threshold (rejected as unenforceable drift —
the official/fan line is checkable by machine).

**Who approved:** Joey, 2026-08-13, in chat: presented as "keep it as shipped —
fan re-uploads stay as footnote citations; only official uploads get top
billing," answered "I agree with your take. make that a decision."

## 2026-08-13 - [entry removed 2026-08-15; retained in the offline retention archive]

## 2026-08-12 — The Taylor-photo standard: the feed leads with photographs of Taylor, and an empty calendar stays empty (supersedes the 2026-08-11 image-posture ladder)

**Decision:** two reversals of yesterday's social programming, both driven by
issue #2031.

*(1) Media.* The four-rung ladder set on 2026-08-11 — site screenshot first,
designed card second, vetted real photo third, era tile as a declared last
resort — is **replaced** by a three-rung one: (1) a real credited photograph
of Taylor (`mediaKind: "photo"`), the default for every post; (2) a committed
`/social/library/` screenshot (`mediaKind: "site-screen"`), only when the
post's subject *is* a product surface, and on Instagram only as a later
carousel slide behind a photo tile; (3) text-only, X exclusively. **Era tiles
and designed cards leave the feed entirely** — not demoted, removed.
`render-card.mjs` and `capture-screens.mjs` stay in the tree; re-admitting
cards to the feed is a founder call, not a drafter's. The 2026-08-11 entry's
**rights bars survive intact** (credit always, no AI-generated images, no
watermarks, no fan edits without permission, takedown on request) — only its
ordering is overturned. Written out in full in `docs/marketing/social-strategy.md`
§2; enforced by PR #2043. Image sourcing is governed by the third-party image policy entry dated 2026-08-15.

*(2) The drafting fallback.* When `social/calendar.md` has no entry for a
slot, Growth **no longer improvises one from the heartbeat pillars.** The slot
stays empty, the gap is named at the top of the run's PR body, and a
`desk-coordination` issue records the dates. One exception: a real, dated,
sourced on-this-day match in the Vault for that exact day.

**Why:** Joey, looking at the live profile: *"We are a Taylor Swift fan site
whose social media has no pictures of Taylor Swift."* All 10 August Instagram
posts shipped on `/eras/*.png`. The 2026-08-11 ladder is why — it made the
Taylor-free option both the documented default and the cheapest one to
execute, so an agent under time pressure took it every single time, exactly as
written. The 2026-08-06 decision had already demoted era tiles once and the
demotion did not hold; a rung that stays on the ladder gets climbed. Removing
the rungs is the only version of this decision that has ever survived contact
with a runner.

The fallback reversal is the same failure viewed from upstream. The pillar
fallback was designed as resilience — never miss a slot — but a drafter with
no plan and a mandate to fill produces the formula it can generate fastest:
12 of 14 captions opened "did you know", on a generic tile. Silence costs one
empty slot; filler costs the account's credibility with the fans it is trying
to reach, and buries the signal that Tree's weekly routine was never created.
A fan account posting nothing is better than posting slop.

**Alternatives considered:** (a) *Keep era tiles as a hard-justified escape
hatch* — rejected; that is verbatim what 2026-08-11 already tried, and the
justification field was filled in every time it was needed. (b) *Keep designed
cards for text-forward posts only* — genuinely arguable, and the reason the
script survives, but a typography card is still not a picture of Taylor and
the feed cannot afford a second Taylor-free rung while the grid is being
rebuilt; revisit once the grid reads right. (c) *Let the fallback draft but
mark items `needsReview`* — rejected: nothing consumes such a flag before
`scheduledAt`, so it would have posted anyway. (d) *Have Tree backfill on
demand instead of failing loud* — rejected as the cause masquerading as the
cure; Tree's routine not existing is the actual defect, and a fallback that
papers over it is why nobody noticed for a week.

**Approved by:** Joey (verbal direction on the incident, 2026-08-12)

---

---

## 2026-08-12 — The Videos rail is Taylor on screen only (supersedes the appearance-family wording below)

**Decision:** an appearance record requires **Taylor herself as the on-screen
participant**. A broadcast that announces something about her does not qualify,
however big the news. One record was removed on this line: the *Time* Person of
the Year reveal on TODAY (`time-person-of-the-year-today-2023`), which is
Time's editor-in-chief making the announcement. The other 18 appearances on the
rail were audited one by one and all pass — she is the person on screen in each.

**Why:** the entry below left this open. Its reviewer read the record as
mislabelled, the implementing session widened the family definition to "an era
moment" instead of deleting it, and the entry closed by naming the escape
hatch: "if Joey or Wyatt disagrees, the fix is one deleted record". Joey
disagreed — **"it should only be Taylor."** So the fix is the one deleted
record, exactly as scoped. The wider wording is withdrawn wherever it was
written.

**Why the honor is not lost:** removing a record from the Videos rail never
deletes the underlying history. The Person of the Year moment stays in
`supabase/seed/content/midnights.mjs` with all seven of its citations,
including the same TODAY upload as a source link. The rail is a place to watch
her, not the archive of what happened to her.

**Alternatives considered:**
- *Keep the record and keep the wider definition.* Rejected by the owner. A
  rail a fan opens to see Taylor should not open on someone else talking.
- *Ban it by slug only.* Rejected — the candidates ledger still lists that
  upload as verified, so a later integration pass could re-add it under a fresh
  slug and pass the test. The regression bans the **video id** under any slug
  and any era, and the ledger entry is marked
  `videosSurface: 'banned:not-taylor-on-screen'`.
- *Also drop the GMA red-carpet record, as another news-branded upload.*
  Rejected — the rule is about who is on screen, not who owns the channel. She
  walks that carpet; GMA filmed her doing it. Flagged in review as the closest
  remaining call, and left for the owner rather than decided quietly.

**Approved by:** Joey (founder) — the rule itself, in his words. Implementation
and the record-by-record audit: the 2026-08-12 review session.

---

## 2026-08-12 — Source independence is outlet identity; video platforms are evidence, never outlets (#2036)

**Decision:** `independentOutlets()` (`scripts/lib/sourcing-gate.mjs`) stops
counting URL hostnames and counts **outlet identities**:

1. **Video/UGC platform links (YouTube, youtu.be, Vimeo, Dailymotion, Twitch)
   count ZERO toward independence, always** — including official-channel
   uploads. A video is *evidence* that an event happened; it is not an outlet
   reporting on it. An official upload is the subject's own primary source; a
   fan re-upload is nobody's; unknown provenance is classified like a fan
   upload (fail closed). Video links remain valid citations and still satisfy
   the one-source minimum — they just can't lift a `relationship`/`business`
   claim over the two-outlet bar.
2. **Press outlets are identified by registrable domain** (with a small
   ccSLD table so `bbc.co.uk` ≠ `co.uk`), so `music.example.com` and
   `www.example.com` are one outlet. Strictly stricter than exact-host.
3. **An unparseable URL, an IP-literal host, or a trailing-dot FQDN dodge
   counts zero** — previously `hostOf()` returned its garbage input on parse
   failure, so a typo'd URL counted as a full outlet; hosts are normalized
   (lowercase, trailing dot stripped) BEFORE any list check so `youtube.com.`
   cannot re-open the hole.
4. **The subject's own web properties (taylorswift.com, taylornation.com)
   count zero toward independence** — usable citations, never independent
   corroboration of a claim about their owner.

**Why:** issue #2036 — host-keying let any youtube.com link, including an
anonymous fan re-upload, count as one full independent outlet, and two fan
re-uploads as two. Two records were promoted over the two-outlet bar on
exactly that on 2026-08-12, the same day the discovery lane (#2034) started
feeding YouTube URLs into content at volume. Measured against the whole
corpus: 168 `relationship`/`business` moments, 12 lose exactly the phantom
YouTube "outlet", **zero fall below the bar** — the stricter rule delists
nothing, because #2035 already re-sourced the two riders to real press.

**Alternatives considered:**
- *Count an official-channel upload as an outlet identified by channel.*
  Rejected: official uploads are the subject's own account of the event —
  self-published primary sources. Counting them would let "Taylor's channel +
  one outlet" satisfy a bar that exists to require *independent* corroboration.
- *Only demote fan re-uploads, keep official as outlets.* Rejected for the
  same reason, plus provenance is only knowable from `source_type`, which
  most citations lack — the common case would silently decide the rule.
- *Demote `source_type: official/primary` on EVERY host, not just video
  platforms.* Rejected by measurement: the type marks institutions of record
  (grammy.com, nyc.gov) as often as the subject's own properties, and the
  blanket rule delists 3 records that deserve to pass (the awarding body IS
  independent of the subject). The narrow subject-owned-host list implements
  the defensible half mechanically.
- *Full public-suffix list dependency for registrable domains.* Rejected:
  a new dependency for a gate script; the small table fails in the strict
  direction (an unlisted ccSLD collapses further, counting fewer, never more).

**Codex adversarial round (same day):** confirmed the YouTube/trailing-dot/IP
fixes and found the remaining fail-open surface — adopted: mirrors, caches,
aggregators and shorteners (archive.org, archive.today, google.com, bit.ly…)
and self-publishing platforms (medium, substack, blogspot, wordpress) count
zero; non-http(s) schemes, credentialed URLs, single-label hosts,
reserved/special-use names and punycode (xn--) hosts classify unusable; a
small OUTLET_ALIASES table collapses an outlet's own shortener/international
domain (nyti.ms→nytimes.com, bbc.co.uk→bbc.com); and the one-source minimum
now requires at least one USABLE citation (measured free: 0 records ride on
only-unusable citations). Re-measured after all of it: 13 records change
count, still zero fall below the bar.

**Left open, explicitly for Wyatt:** Codex's structural recommendation is a
default-deny **approved-outlet registry** (only registered outlets count,
with canonical aliases) instead of these grow-as-needed denylists — stronger
against unknown-domain gaming (any two real-but-irrelevant domains still
count 2 today), but it makes every new outlet a code change. Also left open:
wire-syndication collapse and category-gaming (a business claim filed under
`music` skips the two-outlet bar) — both pre-existing, neither mechanical.

**Approved:** implemented at Joey's direction (free rein on design);
**sourcing/threshold semantics are Wyatt's call — flagged for his sign-off in
the PR.**

---

## 2026-08-12 — Auto-merge allowlist gains `social/posted/` + `social/failed/`; the poster fails closed on a stale ledger

**Decision:** the social-poster state machinery changes, after the
2026-08-11/12 Instagram triple-post (issue #2031):

1. `.github/content-automerge-allowlist.txt` gains `social/posted/` and
   `social/failed/`. The poster's queue-state PRs (renames of queue items into
   those directories, recording "this already posted / permanently failed")
   auto-merge again the moment `build` is green, as the poster's design has
   always assumed.
2. **The grant is append-only.** The enable job declines to a human any PR
   that deletes, rewrites, or renames-away a record under those paths — the
   ledger is the input to every duplicate defense, so auto-merge may only ever
   ADD to it (review hardening on the fix PR).
3. `social-poster.yml` refuses to post — loudly, red run — while any
   `social-poster/state-*` PR is still open, because the `social/posted/`
   ledger the dedupe checks read from main is then known-stale. Fail closed.
   Honest cost accounting: in the normal case this is one skipped 30-minute
   slot (state PRs auto-merge in minutes); a SUSTAINED strand — including one
   caused by `CONTENT_AUTOMERGE_FREEZE`, a `hold` label, or a red `build` on a
   state PR — halts all posting until a human merges the stuck PR. That is
   deliberate: a halted account recovers; live IG duplicates cannot even be
   deleted via the API. Known secondary effect: items that cross 48h overdue
   during a long halt are retired to `social/failed/` by the staleness sweep
   and need requeueing (recoverable; noted in issue #2040).
4. `SOCIAL_FREEZE` is evaluated first in the workflow, so frozen runs are
   green no-ops (not false watchdog alarms), and the enable job now runs on
   `!cancelled()` so a failed check-drafts/guard-code can no longer skip the
   disarm and let a stale auto-merge arm ride through — plus removed-file
   handling so renames reported as removed+added can't 404 the draft gate.
5. **The poster fails closed on its own ledger read, not just in the
   workflow.** `post-queue.mjs`'s `readJsonDir` swallowed *every* `readdir`
   error and returned `[]`. For `social/queue/` that is harmless (nothing to
   post); for `social/posted/` it made "I cannot read the ledger" identical to
   "nothing has ever been posted" — so a run with an absent or unreadable
   ledger sailed straight past `findPostedDuplicate` and reposted live items.
   That is the incident's own shape (a dedupe source that is unreachable at
   check time, failing open), sitting one layer below the guard in point 3 and
   surviving it: the workflow guard only knows about *open state PRs*, and is
   blind to a ledger that is simply not there. The posted read is now
   `{ required: true }` and throws; `main()` is invoked bare, so the run exits
   non-zero and RED (#1888's loud-failure contract) with nothing posted. An
   empty-but-present ledger stays legal — that is a real cold-start state, not
   a fault. Regression cases in `post-queue.test.ts` construct each broken
   state (missing dir, non-directory, truncated JSON) and assert refusal, with
   two controls proving normal posting and normal dedupe still work.

**Why:** the poster records posting state via an auto-merging PR, but the
allowlist only ever listed `social/queue/`. Before PR #1900 that mismatch was
masked — the poster's own `gh pr merge --auto` arm survived the "declined"
verdict and merged the state PR anyway. #1900 (correctly, as a downgrade
guard) made every non-enabled verdict actively disarm auto-merge, so from
2026-08-11 19:28Z every success-recording state PR stranded open (#1951,
#1952, #1963, #2011), `main` kept showing posted items as queued, and each
30–90-minute run re-posted them: three identical Instagram + Facebook posts
overnight, and a live tweet main still recorded as "retrying". The repo
preferentially forgot successes (rename into `posted/` — declined) and
remembered failures (retry edits inside `queue/` — allowed): the exact
inversion that manufactures duplicates.

**Merge authority rationale (this widens the allowlist, Wyatt's call):** these
two paths are machine-written bookkeeping about actions ALREADY taken on the
live accounts — no content decision rides on them. The content gate remains
upstream on `social/queue/` (check-drafts + validate:social in `build`).
Residual risk is a bot rewriting its own posting ledger — a ledger it already
owns and writes today; the failure mode of NOT allowlisting them is the one
that actually burned us. Approval = a founder merging the PR that carries this
entry (the allowlist is `.github/**`, so it can never auto-merge itself).

**Alternatives considered:**
- *Revert #1900's disarm-on-decline.* Rejected — the disarm is a real
  downgrade guard (a later bad commit must not ride an earlier arm); the
  allowlist being incomplete was the defect.
- *Have the poster push state directly to `main`.* Rejected — `main` is
  branch-protected on purpose, and bots must not push to it.
- *Stop persisting state via PR entirely (dedicated unprotected state branch,
  or querying the platform APIs as the source of truth).* The structurally
  stronger design — the ledger write would no longer depend on a merge gate at
  all — but it changes every read path (`post-queue.mjs`, `check-drafts.mjs`
  recent-history rules, the audit tooling) and is not a same-day fix. Filed as
  a follow-up ticket (see issue #2031's thread); the fail-closed guard above
  caps the blast radius of any future strand to one missed slot meanwhile.

**Approved by:** pending founder merge (Wyatt — merge authority; Joey set
`SOCIAL_FREEZE=true` and is holding it until this lands).

---

## 2026-08-12 — `video_work.kind` grows an APPEARANCE family; the era Videos rail gains a filter

**Decision:** `VIDEO_KINDS` gains four values — `interview`, `award_speech`,
`speech`, `press_event` — forming an "appearance" family beside the existing
"works" family (`music_video` … `performance`). The era filter row gains a
**Videos** chip: a second, mutually-exclusive filter axis that shows everything
watchable in the era.

**Why:** PR #2035 researched and oEmbed-verified 31 YouTube appearances and put
them on the era timelines, but only 2 could reach the Videos surface — the enum
described only things Taylor *made*, so a Grammy speech, a Fallon couch and a
red carpet had nowhere honest to sit. Joey's bar for the program is that the
appearances are "live in their appropriate place in the eras, sortable by a
'videos' filter", and the enum was the thing in the way. 19 of the remaining 29
now reach the rail.

**Why four values, not one per venue:** a talk show, a podcast and a radio
sit-down are the same object to a reader (`interview`); a premiere Q&A, a red
carpet and a news-segment reveal are all publicity (`press_event`). `speech`
stays separate from `award_speech` because a 20-minute commencement address and
"thanks, holding a trophy" read as different records. A ten-value long tail
(`talk_show`, `podcast`, `radio`, `red_carpet`, `news_segment`…) would have
been authoring overhead with no reader payoff.

**Alternatives considered:**
- *Stretch `performance` to cover speeches.* Rejected — the rail would promise
  a performance and deliver a podium. Dishonest labelling is the failure mode
  this taxonomy exists to prevent.
- *A separate `appearance` table/surface.* Rejected — same shape, same sourcing
  rules, same rail; a second pipeline to maintain for no user-visible gain.
- *One flat `appearance` kind.* Rejected — the card's only metadata line is the
  kind label, so collapsing it loses the one word that tells a fan what they're
  about to watch.
- *Make Videos a sixth ContentTag.* Rejected — tags belong to moments; a video
  record carries none, so "Fashion + Videos" would be an intersection the data
  cannot honestly produce. Hence a separate, exclusive axis.

**What did NOT change:** the `officialUrl` rule. An appearance ships only when
the upload belongs to the channel that owns the footage (the show, network,
awards body, or the outlet that filmed it). 10 of the 31 appearances therefore
still cannot reach the rail — their only surviving copy is a fan archive, or no
upload exists at all. They remain timeline moments with a source link. A fan
re-upload is never an `officialUrl`, however long it has been alive.

**Migration:** `supabase/migrations/20260812120000_video_work_appearance_kinds.sql`
widens the CHECK constraint. **Applied to production on 2026-08-13** by Wyatt
(applying is a founder/Wyatt action — `db:*` writes to prod). Verified in prod
at the time of application: the migration is recorded as applied; the superseded
`time-person-of-the-year-today-2023` record is gone (0 rows); and the new kinds
are in use across 84 `video_work` rows — `interview` 8, `award_speech` 7,
`press_event` 2, `speech` 1, alongside the pre-existing `performance` 3.

**Codex review (2026-08-12), and one disagreement left open for the founders:**
- *Enum mirrors:* consistent across all five sites. No finding.
- *`NOT VALID` + `VALIDATE CONSTRAINT` for the migration:* **not adopted**, with
  the reasoning written into the migration. That pattern moves a validation scan
  out of the ACCESS EXCLUSIVE window, but `migrate.mjs` sends a file as one
  query, so both statements would sit in the same implicit transaction and hold
  the lock regardless — and a WIDENED predicate is a superset of the old one, so
  no existing row can fail it. Recorded so a future narrowing migration knows it
  *does* need the two-step.
- *Provenance overclaim:* Codex was right that the VMA 2024 record's note
  implied Access Hollywood owns the ceremony footage. It doesn't — MTV does.
  The note now states only the verified fact (a broadcaster's own upload, not a
  fan re-upload), which is what the rule actually requires.
- *Open disagreement — the TODAY Person of the Year record:* Codex reads it as
  mislabelled, because the event is Time's editor making an announcement rather
  than Taylor appearing. Fair. Two defensible fixes: delete the record, or fix
  the definition. **This change fixed the definition** — the card states exactly
  what it is, the footage is something a fan wants, and deleting verified,
  watchable content to protect a one-sentence definition is the worse product
  outcome. The family is now "an era moment as it played out in someone else's
  programming", with general commentary about her explicitly still excluded.
  **If Joey or Wyatt disagrees, the fix is one deleted record**, not a redesign.
  → **SUPERSEDED the same day** (see the entry above): Joey disagreed, the
  record was deleted, and the family definition is back to Taylor herself on
  screen. Codex's reading was the correct one. Left here unedited because the
  reasoning is what made the escape hatch cheap to use.

**Approved by:** proposed by the 2026-08-12 engineering session (ENGINE lane);
**approved by Wyatt (CTO) on 2026-08-13** — schema sign-off given in a Claude
Code session, and the migration is now applied to production (see **Migration**
above for the verification). Joey's read on whether the appearance vocabulary
lands for a fan is separate and not part of this sign-off.

**Related, same day:** the appearance *discovery* lane below finds new
appearances going forward; this entry is what lets them be represented once
found. The two were written by parallel sessions and are complementary — a
discovered talk-show appearance now has a `kind` to land under.

---

## 2026-08-12 — Appearance discovery: YouTube channel RSS, not the Data API

**Decision:** the content engine gains a standing discovery lane that finds new
Taylor appearances on YouTube forever going forward, built on **public channel
RSS** (`https://www.youtube.com/feeds/videos.xml?channel_id=<id>`), and it is
**deterministic with zero LLM calls**.

Shape: a daily GitHub Actions workflow (`appearance-discovery.yml`) polls a
curated, committed channel list (`scripts/appearance-discovery/channels.mjs` —
14 channels, each with a recorded reason it is watched), applies keyword
relevance rules to video **titles**, and files one `intake` issue per new video.
Nothing downstream changes: those issues enter the existing intake door and the
Content Shift authors them under new handling rules in its charter.

**Cost model.** Discovery is **$0 in model spend** — it is `node` reading 14 XML
documents on a GitHub-hosted runner, in the same zero-AI family as
`watchdog.yml` and `unowned-sweep.yml`. There is no per-user or per-request LLM
call, so this adds nothing to runtime cost (the Vault stays static). The
*judging* half — verify, place, author — rides the **existing Content Shift
budget** and its existing ≤2–3 items/run cap; discovery raises queue supply, not
the token ceiling. A per-run cap (default 10 issues) bounds how much work one
day can inject.

**Why not the YouTube Data API:** it needs an API key, which means a new
account, a new service, and a new secret — all of which are founder-approval
items under CLAUDE.md, and a quota to manage besides. RSS is keyless,
unauthenticated, needs no secret beyond the built-in `GITHUB_TOKEN`, and gives
us the ~15 most recent uploads per channel, which is everything a daily poll
needs. Revisit only if we ever need search across all of YouTube (finding
appearances on channels *not* on the list), which the Data API can do and RSS
cannot. That is the known, accepted limitation: this design sees only curated
channels, and hand-filed intake remains the door for everything else.

**Why zero LLM in detection:** reading XML and matching a title is mechanical,
and rule 8 of CLAUDE.md says codify mechanical work rather than re-executing it
token-by-token. Spending a session's context to re-read fifteen feeds daily
would be the most expensive possible way to do a `grep`.

**Dedupe is stateless, by decision, against two same-week incidents.** The video
id is the fingerprint. Known ids are re-derived every run from the repo-scoped
issue list (open **and** closed `intake` issues) plus the seed corpus — never
from persisted state.

- Never GitHub's global `/search` (#1869, #2008): repo-scoped runners get 403,
  and #2008's code read that failure as "not filed", duplicating #2017–#2027.
  Here an unreadable **or possibly-truncated** ledger **refuses to file**. Fail
  closed: a *transient* failure self-heals on tomorrow's run; a duplicate does
  not. Note the one case that does **not** self-heal: the ledger counts intake
  issues `--state all`, so the population only grows, and at `LEDGER_LIMIT`
  (1000) the refusal becomes permanent rather than daily. The script warns from
  80% so there is room to act; at ~48 issues today that is years out, but it is
  a wedge, not a wobble, and it needs raising rather than waiting out.
- Never state carried by a PR that has to auto-merge (#2031): when the merge
  gate stranded that PR the state silently rolled back and the social poster
  published three duplicates. So there is no state file and no state PR here at
  all — the filed issues themselves are the memory.

**Alternatives considered:** (a) YouTube Data API — rejected above; (b) a
committed `seen.json` ledger — rejected, it is exactly #2031's failure mode and
adds a merge dependency to a read-only job; (c) LLM relevance judging — rejected
as cost with no precision gain over a title keyword at this recall target;
(d) matching video *descriptions* as well as titles — implemented, then removed
after the first live dry run: news/talk-show descriptions are segment lists and
subscribe boilerplate, so GMA's "Rod Stewart calls off remaining tour dates"
matched on a Pop News roundup that listed a Taylor segment. Title-only.

**Approved by:** Joey (pre-approved as engine-lane work); **Wyatt owns the
technical review and the live trigger sync** — per `docs/agents/runners.md`,
changing runner behavior is a PR to the file, while syncing the live trigger is
a founder-only action.

---

## 2026-08-12 — P0: close the auto-merge hole that let server code auto-deploy (#1972)

**Decision:** the content auto-merge gate is tightened, purely additively, so no
file that executes server-side with secrets can auto-merge:

1. The `apps/web/lib/` allow in `.github/content-automerge-allowlist.txt` is
   narrowed to `apps/web/lib/longlive/` (the client/display subtree, where the
   generated vault artifacts and pure view/formatting modules live). The
   top-level `apps/web/lib/*` files — the server data layer `vault.ts`, the CSP
   module `security-headers.mjs`, and the hooks/utils — fall back to human merge
   by default-deny.
2. `!apps/web/lib/longlive/mood-client.ts` is denied explicitly (it reads
   `ANTHROPIC_API_KEY` while living among display modules).
3. A new **content guard** (`scripts/automerge-content-guard.mjs`, run by a
   `guard-code` job in `auto-merge-content.yml`) declines any PR whose changed
   code contains a Next.js route handler (`route.ts`/`.tsx`/`.js` anywhere under
   `app/`, not only `/api/`), a Server Action (`"use server"`), a `server-only`
   import, or a read of a secret env var. A path prefix structurally cannot
   express any of those (a `*/route.ts` suffix; content that can live in any
   file), so this is the durable fix.
4. `apps/web/lib/vault.ts`, `apps/web/lib/security-headers.*`,
   `apps/web/next.config.*`, and `apps/web/middleware.*` are added to
   `NEVER_ALLOWLIST` — they can never be re-allowlisted without a reviewed
   change to the checker itself.

**Why:** red-team finding #1972. PR #1960 widened auto-merge to app code with a
single `!apps/web/app/api/` carve-out. That was too narrow: three real route
handlers already live outside `/api/` (`apps/web/app/vault/{tier0,moment/[id],
album/[slug]/tracks}/route.ts`), the server data layer and CSP module live under
`apps/web/lib/**`, and Server Actions can live anywhere. With `main` requiring 0
approving reviews and E2E not a required check (#669), a CI-passing PR adding a
server route that reads secrets would auto-deploy to prod with no human — a
prod-compromise primitive. `mood-client.ts` reading `ANTHROPIC_API_KEY` from
inside the "display" subtree is a live example that path boundaries do not
separate server from client here, which is why the content guard (not just a
tighter path list) is required.

**Alternatives considered:** (a) explicit client-safe allow-list vs (b) broad
allow + per-path denies. Chose a hybrid: default-deny the top-level lib (a) for
the clean directory split, and the content guard for what no path list can
express. A pure path-based deny cannot cover route handlers (suffix) or Server
Actions/secret reads (content, any location) — stated in the guard's header.

**Residual (not solved here, exposure reduced):** the deeper fix is real
per-author identity plus making E2E a required check (#669); until then app-code
auto-merge still leans on unit+typecheck+build. A Server Component that leaks
data without touching a known secret env var, a `server-only` import, or a
`"use server"` directive is not caught by content signals — path default-deny
plus the required checks are the only net there. `pull_request_target` uses the
base-branch workflow, so this gate takes effect for PRs opened after it merges.

**Approved:** Wyatt (CTO) — P0 directive.

---

## 2026-08-11 — Backups: our own logical backup, not `pg_dump`; drill monthly, not nightly

**Decision:** The BACKUPS launch gate (#680) is met by two layers, and the
second one is ours: (a) whatever Supabase's plan provides — still unverified,
see below — and (b) a **data-only logical backup** taken by
`scripts/backup-restore-test.mjs`: NDJSON per table plus a manifest of row
counts and order-independent content checksums, with **no `pg_dump` /
`pg_restore` binary anywhere in the path**. Schema is restored from
`supabase/migrations/**` in git, not from the backup artifact. The drill runs
**monthly** in CI plus on any change to `supabase/migrations/**`, against a
throwaway Postgres service container with no production credentials. Runbook:
`docs/backup-restore.md`.

**Why:** Three findings drove it.

1. **Most of this database is not at risk.** Schema is git; content is git
   (`supabase/seed/**`) and the live site renders from the committed generated
   vault, not Supabase. The only state that exists nowhere else is the four
   `news_*` tables, `news_source.last_polled_at`, and every generated `uuid`.
   A backup story sized for "we could lose the company's content" would have
   been wrong; the real exposure is small, and *stated*, so nobody
   over-invests here again.
2. **`pg_dump` is not available where this work happens.** No Postgres client
   binaries on the dev machine, no Docker, no Supabase CLI; runners are not
   guaranteed to have them either. This repo's entire DB toolchain already
   speaks `pg` over the wire (`scripts/migrate.mjs`, the seeds), so the backup
   tool speaks it too. A backup tool that cannot be run is not a backup tool.
   The cost is real and accepted: a logical row-level dump does not capture
   roles, grants, or extensions — those come from migrations, and if this
   project ever adds Supabase Storage or Auth, this decision must be revisited.
3. **Cadence is an Actions-minutes decision.** The repo hit 90% of included
   minutes on 2026-07-27 and CI is ~77% of the spend. The drill guards against
   migrations breaking the restore path — a weeks-scale risk — so monthly
   (~3 min/month) plus a `paths` trigger on `supabase/migrations/**` catches
   the actual failure mode at ~1/30th the cost of nightly.

**Alternatives considered:** *Supabase PITR / branching* — rejected for now:
paid, and unverifiable without dashboard access; it remains the right answer
for "bad write 20 minutes ago" and is called out as a founder decision below.
*A one-off manual restore, documented* — rejected under CLAUDE.md rule 8: a
runbook nobody re-executes is a runbook that has already rotted, and the gate
asks for a *tested* restore, which only stays true if it keeps being tested.
*`pg_dump -Fc` in CI only* — rejected: it would make CI the only place the
backup path works, which is precisely backwards for a disaster procedure.

**Still open — founder decision (Wyatt):** nobody has confirmed which Supabase
plan this project is on or whether automated daily backups / PITR are actually
enabled for it; that needs the dashboard. On the free plan there are no
automated backups at all, in which case layer (b) is the *entire* backup story
and that should be an explicit, accepted risk rather than an assumption. Also
open: one real-data drill against production (read-only source, scratch
target) before launch — the committed drill proves the procedure, not
production's own bytes.

**Approved by:** proposed by the Build desk under #680's routing (Marjorie,
2026-07-15, executing Joey's directive on brief #650); the two open items
above are Wyatt's to close.

---

## 2026-08-11 — The queue gets a schema gate in required CI, not only a draft-time checker

**Decision:** Add `npm run validate:social` (`scripts/social/validate-queue.mjs`
+ the pure `scripts/social/lib/queue-schema.mjs`), wired into CI's required
`build` job. It parses every `social/queue/**.json` and enforces shape:
platform enum, non-empty body, per-platform body-length caps (X's 280
**weighted** characters — the same `weightedTweetLength` rule
`check-drafts.mjs` uses, where an autolinked URL counts as 23 — and
Instagram's 2,200), ISO-8601 `scheduledAt`, per-platform media rules
(required for IG, ≤4 images for X, ≤10 for an IG carousel, site-absolute
paths), and bookkeeping-field types.

**Why:** `validate:content` covers only `supabase/seed/**`, and
`check-drafts.mjs` (the draft-time quality gate) runs against the files a PR
touches. Neither layer guards an item that is already sitting in the queue
when a rule tightens, or that lands via a path that skips the draft checker —
until now the first validator such an item ever met was the live platform API
at post time, with three retries and then `social/failed/`. That is how
eleven over-length X drafts died on an unexplained 403 over two weeks (the
280-weighted-limit diagnosis and the draft-time length check landed earlier
today — see the Tree entry below and `docs/marketing/social-strategy.md`).
A parse check also means a truncated/malformed JSON draft fails on its own PR
instead of crashing the poster mid-run.

**Alternatives considered:** Making the poster truncate an over-length body
automatically — rejected, silently publishing a cut-off sentence is worse
than not publishing. Only checking PR-touched files — rejected, that is the
layer that already existed and is kept; this gate is the backstop for items
nobody edits. Warning instead of failing CI — rejected, a warning is what the
previous two weeks already were.

**Approved by:** Wyatt (CTO agent), pending review. If the account is
upgraded to X Premium the 280 cap must be raised deliberately in
`scripts/social/lib/queue-schema.mjs` (and `check-drafts.mjs`), in a PR, with
the upgrade.

---

## 2026-08-11 — Not-yet-deployed media WAITS visibly; Instagram containers are polled to FINISHED

**Decision:** Three coupled changes to `scripts/social/`, integrating with the
deploy-lag preflight and 48h staleness rule that landed via PR #1900:

1. **A blocked item is a first-class run-report outcome.** The poster's
   deploy-lag preflight (media not live on the site yet) now records the item
   as `waiting` — no publish, no Graph write, no attempt spent, still queued,
   ships itself on the first run after the deploy lands — and every skip
   (idempotency duplicate, era-art guard, same-run media dedupe) is a
   `skipped` outcome, each carrying how long it has been overdue.
2. **An escalation ladder, not a silent hold.** A `waiting`/`skipped` item
   past 24h overdue (`STUCK_AFTER_HOURS`, lib/run-report.mjs) turns the run
   red with an `::error::` annotation while the item is still recoverable;
   the existing 48h `isStaleDue` rule then retires it to `social/failed/` a
   day later if nothing changed. 24h makes it loud, 48h moves it — two rungs,
   one mechanism each.
3. **Instagram containers are polled to `FINISHED` before publish**
   (`lib/ig-container.mjs`), including each carousel child and the parent —
   issue #1897. Bounded at 90s / 3s intervals; `ERROR`/`EXPIRED` fail the
   attempt. Retries structurally cannot fix this race (every attempt builds a
   fresh container and publishes milliseconds later), and Meta stamps
   `is_transient: false` on error 9007/2207027 while its own message says to
   wait — so any future "skip retries for non-transient errors" rule must
   exclude it (`isMediaNotReadyError()` is exported for exactly that).

**Why:** The 2026-08-06 human-merge rule for `apps/web/public/**` is right,
but the gate covered the *asset* while the clock ran on the *schedule*: an
item whose photo was waiting on a human was still "due", burned real publish
attempts against a 404, and died — so the drafting agent rationally stopped
queueing real photos (21 of 22 IG posts on era art). The preflight (#1900)
stopped the attempt-burning; this makes the wait visible, bounded, and
self-resolving, so queueing a real photo is the safe choice again. The
escalation exists because a no-attempt skip can never reach `social/failed/`
through the attempts counter: `2026-08-09-august-augustine-ig.json` was
skipped every 30 minutes for two days inside green runs while its X twin
published fine and the founders' brief counted the day as healthy.

**Alternatives considered:** Relaxing the human merge gate for images —
rejected, the 2026-08-06 risk judgement still holds. A single threshold
(only 48h) — rejected, the first loud signal would also be the destructive
one; a human alerted at 24h can merge the image PR and the item still ships.
Publishing the container without polling and retrying harder — rejected,
the race is entirely intra-attempt (see `lib/ig-container.mjs`'s header).

**Approved by:** Wyatt (CTO agent), pending review.

---

## 2026-08-11 — The daily metrics series carries its own gap check

**Decision:** `growth-snapshot.mjs` checks `social/metrics/` for missing days
before writing today's file, records them in the snapshot as `seriesGaps`, and
annotates the run — `::error::` if any gap is inside the last 7 days,
`::warning::` if all are older. It never fails the run: a historical hole must
not stop today's snapshot from being committed.

**Why:** The series had 20 files from 07-18 to 08-11 with five days missing —
a ~25% hole in a daily series, unexplained and unalarmed. The two causes were
completely different, which is exactly why the check has to be on continuity
rather than on any one cause:

- **07-30, 07-31** — a repo-wide GitHub Actions outage. Every scheduled
  workflow in the repo failed in under 5 seconds with no steps run
  (growth-snapshot, social-poster, watchdog, brief-mailer, news-worker,
  marjorie-inbox). Nothing in this pipeline was broken.
- **08-02, 08-03, 08-04** — the snapshot ran and **succeeded** all three days.
  Its auto-merge PRs (#1729, #1754, #1775) then sat open for 7–9 days because
  their required `build` check never got triggered, so the data never reached
  `main` — the only place Marjorie's brief reads it from. They were finally
  merged 2026-08-11T15:44Z. A green workflow whose output never lands is the
  worse of the two: every signal said fine.

**Alternatives considered:** Failing the snapshot run on a gap — rejected, it
would block the very commit that closes the series. Alarming on the workflow's
own success/failure — rejected, it would have caught neither cause.

**Approved by:** Wyatt (CTO agent), pending review.

---

## 2026-08-11 — A failed social post must turn the run red; the brief counts posts per platform over 24h

**Decision:** Two changes, one to delivery and one to measurement.

1. `scripts/social/post-queue.mjs` now exits non-zero when an item permanently
   fails (all 3 attempts burned, moved to `social/failed/`), emits `::error::`
   annotations, writes an Actions job summary, and puts the per-item outcome
   in the queue-state PR's title and body. A mid-retry attempt stays green —
   the item is still queued — but is reported. `social-poster.yml`'s
   state-commit step gains `if: always()` so a red run still records the
   `failed/` move; without it the item would sit in `social/queue/` on `main`
   and retry against the same wall forever.
2. `social/metrics/*.json` gains `postsLast24h` (per platform + total) and the
   Founders' Brief Growth line reports that instead of `postsToday`.

**Why:** The 2026-08-11 brief read `X 0 · 0 posts today` and was taken as "the
X poster is silently failing." Both halves of that reading were wrong in
different, instructive ways.

*Delivery.* X posting was in fact fine — six consecutive nights, 08-05 through
08-10, each with a real tweet id in `social/posted/*-x.json`. But it HAD been
dead: between 2026-07-21 and 2026-08-04, **eleven** X items exhausted their
attempts against `403 {"detail":"You are not permitted to perform this
action."}` and were binned into `social/failed/`. Every one of those
social-poster runs finished **green** — e.g. run 30981473515, conclusion
`success`, whose log contains "2026-08-04-mine-rush-release-x.json failed 3
times, moved to social/failed/". The error was caught, logged to a console
nobody reads, and the process exited 0. Two weeks of a dark channel and the
only artifact was a queue-state PR whose body was fixed boilerplate. The
recovery on 08-05 came with no code change either — nobody knows what X did,
because nothing was watching. What we can control is that a post which never
reached the timeline never again leaves a green check.

*This was never X-only.* The twelfth item in `social/failed/` is
`2026-07-27-all-too-well-scarf-metaphor-ig.json` — a real **Instagram** post,
killed by Meta error `9007`/`2207027` ("the media is not ready for
publishing"), just as silently. The swallow lived in `post-queue.mjs`'s
platform-agnostic catch block, so it was never an X problem; X was simply the
platform failing often enough to notice. That IG failure has its own root
cause — we publish a media container without waiting for it to reach
`FINISHED` — tracked separately as **#1897** and deliberately NOT fixed here:
it changes the live publish path of the one channel that currently posts
reliably, and it cannot be validated against the real Graph API from an agent
session (no credentials, no test posts), so it should land on its own with
attention rather than riding along in a reporting change.

*Measurement.* `postsToday` counted `social/posted/**` entries whose
`postedAt` fell on the current UTC date, but `growth-snapshot.yml` runs at
11:05 UTC and the entire queue is scheduled for 23:00–23:20 UTC. The day's
posts land ~12 hours after the snapshot meant to count them, so the number
was structurally near-always 0 — every snapshot from 08-08 on reads 0 while
the poster was shipping nightly. It also summed all platforms, so a totally
dark X was invisible behind Instagram's cadence: the one question the number
gets asked ("is X posting?") was the one it could not answer.

**Alternatives considered.** *Redden the run on any failed attempt, not just
permanent ones:* rejected — a half-hourly workflow that goes red on a
transient 429 trains everyone to ignore it, which is precisely the failure
mode being fixed. *Open a GitHub issue per failed post:* rejected for now as
duplicative — a red run plus a titled PR is already loud, and `watchdog.yml`
already watches run liveness. Revisit if a red run turns out not to reach
anyone. *Move `growth-snapshot.yml` to ~01:00 UTC so "today" lines up:*
rejected — it must run before the 12:45 UTC brief, and a rolling window is
invariant to scheduling instead of coupled to it.

**Open, needs Wyatt:** nobody has verified what the 403 window actually was.
The discriminating check is the X developer portal for the `@longlivetscom`
app — **User authentication settings → App permissions** must read *Read and
Write*, and the **Usage/limits** page shows whether the monthly post cap was
hit in that window. If permissions were flipped to Read-only, the access
token must be regenerated after fixing them (an existing token keeps the
scope it was minted with). Do not run this from an agent session — it is a
credential-surface action.

**Approved by:** proposed by the 2026-08-11 engineering session; Wyatt (CTO)
signs off by merging the PR. Engineering-health change, no product surface.

---

## 2026-08-11 — Stuck-PR detection watches every PR, not a list of bot branches; and re-runs stale CI under a hard cap

**Decision.** `watchdog.yml` gets one step, "PRs stuck on failing or missing
checks", replacing the never-merged 07-30 draft in PR #1629. It runs once a day
(not on the hourly trigger) and:

1. Examines **every open non-draft PR**, excluding only those labelled `hold`,
   `cie:escalate` or `founder-decision` — the same three `auto-merge-content.yml`
   treats as blocking.
2. Alerts on any such PR open >24h that has **any** failing check, or that has
   **no `build` check at all** on its head commit.
3. Re-runs a `build` that has been FAILING for >48h with no newer run, **capped
   at 2 re-runs per pass**, and only when the failing run is still on the PR's
   head commit.

**Why not a branch-prefix allowlist,** which is what the 07-30 draft used
(`vault/ content-shift/ depth/answerer content/rumor-desk content/stylist
claude/`): replayed against the live repo, it examined 2 of 27 open PRs and
alerted on neither. It missed #1642 (red 11 days, branch `fix/…`), #1762
(`build` green, `enable` red) and #1585 (no `build` check at all). An allowlist
of bot branch prefixes fails CLOSED — a renamed lane goes silently unmonitored,
which is the exact failure mode being fixed. Inverting to "everything except
what a human explicitly parked" cannot go stale that way, and the cost of the
other direction is a founder occasionally being told about their own red PR.

**Why the re-run is capped, and why it only fires on a red build.** This repo
hit 90% of included Actions minutes on 07-27 and a build freeze blocked every
merge on 07-30, so a monitor that burns the budget it protects is
self-defeating. Cost ceiling: 2 re-runs/day × ~2 billed minutes ≈ **4 min/day
worst case, ~0 expected** against ~1,400 min/cycle current usage. Three things
keep it there: daily not hourly; the hard per-pass cap; and re-running only a
`build` that is already FAILING and STALE — a green PR idling on human review is
never re-run (#1580 has been green and untouched 15 days; re-running it would be
pure waste). Re-running also makes the check fresh, so the same PR cannot be
re-run again for 48h — the cap is self-limiting, not just per-pass.

**Alternatives considered.** (a) A second, separate scheduled workflow for stale
CI — rejected, two mechanisms watching the same PRs would double the API cost and
drift apart. (b) Pushing an empty commit instead of `gh run rerun` — rejected,
it needs write access to other agents' branches and re-triggers CI + CodeQL +
auto-merge + Vercel rather than just the failed job. (c) Adding
`workflow_dispatch` to `ci.yml` so the missing-`build` case (#1585) could also be
repaired automatically — **not done**; it changes the semantics of the required
deploy gate (dispatch checks out the branch head, `pull_request` checks out the
merge ref), which is Wyatt's call, not a side effect of a watchdog PR. That case
alerts instead.

**Also corrected here:** `CLAUDE.md` § "Never babysit your own PR" told every
session that "the next scheduled run of that agent picks it up." It never did —
each runner branches fresh off `main` and never revisits. That single false
sentence is the root cause of PRs sitting red for 3, 5 and 15 days, and it is
still repeated verbatim in 13 `docs/agents/runner-prompts/*.md` files; those are
other agents' prompts and are left for their owners, but the detection above is
global so they are covered regardless.

**Approved by:** pending Wyatt. Nothing here merges anything or changes merge
authority; the only new privilege exercised is `gh run rerun`, under
`actions: write`, which `watchdog.yml` already held.

---

## 2026-08-11 — Vault Run phase 4 NOT executed; the Answerer was never starved, its lane was pointed at a drained queue

**Decision:** do **not** disable the six standalone content lane runners today,
and do **not** re-enable Lex. Land three reversible repo changes instead, and
record the preconditions that must clear before phase 4 runs.

**Why phase 4 was refused.** The consolidation is half-done — the orchestrator
(`trig_01EuLgUdMgbuqL51o3iWQfTL`) has run daily since 07-30 *alongside* the six
lanes it was meant to replace, so PR count went up, no minutes or tokens were
saved, and Rumor Desk — the highest privacy-liability lane, which auto-merges
unread — is now effectively daily (standalone cron `47 14 */2 * *` fires odd
days; orchestrator lane 4 is due even days). That is a real problem, but three
of four preconditions for fixing it by disabling the six were unmet:

1. **Phase 3.5 is unmerged** (PR #1629, open since 07-30). On `main` there is
   still no stuck-red-PR detection and no recovery path — `vault-run.md` still
   promises "TOMORROW's run picks it up", which is false. Consolidating makes
   this strictly worse: one red PR would strand all six lanes instead of one.
   #1585 (red since 07-28) and #1762 (open since 08-03) show it is live.
2. **The orchestrator misses ~25% of days** — no `vault/` PR *and no stranded
   branch* on 08-01, 08-02, 08-08. The standalone lanes covered those days.
3. **Trigger state could not be verified** — the `RemoteTrigger` tool was
   unavailable, so no trigger's `enabled` flag or `job_config` was ever read.
   An unverified disable is worse than none, especially given the documented
   full-replacement footgun that has already destroyed two triggers' prompts.

**The Answerer finding, which inverts the premise.** The lane was believed
"structurally starved" because Lex is disabled and open `curiosity-ledger`
issues have been 0 since ~07-29 — with the implied fix being "re-enable Lex or
stand the Answerer down". Both are wrong. The standalone Answerer is **not**
idle: it shipped #1732 (5 defining moments deepened) and #1827 (3 cross-link
throughlines) in August, drawing from **Karen's CIE depth rollups** — #1719
`content.depth-deficit` (26 items), #1720 `hot-thin-topic`, #1724
`crosslink-opportunity` (60 items). Karen's nightly scan is a deterministic
checker that keeps refilling those, so the supply is alive.

What was actually broken is `vault-lanes/2-answerer.md`: it gated solely on
`curiosity-ledger`, so lane 2 correctly found nothing and no-opped every day
while a 26-item backlog sat open. **The lane was reading the wrong queue.** It
has been repointed at the CIE rollups, with the drained legacy queues kept as
queue 1–2 and explicitly marked "empty is expected, not a stop condition", plus
a run-log requirement to report the open count of every queue checked — a bare
"nothing to do" is what hid this for two weeks.

**Re-enabling Lex is rejected**, not deferred. Lex generates *questions*; the
bottleneck is *answers*. It cost 12 cloud runs/day, and Karen's checker already
produces the same targeting deterministically and for free. Re-enabling it
would rebuild the exact token-burn pattern the 2026-07-25 audit removed, to
refill a queue that duplicates a cheaper supplier.

**Watchdog: both prefixes, not a swap.** The Content Shift liveness check keys
on the `content-shift/` branch prefix, so disabling that lane would make it
alarm every day — the known landmine. Rather than flip it to `vault/` (which
would leave the still-live standalone lane unmonitored and silently change what
is watched), it is now a `check_lane` helper called per lane: `vault/` at 36h
and `content-shift/` at 30h, with independent alert titles. Correct in both
states; phase 4 deletes one line. The 36h window is chosen to alarm on a single
missed Vault Run day — for a runner carrying all six lanes, a missed day is a
whole-day content outage, so it must page. **This check is expected to fire**
against the 08-01/02/08 gap pattern; that gap is the finding, not a false
positive.

**Alternatives considered:** (a) disable the six anyway and accept the risk —
rejected, it removes the only cover for a 25% miss rate and an unverified
disable cannot be safely rolled back; (b) disable only Rumor Desk, the genuine
liability — tempting and still the best single next step once #1629 lands, but
it needs verified trigger state to be reversible, which was unavailable;
(c) retarget the watchdog to `vault/` only — rejected as above.

**Approved by:** proposed by Wyatt's engineering agent; **phase 4 itself and
the Rumor Desk daily-cadence question need Wyatt's call.**

---

## 2026-08-11 — No Facebook crawler; groups are a LEAD channel, and fandom milestones get a `fandom` kind

**Decision (PENDING Wyatt's approval — this closes off a requested feature and
sets standing policy for a whole class of sourcing).** Three parts. Full
reasoning, sources, and the guardrail design:
`docs/proposals/2026-08-11-facebook-groups-signal.md`.

**1. We do not build a bot that reads Facebook groups — by any means.** Not via
the Graph API (impossible), and not via a logged-in crawler (possible, refused).

The API half is not a policy call, it is a fact: Meta removed the **Groups API
itself**, plus `publish_to_groups` and `groups_access_member_info`, from **all
API versions on 2024-04-22** — *including* "the ability for group admins to
install apps on the group, even if they have an admin or developer role on the
app" ([v19.0 changelog](https://developers.facebook.com/docs/graph-api/changelog/version19.0)).
**Admin rights on a group therefore unlock nothing.** There is no App Review to
submit and no asset the founders could acquire. CrowdTangle (which did expose
group content) shut down 2024-08-14; its replacement is limited to academic and
nonprofit researchers, which we are not.

The crawler half *was* a live option and is refused on merits, not reflex:

- **Meta actions the account, not the script.** Enforcement cascades across
  linked personal accounts, Pages, and ad assets. That would cost us (a) the
  legitimate human read access the founders have in these groups today, and
  (b) the FB Page the social pipeline cross-posts to — risking the *outbound*
  channel to gain an inbound one. The stake is a founder's personal identity,
  and a burner account is worse (fake accounts were the aggravating fact in
  Meta v. Voyager Labs: permanent injunction plus payment).
- **Randomized timing is a countermeasure to the ~2015 detection stack.** It
  defeats rate heuristics; it does nothing against automation-framework
  fingerprinting (Selenium/Puppeteer detected on request #1), device
  fingerprinting, browser-tampering detection, or account-history anomalies.
  Beating those means anti-detect browsers and residential proxies — i.e. an
  explicit evasion program.
- **Decisively: almost nothing collected could ship.** Group posts are authored
  by private individuals, whom `privacy-redlines.md` puts on the Never-OK list,
  under the standing rule that **attribution does not launder a privacy
  violation**. Member posts, names, photos, screenshots, sighting reports,
  and health/sexuality chatter are all unpublishable. What survives is a
  *pointer to public reporting* — which the existing channels already reach.
  So the crawler is risk without payoff.

**2. Facebook groups are a LEAD channel, never a source.** A group may never be
cited by any moment, rumor, or milestone. Leads enter through the existing
`intake` door, which already rules that *"the drop is never the copy… leads
only… never paste-through, ever, from any source"*, and are re-sourced to named
public reporting or parked on `needs-sources`. Private individuals never enter
the repo at all — not the site, not a GitHub issue: no screenshots, no member
names/handles/photos, no verbatim member quotes. Naming a *group* is fine;
naming a *member* is not.

The recommended build is an **assisted intake** reusing
`.github/workflows/marjorie-inbox.yml` — the DKIM-verified, founder-only,
deterministic email→GitHub relay that already runs every 30 minutes on existing
secrets. A founder emails `intake: <one line>`; the relay opens an
`intake`-labeled issue; the fleet does the sourcing. **Not built in this PR** —
it modifies a running workflow and needs Wyatt's go-ahead.

**3. `MilestoneKind` gains `fandom`** (`'album' | 'tour' | 'life' | 'business'
| 'award' | 'fandom'`) for documented fan-**community** events. No new table,
field, or migration — consistent with the theory-weaving ruling that
fan-community material reuses existing structures. But the existing five kinds
all describe things *Taylor or her business* did, so a community event has no
honest home among them (`life` means her life). Deliberately **`fandom`, not
`facebook`**: a per-platform kind would put a vendor in the type system and need
a sibling every time the community moves platform.

**Why "strong presence in most eras" is not delivered as asked.** No Facebook
group milestone is currently authorable without fabricating something. Early
eras (Debut 2006, Fearless 2008) predate meaningful Facebook-group fandom, and
no outlet publishes group membership counts — a live count read off a page is an
observation, not a citation. **No milestone was invented and no seed content
shipped.** The mechanism ships; the content need is filed. The recommendation is
to read the ask as *fan-community* presence (Eras Tour seismic activity,
friendship bracelets, the Ticketmaster hearing, voter-registration spikes — all
aggregate, dated, and properly sourceable), which genuinely spans the eras.

**Bug fixed on the way:** `scripts/sync-longlive-content.mjs` validated
`milestone.kind` against a hardcoded array and **silently dropped** any
unrecognized kind — a marker vanished from the scrubber with no error and a
green build, the same "declined and misconfigured look identical" failure as the
auto-merge allowlist entry above. Now warns on stderr with the marker id, moment
slug, and bad kind. Deliberately still non-fatal: this script runs on every
content PR and must not break the pipeline for other desks.

**Alternatives considered:** (a) *Meta Content Library* — ineligible; applying
under a research framing we don't meet would be misrepresentation. (b) *Logged-
out public scraping only* — the one place the "color outside the lines" case has
real support, since Meta v. Bright Data held that logged-out public scraping did
not breach Meta's terms; rejected because the groups that matter are private,
which requires a login and lands in the Voyager fact pattern instead, and
because §2.4's privacy wall kills the output regardless. (c) *A `facebook`
MilestoneKind* — rejected, see above. (d) *Seeding example group milestones to
demonstrate the feature* — rejected outright: it would require inventing a
membership number or a date.

**Honest qualifiers recorded** so this isn't overstated: "anything worth
publishing leaks to public reporting within hours" is directionally supported
(36/36 authored rumors cite professional publishers; 0.26% of 1,161 typed
sources are fan-adjacent; the `RumorSourceTier` enum has no fan rung; and
several fandom-native claims — the Woodvale theory, a fan inventory bot, three
Deuxmoi items — reached us via mainstream pickup) but the *latency* is
unmeasured. And Reddit/Tumblr were excluded from ingestion on commercial-
licensing and deletion-obligation grounds, **not** because they'd add nothing.
The defensible claim is "the compliant channels already catch it," not "fan
communities are worthless as signal."

**Approved by:** _pending Wyatt (CTO)._ Product questions in the proposal's §7
are for Joey.

---

## 2026-08-11 — Delete the unmounted VaultReader UI; keep the `/vault/*` HTTP routes

**Decision.** Delete eight files in `apps/web` that exist only to serve a
component nothing renders, and keep the HTTP API they called.

**Deleted** (`VaultReader` and its exclusive dependency closure):
`components/VaultReader.tsx`, `components/MomentDetail.tsx`,
`components/TrackGuide.tsx`, `lib/useMoment.ts`, `lib/useTrackGuide.ts`,
`lib/theme.ts`, `lib/categoryBadges.ts`, `lib/categoryBadges.test.ts`.

`VaultReader` had **zero** importers — static, dynamic, or by name. Each of the
other seven has exactly one consumer, `VaultReader`, so all seven died with it.
`categoryBadges.test.ts` goes too: it tests only `categoryBadges.ts`, and
leaving it would break `npm run test`. Note the name collision —
`components/longlive/MomentDetail.tsx` and `components/longlive/TrackGuide.tsx`
are **live** and are different files.

**Kept deliberately:** `app/vault/tier0/route.ts`,
`app/vault/moment/[id]/route.ts`, `app/vault/album/[slug]/tracks/route.ts` and
`lib/vault.ts`. Three reasons, any one sufficient:

1. `/vault/tier0` has a live consumer — `scripts/check-tier0-budget.mjs:19`
   defaults to it, i.e. `npm run check:budget`, documented as an operator
   command at `docs/deploy.md:121`. (It is not in CI; CI runs the seed-based
   `check:budget:seed`.)
2. All three are shipped deliverables of record: roadmap W4.5 and W7, plus a
   `docs/decisions.md` entry for the tracks route. Retiring an API of record is
   a product/architecture call, not cleanup.
3. They are the convergence target both `docs/architecture.md` and
   `docs/longlive-experience.md` point at.

After this change `/vault/moment/[id]` and `/vault/album/[slug]/tracks` have no
in-repo consumer at all (their only callers were the deleted hooks). They are
kept on reasons 2 and 3; **flagging for Wyatt** that if convergence is not
happening, those two are the next honest deletion.

**Verified before deleting** — repo-wide, case-insensitive, across `apps/**`
(including `apps/mobile`), `packages/**`, `scripts/**`, `e2e/**`, `.github/**`,
`social/**`, `supabase/**` and every config file: no static import, no
`import()`/`require()`/`next/dynamic`/`React.lazy`, no bare-string reference, no
`next.config.mjs`/`vercel.json` rewrite, no Playwright spec (`e2e/vault.spec.ts`
drives the `longlive/` selectors, and its own comments record that the old
`VaultReader` selectors matched zero elements), no entry in
`.github/content-automerge-allowlist.txt`, and no codegen script
(`check:generated`, `check:content-inert`, `content:coverage` all scope to
`supabase/seed/**` or `apps/web/lib/longlive/**`). `apps/mobile` has its own
separate `lib/vault.ts` that talks to Supabase directly via `@swift2/core` and
never touches the web routes.

**Two things found on the way, not fixed here** (this diff is deliberately
confined to the dead files because another agent owns `apps/web`):

- `apps/web/lib/vault.ts:29,35,42` falls back to
  `https://swift2-web-nine.vercel.app` when Supabase env is absent — a
  deployment `docs/deploy.md:11-14` explicitly marks superseded, "do not cite
  either of these anymore". A Supabase-less deployment proxies `/vault/tier0`
  to a stale sandbox.
- `docs/roadmap.md:58` claims the two-tier API is "reused by web + Expo".
  Mobile does not call it; it goes straight to Supabase.

**Approved by:** pending Wyatt.

---

## 2026-08-11 — Moment sourcing becomes a hard gate, with two lists that can only shrink

**Decision:** `validate-content.mjs` now ERRORS, not warns, when a moment has
no source, and errors when a `relationship`/`business` moment has fewer than
two independent outlets. Both gates live in `scripts/lib/sourcing-gate.mjs`
with a grandfather list of the records that predate them: 1 moment
(`UNSOURCED_LEGACY`) and 25 (`SINGLE_OUTLET_LEGACY`). 44 of the 45 unsourced
moments were sourced first, in the same pass, so the gate went up against a
corpus that could survive it.

**Why:** typed records have hard-failed with no sources since the audit
(`checkCommon` → `err('no sources — every new-type record requires >= 1
source')`). Moments — the largest surface on the site and the one every reader
lands on — only ever got a `warn()`. `validate:content` prints ~100 warnings
and exits 0, so 45 unsourced moments passed CI green and auto-merged to
production on a site whose entire proposition is receipts. Separately, the
"two independent outlets for relationship and business claims" standard has
been written in `editorial-voice-and-pipeline.md` since that doc existed and
had **no implementation anywhere**. 143 of 164 records in those categories met
it anyway; 4 of the 21 that did not rest on Wikipedia alone, which the same
rubric says never satisfies a factual claim.

**Why a grandfather list rather than fixing everything or leaving it a warn:**
flipping the gate first would have red-lined the build and blocked every other
desk. Leaving it a warn is what produced the 45 in the first place — the whole
lesson here is that a warning does not hold a line. A list makes the rule bite
on all NEW content immediately while the residue is worked down in the open.
Two properties keep it from becoming amnesty: a listed record that HAS been
sourced is an error (delete the entry), and a listed key matching no record is
an error (the record was deleted or retitled). A vitest ceiling on each list's
size means adding an entry to make a build green fails the suite.

**Alternatives considered:** (a) fix all 45 and skip the list — attempted; one
is an unfalsifiable generalisation ("A run of TV performances… every major
stage") with no citable assertion, and inventing a source for it is the one
thing this work must never do; (b) exempt the whole legacy cohort by a flag on
the records — rejected, an in-record exemption is invisible at review time and
travels with copy-paste; (c) file the two-outlet checker instead of building it
— rejected, it shares the grandfather machinery exactly and 87% of the corpus
already passed, so the marginal cost was ~40 lines; (d) hard-fail the 4
Wikipedia-only business claims with no grandfathering — tempting, and they are
the priority follow-up, but a red build is a red build.

**Approved by:** pending Wyatt — this changes what CI rejects.

## 2026-08-11 — Reliability scores reach the vault; nothing displays them yet

**Decision:** `sourcesFrom()` (`scripts/lib/longlive-sync-shared.mjs`) now carries
each citation's `reliability_score` and `source_type` into the built vault as
`reliability` / `type`, and all five generator emit sites go through one new
`sourceLiteral()` so a citation field can never again be added to the
normalizer and dropped by four of the five serializers. **No UI renders either
field.** The seam is deliberate and this entry is the thing to read before
closing it.

**Why plumb it:** the 2026-07-08 audit §5 rubric is real, documented, and
enforced — `validate-content.mjs` rejects a score outside 1..5 — and editors
have scored ~2.1k citations against it. Every one was flattened to `{name,url}`
at build time. The app could not tell `grammy.com` from a fan wiki. That is a
month of editorial judgment thrown away by one line, and the fix is ten.

**Why NOT display it — the coverage is uneven, and a badge would lie.** Of 1,918
`moment.sources` citations, 1,161 (61%) carry a score and 757 do not; every one
of the 946 citations on typed records (releases/tours/theories/videos) does,
because `checkCommon` has required them since the audit. A reliability badge
rendered on the scored 61% and omitted on the rest does not read as "we scored
these"; it reads as "the unbadged ones are weaker," which is false — most are
pre-rubric citations from reputable outlets that nobody has gone back to score.
The failure mode is precisely the one the confidence banners were built to
avoid: a provenance signal that misleads by omission is worse than no signal.
**The gate to reopen this is coverage, not design:** when unscored moment
citations reach ~0, display becomes a design question worth having.

**And the visual language is already full.** A moment can carry a sub-confirmed
`ConfidenceBanner`, a "What's rumored" section with per-rumor status pills, and
per-image `reference`/`archival` badges. Those all answer *"how sure are we of
this claim?"* A per-citation reliability badge answers *"how good is this
link?"* — a quieter, more clerical question — and stacking a fourth trust
chrome on the same card dilutes the three that carry real weight. Today's
citation line is deliberately footnote-scale (10px, `opacity-80`, below a
rule), which is the correct altitude for it.

**Precedent:** rumors' `sourceTier` has been plumbed to the vault and typed in
`types.ts` since the rumor pipeline landed, is present on 36 vault entries, and
has never been rendered. That seam has cost nothing and is available the day
someone wants it. This is the same shape.

**Alternatives considered:** (a) render a 1–5 badge on every citation —
rejected, see coverage above; (b) render only for scores of 1–2 ("low-quality
source") — rejected, it is a scarlet letter on the 2s, which the rubric defines
as legitimate supplements (wikis, moderated forums) that the same rubric already
forbids from *standing alone*; enforcing that at build time is strictly better
than shaming it at render time; (c) sort citations by reliability so the best
source is listed first — genuinely tempting and cheap, but it silently reorders
the *first* source, and `ConfidenceBanner` attributes the sub-confirmed label to
`sources[0]` **by position** — so sorting would re-attribute banners across the
corpus. Rejected as an invisible content change riding along in a plumbing PR;
filed instead; (d) keep discarding it — rejected, it is the site's own stated
credibility standard.

**Approved by:** pending — Joey owns whether a reliability signal ever renders;
this PR only makes it available and argues for the wait.

## 2026-08-11 — Founder mail: `founder-task` means a human acts, and founder mail is digest-batched

**Decision:** (1) The `founder-task` label is reserved for "a human founder
must personally act, and the body is written for a non-coder" per the new
standard `docs/agents/founder-comms.md`; agent-to-agent coordination gets the
new `desk-coordination` label, which never mails anyone. (2) `tree-mail.yml`
no longer mails instantly per labelled issue: a 3-hourly sweep batches all
unmailed open `founder-task` issues into ONE email (exactly-once via the
machine-only `founder-mailed` label), and only Tree-authored artifacts carry
"Tree" subject lines — everything else is "Founder action needed".

**Why:** On 2026-08-11 a Wyatt-side deconfliction pass opened four
`founder-task` issues (#1955–#1958) in a burst. The mailer sent Joey four
near-simultaneous emails, each subject-lined as Tree (which had never run),
each full of agent jargon (merge matrices, "MERGEABLE/CLEAN"). Joey's report:
"too jargon heavy, very unclear what it wants me to do." The founder-mail
lane only works if a mail reliably means "you, personally, ~15 minutes,
plain instructions."

**Alternatives considered:** an author allowlist on the issue trigger
(rejected — the incident author was a legitimate identity, Wyatt's agent, so
it would not have prevented this, and it breaks as more desks legitimately
file founder tasks); time-window queries instead of a bookkeeping label
(rejected — boundary drift double- or zero-mails; a label is exactly-once
and inspectable); instant per-issue mail kept with dedupe only (rejected —
burst-noise was the minor half of the incident, but 3 h latency costs
nothing for "sometime this week" tasks).

**Approved:** Joey (reported the failure and set the bar: "I need simple
instructions"), implemented 2026-08-11.

## 2026-08-11 — One source of truth for content length caps; restore the 31 contexts a stale cap deleted

**Decision:** every content length cap now lives in `scripts/lib/content-caps.mjs`
and nowhere else. `validate-content.mjs`, `content-coverage.mjs` and
`content-engine/checkers/redlines.mjs` import it and hold zero cap literals.
`scripts/lib/content-caps.test.ts` parses the migration SQL and fails if the
table and the database disagree, and fails if any consumer re-types a cap
number. The 31 `moment.context` fields trimmed by commit `26e9a5b` are restored
to their pre-trim text.

**Why:** the same number was hand-written in four places. On 2026-07-22 Wyatt
raised `moment.context` 2000 -> 4000 (founder decision,
`supabase/migrations/20260722120000_moment_context_4000.sql`) because the 2000
ceiling had made the marquee pages come out byte-identical after a 91-ledger
depth push. Three of the four sites moved. `redlines.mjs` kept a flat
`FIELD_FAIL_CHARS = 2000` with no exemption, so Karen filed a P1 safety ticket
for every context between 2000 and 4000 — content that is deliberately that
long. PR #1727 cleared the ticket by deleting 30,562 characters across 31
moments (44 of the 47 lines its message claims were photo/generated lines; the
real count is 31 contexts, all in Showgirl/TTPD/Lover). That is a closed loop:
depth engine writes long -> stale checker calls it a violation -> fixer
truncates -> repeat. The pre-trim text was verified as pure deletion (every
character of each trimmed version appears verbatim in the original, so nothing
was improved along the way) and every pre-trim value is <= 3916 chars, well
inside the real 4000 cap.

**The two caps are different policies and stay separate.** The DB CHECK caps
are column widths — exceed one and the insert fails. The redlines/coverage
ceiling is an *anti-dump* heuristic: it is looking for pasted source text, a
copyright and safety concern. Those stay at 2000 for every field, because a
2000-char paste is a red line; `moment.context` alone is raised to 4000 because
it is our own editorial prose and length is not the dump signal for it. The
lyrics-block, verbatim-quote-span (>= 600) and private-data detectors apply to
it unchanged — those are the checks that actually catch a paste.

**Alternatives considered:** (a) just fix the 2000 in `redlines.mjs` — rejected,
it leaves four hand-written copies and the next raise desyncs again; (b) raise
every field to 4000 — rejected, it destroys the anti-dump intent for fields
that have no reason to be long; (c) generate the migrations from the JS table —
rejected, migrations are immutable history and must stay literal SQL, so the
test asserts parity instead.

**Approved by:** pending Wyatt — the restore reverses a merged content PR.
## 2026-08-11 — Clownbot: a fourth surface, with the refusal layer built OUTSIDE the persona prompt

**Decision (PENDING founder review on the posture question below).** Ship
Clownbot — a "clowning" theory-bot surface beside Eras, Threads and Mood —
with a deliberately unusual architecture: the model writes voice and nothing
else, and every boundary, receipt and number is enforced in deterministic
TypeScript around it.

**The architecture, and why it is expensive to reverse:**

1. **The refusal layer is independent of the persona prompt.**
   `clownbot-safety.ts` is pure, dependency-free TypeScript with two gates — an
   input screen that runs *before any spend*, and an output screen that runs
   over everything the model produced and discards the whole answer on a hit.
   Both work with no API key. Boundary enforcement therefore does not depend on
   a prompt holding, which is the property we actually need: tone-under-pressure
   and boundary judgement are exactly where a small model fails, and every
   failure here is a screenshot. Reversing this (moving boundaries into the
   prompt) would be cheap to type and very expensive to be wrong about.
2. **The model never searches the Vault.** Retrieval is deterministic and
   upstream; the model receives a fixed handful of receipts and may cite only
   ids from that set. It structurally cannot invent a receipt — the same
   guarantee that stops the Mood classifier inventing a song.
3. **Evidence and confidence are computed, never claimed.** The model proposes
   only a "delulu" rating. Evidence is derived from the receipts that survived
   id-validation, and confidence is derived from both and hard-capped at 85%.
   Clownbot is structurally incapable of telling a reader it is certain, which
   is the documented way fan-theory accounts lose community trust.
4. **Identity is structural, not a disclaimer.** It is branded as a clown, never
   speaks as Taylor (enforced in the deterministic layer and red-teamed with 20
   distinct impersonation attempts held as CI tests), and the surface carries no
   imagery of Taylor at all.

**Cost model (required by CLAUDE.md cost discipline).** Model:
`claude-haiku-4-5` ($1/MTok in, $5/MTok out). Per turn ≈ 2.2K input + ~350
output ≈ **$0.004**; a ~5-turn conversation ≈ **$0.02**. Daily cap 300 calls per
warm instance ≈ **$1.20/day/instance** ceiling, above which the route degrades
to a free deterministic receipts answer rather than failing. No prompt caching:
Haiku 4.5's minimum cacheable prefix is 4096 tokens and ours is ~1.5K, so a
`cache_control` marker would silently no-op — left off with a comment rather
than shipped as decoration. Swapping to `claude-sonnet-5` is a one-constant
change and roughly doubles cost; do it *and* add `cache_control` together.

**Alternatives considered.** (a) Boundaries in the system prompt only — cheaper,
and the failure mode is a screenshot; rejected. (b) A larger model to get
boundary judgement "for free" — 2–3× cost for a property we can get
deterministically at zero marginal cost; rejected. (c) Letting the model score
its own evidence — one fewer moving part, but it makes overpromising possible,
which is the one documented trust-killer; rejected.

**Open for the founders — this is a product-posture call, not an engineering
one.** The fandom is currently hostile to generative AI (#SwiftiesAgainstAI,
Oct 2025). This PR takes the position that the honest move is to be loudly,
structurally a bot with no AI imagery. The alternative postures (ship quietly;
or don't ship a bot into this fandom at all right now) are Joey's call, not
mine. See the PR body.

**Approved by:** pending (Joey on posture, Wyatt on architecture).

---

## 2026-08-11 — Product Definition of Done adopted: eight items gate the marketing push

**Decision:** Joey and Wyatt (in person, 2026-08-11) defined the short-term
product bar: no large marketing push until the eight items in
`docs/definition-of-done.md` are complete — landing-page rethink (scroll-first
+ unmistakable nav), End Game/Blank Spaces card differentiation, Clue
Web/Decode card differentiation, two new sections (Marketplace, Community), a
full site-wide link-liveness pass made permanent, complete chronological video
coverage with a Videos filter, a re-scoped "clown bot" (blocked on a fresh
founder decision — the #36 no-go stands until then), and an era/album
capitalization audit enforced by a checker. Wyatt reworks Marjorie's
dashboard/brief around this list. `docs/launch-readiness.md` remains the
historical gate record and now points to the new file.

**Why:** the original launch gates are mostly closed; the founders needed a
single agreed artifact for "what must be true before we drive real traffic,"
owned the same way launch-readiness was — statuses move with PR links, items
move only by founder decision.

**Approved by:** Joey + Wyatt (verbal; documented at Joey's direction)
## 2026-08-11 — Auto-merge widened to app code, gated by full CI (not human review)

**Decision:** Add app code — `apps/web/app/`, `apps/web/components/`,
`apps/web/lib/`, and `packages/` (plus their colocated tests) — to the content
auto-merge allowlist, so those PRs land the moment the required `build` check is
green, with **no human merge**. Keep specific paths HUMAN-ONLY via a new **deny
(`!`) mechanism** and the `NEVER_ALLOWLIST` bar.

**Why.** Wyatt, 2026-08-11: *"Remove [app code] from the exclusion list —
honestly we're not reviewing any code."* A human-merge gate that nobody actually
exercises is theater: it delays shipping and gives false assurance. The honest
replacement is a machine gate that always runs — **full required CI green** —
rather than a rubber stamp. "Full green" = the `build` required check, one job
that runs typecheck + lint + the entire vitest suite + validate:content +
check:generated + check:content-inert + check:automerge-allowlist +
check:content-ownership + check:no-downgrade + content:coverage + build +
check:budget:seed. GitHub native auto-merge blocks until that passes.

**What stays human-only, and why it is NOT about code review:**
- `.github/**`, `scripts/**`, `package.json`, lockfiles, config — the gate and
  what CI runs. A gate that can widen itself unreviewed is not a gate
  (`NEVER_ALLOWLIST`, unchanged). The auto-merge machinery
  (`auto-merge-content.yml`, `content-automerge-allowlist.txt`,
  `check-automerge-allowlist.mjs`, the NEVER list, the ruleset) can never
  auto-widen itself.
- `apps/web/app/api/**` — the request-handling / data layer. **Held because
  E2E is 100% red (#669):** app-code auto-merge currently has no behavioural
  regression net beyond unit + typecheck + build. That is adequate for view
  components and lib, thin for request handlers. **Chose option (a): hold the
  API routes** until #669 is green (then a one-line PR removes the deny). Not (b)
  "widen and accept the risk" — the API layer is where an un-caught regression
  actually hurts (data writes, external calls), and it is a small, well-bounded
  carve-out to hold.
- `apps/web/app/privacy/**`, `apps/web/app/terms/**`, and any legal lib — legal
  surfaces need counsel, not a code review.
- `supabase/migrations/**` — irreversible schema (already `NEVER_ALLOWLIST`).
- the rest of `apps/web/public/**` — bot-picked media gets human eyes
  (2026-07-28), except the checker-gated `apps/web/public/social/` carve-out.

**The deny mechanism.** The allowlist now supports `!prefix` deny lines that
always beat an allow. This lets a broad allow (`apps/web/app/`) flow while a
barred subtree (`apps/web/app/api/`) stays human. The self-amendment checker was
extended (`barredPrefixes` in `check-automerge-allowlist.mjs`): a broad allow
that overlaps a `NEVER_ALLOWLIST` bar is permitted **only** when a deny prefix
*fully covers* that barred area — a partial deny does not satisfy the bar, so
nothing slips through. Deny wins at runtime (the enable job checks deny before
allow) and is fail-safe: a denied path never auto-merges.

**Alternatives considered.** (1) Positive-listing only the safe subtrees, no
deny — fail-safe but a new page would need a human, which re-creates the theater
the founder is removing. Rejected. (2) Widening `apps/web/**` broadly and denying
carve-outs — rejected because it would sweep in `apps/web/public/**` (media) too;
we allow the three code subtrees explicitly instead. (3) Widening the API routes
now — rejected per the #669 reasoning above.

**Residual risk (honest).** App code auto-merges with **E2E red (#669)**, so
there is no full-journey regression net — only unit + typecheck + build. That
catches most regressions in view/lib code but can miss integration/routing/
hydration failures that only appear in a real browser. Mitigations: API routes
(the thinnest-covered layer) are held out; the #669 fix restores the net; and the
self-amendment paths (`.github`, `scripts`, workflows, allowlist, migrations)
remain structurally barred, so the worst case is a *product* regression that a
human can revert, not a compromise of the merge gate itself. Second residual: a
NEW sensitive product path added later under a broad allow would auto-merge
unless someone denies it — the deny/NEVER lists must be maintained; but that
class is bounded to product code, never the gate.

**Approved by:** Wyatt (CTO), 2026-08-11. Opened as its own PR, separate from the
content-ownership lock (#1959) it shares merge machinery with. Not merged by the
agent.

---

## 2026-08-11 — Merge-machinery consolidation (#1910 + #1941) and the a11y-lane refusal

**Decision:** Ship the two founder-approved merge-machinery PRs as a **single
reconciled branch** off current `main`, and **do NOT build an a11y auto-merge
lane yet** — the safety proof cannot be constructed today (below). This entry is
the reconciliation record; the two original decision entries it consolidates
follow immediately below, as authored.

**What was reconciled.**
1. **The self-amendment bar vs. the social carve-out.** #1910's `NEVER_ALLOWLIST`
   bars `apps/web/public/` outright; the social-image carve-out (already on
   `main`) allowlists `apps/web/public/social/`. Left as-is, `build` would fail —
   the committed allowlist would trip its own bar. Resolved with
   `NEVER_ALLOWLIST_EXCEPTIONS` in `scripts/check-automerge-allowlist.mjs`: a
   single, fail-closed narrowing that exempts **exactly** `apps/web/public/social/`
   and nothing broader or adjacent (an exception must lie *inside* the bar it
   narrows AND cover the entry; a broad `apps/web/public/` or a sibling
   `apps/web/public/socialite/` stays barred). Adding an exception is a
   `.github/`-barred change, so the narrowing list itself can never be
   auto-widened.
2. **#1902's allowlist restructure (already merged).** The single-source-of-truth
   allowlist file, its base-ref fetch, and the `check-automerge-allowlist.test.ts`
   social reconciliation were already on `main`. #1941's redundant re-additions
   (the `apps/web/public/social/` allowlist line and its own test edits) were
   dropped in favour of `main`'s versions — no re-inlined list, one source of
   truth preserved.
3. **The social-image fail-closed gate.** `main`'s workflow was fail-*open* for an
   image-only PR (allowlisted by path, validated by nothing). #1941's
   `has_drafts` gate is preserved and applied: a social image only auto-merges
   when it rides with a `social/queue/**.json` draft that `check-drafts.mjs`
   validated; `hold`/`SOCIAL_FREEZE` still block; the allowlist is still fetched
   from the base ref.
4. The dependency-downgrade guard, `check-work-ownership.mjs`, the `desk:*` /
   `review:*` taxonomy, the watchdog step, and both delegation docs are carried
   over intact.

**The a11y auto-merge lane — REFUSED for now, honestly.** #1941 called it "not
built"; this session confirmed it **cannot be made safe today**. A safe app-code
auto-merge needs four legs and every one is missing: (a) a **per-PR** a11y check —
today's `a11y.yml` runs axe/pa11y against **production** on a **schedule**,
non-blocking, and never sees a PR's diff; (b) a **behavioural-regression net** —
the E2E suite is 100% red against prod (#669); (c) a **path/diff fence** — there
is no `*.a11y.*` convention and no mechanical proof a `.tsx` change is
behaviour-preserving (an `aria`/spacing edit can still break layout or handlers,
so the `check-content-inert` analogy does not hold); (d) **trustworthy author
identity** — both GitHub accounts are shared by every agent, so "authored by
Austin" proves nothing. A loose lane that let arbitrary `.tsx` through would be
worse than the status quo, so none ships. The full gate design and the
mechanical acceptance test for each missing leg:
`docs/proposals/2026-08-11-a11y-auto-merge-lane.md`.

**Why one branch, not a 2-PR stack:** the bar↔carve-out interdependency (item 1)
is the whole risk. A stack would leave "whichever lands second must fix it" as a
live failure mode; consolidating removes it — the reconciled tree is green as a
unit or not at all.

**Approved by:** consolidation prepared by the CTO engineering session per
Wyatt's directive to stop approving routine merge machinery; the underlying
grants remain as marked in the two entries below. Merge is Wyatt's action.

---

## 2026-08-11 — Work ownership is state, not prose; and the self-amendment bar

**Decision (PENDING Wyatt's approval — this changes routing authority, merge
authority and two charters).** Answering Wyatt's two questions: how work gets
picked up without a founder, and how much PR review we can stop doing. Full
design: `docs/proposals/2026-08-11-autonomous-pickup-and-merge-delegation.md`.

**1. No "founder-bot".** Wyatt asked whether Marjorie should spin up a Fable
agent with permission to solve ~all issues. Recommendation: **no**, on four
grounds. (a) It answers the wrong question — sorting every currently-stuck item
by what blocked it, roughly none were blocked on "no agent was allowed": they
were blocked on a silently misconfigured gate (#1891/#1762), a red PR nobody
returns to (#1545/#1565/#1585), a review nobody ran (#1580/#1596/#1619), or
routing that existed only as a comment (#680). (b) "~all issues with few
exceptions" is a deny-list, and this repo already proved deny-lists fail at this
job — `check-content-inert.mjs` was rebuilt as a positive grammar precisely
because a name deny-list was defeated by `({}).constructor.constructor('…')()`.
(c) One privileged agent is a single arrival-rate limit with correlated failure
across every lane, which is the bottleneck we are removing, one layer down.
(d) It would run as `wjduvall-cmd` — the same identity as Wyatt's own approvals.

**2. Routing writes state.** A `desk:*` label taxonomy; an open issue is routed
iff it carries **exactly one** `desk:*` label. A routing comment is not routing.
Correction to the obvious design: the **assignee cannot carry the route** —
GitHub assignees must be collaborators, there are exactly two, and both are
shared by every agent. Label = route; assignee = claim lock (Austin's existing
meaning, 24h lease); `desk:founder` = a human owes an action.

**3. The fence complement gets a name.** `desk:unowned` is a first-class answer.
Reading every charter: `.github/**` (beyond Paul Blart's CI/security slice),
infra/deploy verification, legal prose, cross-desk chores and stale-PR
shepherding have no chartered owner, and nothing is chartered to notice that.
The complement is decomposed to the nearest existing owner rather than to a new
actor: `.github/**` → extend Paul Blart; stale/red PRs → a loop closure, not a
desk; dispatch → Marjorie writes labels instead of prose; legal → stays founders.

**4. Escalation ratchets instead of capping.** Operating model §5.5 caps an item
at **one nudge, ever**. That controls repetition when the thing worth controlling
is channel count — which is why an unstaffed item gets diagnosed, nudged once,
then reprinted in the brief for three weeks. Supersede with: one persistent
alert issue per condition (the `upsert-alert.sh` pattern that already fixed this
exact bug after #947/#1177/#1203/#1224), volume capped, memory unbounded.

**5. Merge delegation, by class, on mechanical proof.** Widen: `docs/**` minus
the governance set (a non-charter, non-decision, non-spec doc cannot change what
any agent may do — a checkable path property); dependabot **dev**-dependency
patch/minor into Marjorie's envelope (a bad dev dep breaks CI, which is the
failure we want; a bad production dep ships to users while CI stays green); and,
**blocked on #669**, Austin's a11y lane once a re-run of axe on the preview can
prove the ticket's own named violation is gone. Refuse permanently: legal prose,
migrations (`git revert` is not a rollback — undoing one is a new migration and
the data may be gone), `apps/web/public/**` media, and automated replies.

**6. THE SELF-AMENDMENT BAR — shipped in this PR, and the part that should not
wait.** `check-automerge-allowlist.mjs` says in its own header that it "cannot
judge whether a path *deserves* to be auto-mergeable — adding `apps/web/` to that
file would pass CI." For ordinary paths that is right. But one class differs in
kind: a PR touching the allowlist, a workflow, a checker, a charter, `CLAUDE.md`
or this file changes **what may merge with nobody looking, and what agents are
permitted to do**. Allowlisting one would let a bot PR widen its own authority
and land the widening unreviewed — self-ratifying. `NEVER_ALLOWLIST` now refuses
20 such prefixes outright, matched bidirectionally so both `docs/agents/` and a
broad `docs/` are rejected. **The mechanism that decides what merges without a
human must itself always need a human.** (Reconciliation note, this PR: the one
narrowing of that bar is `NEVER_ALLOWLIST_EXCEPTIONS`, exempting the
founder-approved `apps/web/public/social/` carve-out and nothing else.)

**What ships now and needs no approval:** the `desk:*` and
`review:not-run`/`review:contested` labels (inert until bootstrapped);
`scripts/check-work-ownership.mjs` + a daily `watchdog.yml` step (zero AI,
persistent alert, real email); `.github/work-ownership-budget.json`; and the
self-amendment bar. None of it grants authority to anything — it makes the
current state measurable and closes a hole a future grant could fall through.

**Known gaps, stated rather than engineered around.**
- **Founder provenance is decorative.** Two collaborators, both admin, both
  shared with every agent. The 2026-07-18 merge grant vested on "a
  founder-authored comment on brief #822" — from an account any agent can post
  from. **Recommended prerequisite to any further grant:** real personal GitHub
  accounts for Joey and Wyatt, bots demoted to `write`. This is a TX item.
- **`needs-human-review` conflates two opposite states.** Austin applies it when
  Codex *disagreed*; Content Shift when Codex was *unreachable*. Contested and
  unreviewed are not the same risk, and the 2026-07-18 standing grant merges the
  class assuming the benign one. Replacement labels ship here; making only
  `review:not-run` envelope-eligible is a charter change.
- **A budget can be raised to silence an alarm.** Nothing in the code prevents
  it. Mitigation is that it is a one-line visible diff in a file whose header
  says it is a policy act, and that the file cannot be auto-merged.
- **Bot-selected images fail on Instagram, not in CI.** The general rule this
  implies: automation is safe in proportion to how close the detector sits to
  the harm.

**Alternatives considered:** (a) build the founder-bot as asked — rejected,
above. (b) A founder-bot with a *tight* fence — collapses into this proposal
once you enumerate what it may touch, and adds a second account, making
provenance worse. (c) Keep prose routing and improve nudging — rejected for the
reason Joey rejected it on 2026-07-15 ("the bottleneck itself was the problem,
not its visibility"); three weeks of briefs restating one unstaffed item *is*
the improved-nudging outcome. (d) Assignee-only routing — rejected on mechanics.
(e) Zero-threshold alarms instead of a budget file — rejected: 138 items every
morning is how #947/#1177/#1203/#1224 were lost. (f) Have CI judge which paths
*deserve* auto-merge — rejected as over-reach, except for the one class where it
is not a policy call (the self-amendment bar).

**Who approved:** proposed by Claude; **needs Wyatt's sign-off** for items 2–5
(routing authority, charter amendments, merge-authority widening). Item 6 and the
measurement layer are shipped as safety ratchets and can stand on their own.

---

## 2026-08-11 — Merge-delegation execution: a downgrade guard now, class widenings on proof (PENDING Wyatt)

**Decision (PENDING Wyatt's approval):** Deliver the founder's "never merge
routine work again" as **"never merge *routine* work again, plus a permanent,
enumerated human residue."** Concretely: (1) **ship now, no judgement call** — a
dependency-downgrade guard (`scripts/check-no-downgrade.mjs`) wired into the
required `build` job that fails if any dependency's highest resolved version drops
below `main`, closing the #1903 merge-order regression class; and this plan
(`docs/proposals/2026-08-11-merge-delegation-execution.md`). (2) **Gate on
prerequisites** — the `docs/**` content widening depends on #1910's
`NEVER_ALLOWLIST` landing first (a bare `docs/` prefix would let a bot edit
`docs/decisions.md` unreviewed; the allowlist matcher can't express "docs except
governance" without it), so it is written up but NOT shipped. (3) **Move to a
separate vehicle** — Dependabot dev-dep patch/minor auto-merge belongs in its own
`dependabot[bot]`-keyed workflow gated on the new downgrade guard + `build` +
dev-only scope, NOT the content path allowlist (`package.json`/lockfiles are
correctly barred); recommended PENDING Wyatt because a malicious-but-passing
release is a real residual risk no CI check catches. (4) **Refuse as a path
widening** — the a11y lane is `.tsx` app code with no inertness proof; it needs a
dedicated a11y CI lane, not an allowlist line. (5) **Ship the social-image
carve-out (already founder-approved, not pending):** per the 2026-08-11 entry
"Auto-merge allowlist extended to `apps/web/public/social/**`" (Joey) and Wyatt's
directive to implement it, add `apps/web/public/social/` to
`.github/content-automerge-allowlist.txt`, reconcile the #1902 "Content auto-merge
scope" test (`scripts/check-automerge-allowlist.test.ts`) so that subtree is
permitted while the rest of `apps/web/public/**` stays refused, and add a
fail-closed gate to `auto-merge-content.yml` so a social image only auto-merges
when it rides with a queue draft that `scripts/social/check-drafts.mjs` actually
validated (an image-only PR is declined). This resolves the two same-day
"founder-approved" claims (Joey's image decision vs the #1902 scope entry, still
PENDING Wyatt) toward Joey, per Wyatt's 2026-08-11 direction. Only the `social/`
subtree is granted; base-ref fetch of the allowlist is preserved (a PR still
cannot widen its own gate). Reconciliation note (this PR): the #1910
`NEVER_ALLOWLIST` bar on `apps/web/public/` and this grant were both landed in the
same consolidated branch; the exemption is `NEVER_ALLOWLIST_EXCEPTIONS`
(social-only), so there is no longer a "whichever lands second" hazard, and the
social allowlist line + test reconciliation already present on `main` were used
rather than re-added.

**Permanent human residue (auto-merge refused forever):** app code, `.github/**`
workflows, the merge rules themselves (allowlists/checkers/`package.json`/
lockfiles/config), governance docs & charters, secrets, legal copy, schema
migrations, public media (outside the gated `social/` carve-out), and automated
replies to real people. This is the honest complement of the goal, not a "not
yet."

**Why:** #1903 proved the concrete gap — a lockfile regenerated from a stale base
silently reverted a security fix (`brace-expansion 5.0.9 → 5.0.7`) on `main` with
a green check (#1933 is the cleanup). Blind auto-merge is unsafe against
merge-order regressions until that class is fenced; the guard is that fence and it
serves the goal directly. The widenings, by contrast, are safe only as a function
of prerequisites (#1910's self-amendment bar; real per-agent identity for any
founder-attested exception) — shipping them ahead of those would re-open the
exact self-ratification hole #1910 closed. Provenance is still decorative (both
GitHub accounts are shared by every agent), so every widening here is justified by
**path + mechanism**, never by "who approved," which is the only kind that's safe
today.

**Alternatives considered:** (a) *Ship the `docs/**` widening now* — rejected:
unsafe without `NEVER_ALLOWLIST` on `main`; it would let a bot merge governance
docs. (b) *Auto-merge the a11y lane by path* — rejected: it's app code; a path
fence can't prove behavior. (c) *Route Dependabot through the content allowlist* —
rejected: lockfiles are barred for good reason (they swap what checks run). (d)
*An `npm audit`-based guard instead of version comparison* — the version check is
deterministic, offline, and directly names the regressed package; audit is
recommended as a complementary signal in the Dependabot workflow, not the primary
gate. (e) *Do nothing until identity is fixed* — rejected: the guard and the
path/mechanism widenings need no identity, so they shouldn't wait on it.

**Approved by:** PENDING Wyatt (CTO).

---

## 2026-08-11 — Tree: a standing social-media-manager agent, planning separated from drafting

**Decision:** Create **Tree** (`docs/agents/tree.md`), a standing agent whose
only job is social strategy. It runs **once a week** on Wyatt's account (Opus),
owns exactly one artifact — `social/calendar.md`, always covering the next 14
days — audits the previous week's posts against strategy and metrics, files a
weekly `founder-task` issue for the reach lane APIs can't touch, and never posts
anything. The daily Growth run stops inventing content and drafts what the
calendar says. The operating strategy it applies is a new file,
`docs/marketing/social-strategy.md`, which supersedes `growth-plan.md` §4-6 as
the posting strategy (growth-plan keeps listening, etiquette, UTM, and the
founder-action table). Posts stay **fully automated** — no approval gate is
being reintroduced.

**Why:** Founder-verified audit today: **12 of the last 14 posts open "did you
know"** — the pillar *name* from growth-plan §4 leaked into caption copy and the
drafting prompt's "see posted examples for voice" instruction turned it into a
copying loop. Every Instagram image was a generic era tile. **11 of 12 items in
`social/failed/` are X drafts** that failed with a generic 403 — first thought to
be duplicate-content rejections from near-copied IG siblings, **corrected
2026-08-11 later the same day**: the actual cause was X rejecting each one for
exceeding its real 280-character *weighted* length (all 11 measured 294-373
weighted characters; X counts an autolinked URL as exactly 23 characters
regardless of its real length), not sibling duplication — see
`scripts/social/check-drafts.mjs`'s `weightedTweetLength` and
`docs/marketing/social-strategy.md` §2's "Sibling rule + the X length rule".
And nothing planned around the three things Joey
actually wants: a coordinated push when a feature ships, a monthly re-teaching of
the six site threads (new followers keep arriving and nobody has ever explained
them), and a recurring beat for Mood. The missing piece was not a better prompt;
it was an artifact between "the pillars exist" and "draft something today". A
planning layer is also the cheapest thing in the fleet — one Opus session a
week — and it makes the daily run cheaper by removing the invention step.

**Alternatives considered:** (a) *Just fix the Growth prompt* — rejected, that
is what 2026-08-06 tried for the media half and the same run kept taking the
lazy default; strategy and execution in one 11:00 UTC session means the
strategist is always the person under time pressure. (b) *A daily Tree* —
rejected as pure token waste: a calendar covering 14 days on a weekly cadence
survives a missed run, which a daily planner's output would not need to.
(c) *Reintroduce a founder approval gate on posts* — rejected by Joey outright:
he has a full-time job and the site should mostly run itself; the answer to bad
posts is better planning plus code-level checks, not a human bottleneck.
(d) *Fold social planning into Marjorie* — rejected, she is chief of staff and
already the auditor; an agent auditing its own plan is the failure mode every
charter in this directory is written against.

**Approved by:** Joey

## 2026-08-11 — Social image posture: screenshots and cards first, vetted real photos allowed, clickability over caution

> **SUPERSEDED 2026-08-12** by "The Taylor-photo standard" at the top of this
> log. The ladder below is no longer in force — a real photograph of Taylor is
> now the default and era tiles and designed cards are out of the feed. The
> **rights bars in this entry still stand**; only the ordering changed. Kept
> for the record of what was tried and why it did not hold.

**Decision:** Social images come from a four-rung ladder, in order: (1) **site
screenshots** (`scripts/social/capture-screens.mjs`), (2) **designed cards**
(`scripts/social/render-card.mjs`), (3) **clearly-safe real photos** — only ones
already vetted into the Vault carrying a real photographer/outlet credit, or a
vetted asset under `apps/web/public/social/library/` — and (4) generic
`/eras/<id>.png` era tiles as a **last resort**, requiring an explicit
`mediaKind: "era-art"` field plus written justification. Bounded risk tolerance
on rung 3: no paparazzi or private-setting shots, no watermarked images, no fan
edits without the creator's permission, credit carried into the caption where
the format allows, designed cards never reproduce lyrics, and takedown-on-request
honoured without argument. **Clickability is priority #1** — a rights-clean but
boring tile is the failure we are correcting, not the safe default.

**Why:** The 2026-08-06 decision correctly demoted era tiles but left the
alternative as "go find a real photo", which is the most legally fraught and most
laborious option — so the runner kept defaulting back and the grid stayed a
repeating slideshow. Screenshots invert that: they are unambiguously ours, cost
nothing in rights, are trivially generated, and *show the product*, which is the
entire purpose of the account. Cards cover the text-forward posts screenshots
can't. Real photos stay available because some moments genuinely need the real
image, but the pool is restricted to what Karen's integrity engine has already
scanned rather than the open internet.

**Alternatives considered:** (a) *No real photos at all* — rejected by Joey; some
posts need the actual photograph and a blanket ban would flatten the account into
UI screenshots. (b) *Open photo sourcing with per-image human review* —
rejected, that reintroduces the approval gate Joey just removed and is the exact
bottleneck he asked us to design around. (c) *Keep era tiles as the default and
just add more of them* — rejected: 12 files can't carry a daily account, which is
what produced the repetition in the first place.

**Approved by:** Joey

## 2026-08-11 — Auto-merge allowlist extended to `apps/web/public/social/**`, gated by the draft checker

**Decision:** Add `apps/web/public/social/` to the allowed prefixes in
`.github/workflows/auto-merge-content.yml`, so a Growth drafting PR that commits
a screenshot, a designed card, or a vetted photo alongside its queue items lands
on green like a queue-only PR. The gate that replaces the human look is
`scripts/social/check-drafts.mjs`, which runs before the PR opens and enforces
the media rules (Instagram media required, era art only with an explicit
`mediaKind: "era-art"` justification, no banned openers, no opener-pattern reuse
inside 14 days, sibling copy >20% different). The `hold` label still blocks
auto-merge for anything a run wants a human to see, and `SOCIAL_FREEZE` remains
the total kill switch. (Implemented: `scripts/social/check-drafts.mjs` and the
workflow's `check-drafts` job landed in PR #1900. The allowlist entry itself
took two attempts — PR #1902 merged the same day with an unrelated allowlist
refactor whose own regression test briefly asserted the opposite of this
entry, so round 1's version of this change was dropped pending Wyatt's
sign-off; the "Approved by" line below records that sign-off and
`fix/social-image-automerge` lands the reinstated allowlist entry + per-file
constraints. Until that PR merges, image PRs keep waiting for a human merge,
which is the safe direction to fail.)

**Why:** This directly reverses the "alternatives considered" note in the
2026-08-06 entry, which rejected exactly this extension on the grounds that "a
bot-selected image landing on the live profile with zero human eyes on it is a
bigger risk than a caption is". Two things changed. First, the reasoning assumed
bot-selected *photographs*; the default image is now a screenshot of our own site
— there is no third-party rights question and nothing to review. Second, the
2026-08-06 posture was tested for five days and produced the opposite of its
intent: rather than a founder quickly merging photo PRs, the drafter avoided
committing images at all and kept using era tiles, because that was the only path
that auto-merged. A rule that makes the good behaviour slower than the bad
behaviour selects for the bad behaviour. And the premise that a human sees these
images is already false in the general case — captions ship unread since
2026-07-25.

**Alternatives considered:** (a) *Keep the human merge for images* — rejected for
the reason above: it is the friction that caused the failure it was meant to
prevent. (b) *Allow only `apps/web/public/social/library/`* (pre-vetted assets)
— appealing, but it blocks the screenshot path, which is the whole point, since
screenshots are generated per-post and can't be pre-vetted. (c) *Auto-merge
screenshots and cards but not photos* — rejected as unenforceable at the
workflow level: the allowlist sees paths, not provenance; the checker is the
right place for that distinction and already carries it.

**Approved by:** Joey; Wyatt (verbally, relayed by Joey 2026-08-11 evening —
resolves the same-day conflict with #1902's regression test)

---

## 2026-08-11 — Dependabot: bump `nanoid` + re-apply `brace-expansion`; ACCEPT `image-size` and `uuid` with documented reasoning

**Decision (PENDING Wyatt's approval).** Of the six open Dependabot alerts,
three are fixed here and two are accepted, not fixed (the sixth is a second
advisory on the same `image-size` version). Reachability was checked per
package (`docs/agents/paul-blart.md` step 1), not assumed from severity.

### Fixed: `brace-expansion` 5.0.7 → 5.0.9 — AND A PROCESS BUG BEHIND IT

Two high advisories (GHSA-mh99-v99m-4gvg, GHSA-rgw5-rvv9-x895; both
unbounded-array DoS, `A:H` only). Straightforward: the requiring range is
`^5.0.5`, so `npm update brace-expansion` is the whole fix.

**The part worth Wyatt's attention is why it came back.** PR #1893 already
bumped this to 5.0.9 on 2026-08-11. PR #1903 (`social(images)`) then merged a
regenerated `package-lock.json` built from a base predating #1893, which
reverted the entry to 5.0.7 and re-opened both alerts (they were re-created at
16:57Z the same day). Nothing in CI noticed: no gate compares the lockfile
against known advisories, so a security bump can be silently undone by any PR
that happens to run `npm install`.

**Left for Wyatt** (not done here, it changes CI): add a lockfile-regression
gate — the cheapest version is `npm audit --audit-level=high` on the merge
result, or a check that no dependency version *decreases* relative to `main`.
Without one, this will recur; it is a property of the merge order, not of the
people involved.

### Fixed: `nanoid` 3.3.16 → 3.3.18 (GHSA-2v37-7h3g-55p8, high)

Lockfile-only bump, no `package.json` change — `postcss` asks for `^3.3.16`
and 3.3.18 already satisfies it, so `npm update nanoid` is the whole fix.
Build-time only (`postcss` ← `next` and `apps/web`); the vulnerable path is a
custom generator called with `size: 0`, which nothing in this repo does.

### Accepted: `image-size` (GHSA-w3rx-r6r6-pgpr + GHSA-5p2g-fcmc-qvqq, both high)

**There is no patched version — the advisories cover `<= 2.0.2`, which is
latest.** So this is a reachability decision, not a bump.

- **What pulls it in:** `image-size@1.2.1` ← `metro@0.84.4` ← `react-native` /
  `expo`, i.e. the **React Native bundler** in `apps/mobile`. It is listed
  under `dependencies` (which is why Dependabot labels the scope "runtime"),
  but metro is build tooling: it runs on a developer's machine or an EAS build
  server, never in a request path.
- **Not in the web app at all.** Nothing in `apps/web`, `packages/*` or
  `scripts/` imports `image-size` (only the lockfile mentions it). The website
  is Next.js; metro never runs for it. `npm run build` does not invoke it, and
  no CI workflow builds `apps/mobile`.
- **What metro uses it for:** reading the dimensions of image assets it is
  bundling. In this repo that input is `apps/mobile/assets/` — three PNGs we
  authored (`icon.png`, `adaptive-icon.png`, `splash.png`). There are **zero**
  `.icns`, `.jxl`, `.heic`, `.heif` or `.avif` files anywhere in the repo, and
  those are the only three parsers the advisories touch.
- **Impact if it did fire:** both are `C:N/I:N/A:H` — an infinite loop that
  hangs the Node process. Worst realistic case is a hung local or EAS build,
  not a production outage. There is no user-supplied image anywhere in the
  product; the app has no upload path.
- **Who could exploit it:** someone able to commit a crafted `.icns`/`.jxl`/
  `.heif` into `apps/mobile/assets/`. That is repo write access, which already
  implies arbitrary code execution in CI. The advisory adds nothing to that
  threat model.

**Verdict: accept, do not patch.** Pinning changes nothing (1.2.1 is already
the newest 1.x and 2.x is equally vulnerable); an `overrides` to 2.x would
break metro, whose range is `^1.0.2` and whose call site uses the 1.x default
export. Replacing the dependency means forking metro. Re-evaluate when either
(a) upstream ships a fix, or (b) `apps/mobile` gains any path that reads an
image the user supplied — at which point this becomes reachable and urgent.

### Accepted: `uuid` (GHSA-w5hq-g745-h8pq, medium)

- **What pulls it in:** `uuid@7.0.3` ← `xcode@3.0.1` ← `@expo/config-plugins`.
  It generates the object IDs inside an iOS `.pbxproj` during `expo prebuild`.
  Build-time, macOS-only, never shipped.
- **The repo's own UUIDs are unaffected.** The note that "the repo generates
  uuids for content rows" checks out, but those come from **Postgres
  `gen_random_uuid()`** in `supabase/migrations/**`, not from this package. No
  file in `apps/`, `packages/` or `scripts/` imports `uuid` at all — so there
  is no behaviour of the old version for anything to depend on.
- **The advised fix is not available to us.** The advisory wants `>= 11.1.1`;
  `xcode@3.0.1` declares `uuid: ^7.0.3`. Forcing 11.x via `overrides` would
  hand a CommonJS consumer an ESM-only package with a changed API — a likely
  broken `expo prebuild` traded for a medium-severity bounds check on
  `v3/v5/v6` with a caller-supplied `buf`, which `xcode` does not use.

**Verdict: accept.** It clears when Expo bumps `xcode`. Not worth an override.

**Alternatives considered:** `npm audit fix --force` (rejected — it would pull
unrelated majors across the Expo toolchain to satisfy two build-time DoS
advisories); `overrides` for both (rejected per the reasoning above);
suppressing the alerts (rejected — leave them visible, with this entry as the
answer when they resurface).

**Approved by:** pending Wyatt.

---

---

## 2026-08-11 — Security headers: a split CSP (enforce the safe half, report-only the rest) and a permissive `img-src`

**Decision (PENDING Wyatt's approval).** The app shipped with **no** security
response headers. It now sends HSTS, `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and **two** CSP
headers, defined in `apps/web/lib/security-headers.mjs`:

1. **`Content-Security-Policy` (enforcing)** — `frame-ancestors 'none'`,
   `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`. Nothing else.
2. **`Content-Security-Policy-Report-Only`** — the full resource policy
   (script/style/img/font/connect/frame/worker/manifest), reporting to
   `/api/csp-report`.

**Why split.** The site is embed-heavy and hotlinks images from ~500 distinct
third-party hosts, a set that grows with every content PR. A single enforcing
policy is a loaded gun pointed at content: the first new image host silently
blanks a photo, and nobody notices for a week. The split lets us have the
controls that *cannot* break a page today, while learning what the real site
loads before anything becomes fatal. The four enforced directives were chosen
because none of them governs loading a resource — a unit test asserts the
enforced policy contains no fetch directive at all, so no future content can be
broken by it. `frame-ancestors` has to be in the enforcing header specifically:
browsers ignore it in a report-only policy.

**Why `img-src` stays permissive (`'self' data: blob: https:`) even after the
flip.** An allowlist of ~500 hosts is a maintenance trap with a silent failure
mode, and it buys very little — an image URL is not a code-execution vector.
`https:` keeps the guarantee that actually matters (no plaintext image loads).
Being honest about this beats a policy that looks strict and gets widened in a
panic the first time a page goes blank.

**What `script-src` does and does not buy.** It carries `'unsafe-inline'`,
because Next's hydration bootstrap and the JSON-LD block are inline scripts
whose content changes every build. Removing it needs a per-request nonce, which
in the App Router means middleware, which opts every page out of static
generation — a bad trade on a 100% prerendered content site. So `script-src` is
a host allowlist, not an XSS control. Acceptable today because the app renders
no user-supplied HTML anywhere (feedback text goes to GitHub, never back into a
page). **If that ever changes, this directive needs the nonce.**

**Not done deliberately:** `preload` on HSTS (submitting to the browser preload
list is effectively irreversible — Wyatt's call, not a side effect of a headers
PR), and `upgrade-insecure-requests` (no http:// subresources exist to fix, and
content carries a few http:// source links to old archives we don't want to
risk rewriting).

**How to flip report-only → enforcing:** watch `/api/csp-report` across the era
reader, moment detail, Taylor's Version and Mood surfaces for a quiet period,
fold any legitimate host into the lists, then pass
`enforceResourcePolicy: true` from `next.config.mjs`.

**Alternatives considered:** (a) one enforcing policy from day one — rejected,
silent content breakage; (b) nonce-based `script-src` via middleware — rejected,
costs static generation for XSS protection the threat model doesn't need yet;
(c) a real `img-src` allowlist — rejected, unmaintainable at ~500 hosts.

**Approved by:** pending Wyatt.

---

## 2026-08-26 — Resource CSP flipped from Report-Only to enforcing (#1975)

**Decision.** `apps/web/next.config.mjs` now calls `securityHeaders({ ...,
enforceResourcePolicy: true })`. The resource directives
(`script-src`/`style-src`/`img-src`/`font-src`/`media-src`/`connect-src`/
`frame-src`/`worker-src`/`manifest-src`) that shipped as
`Content-Security-Policy-Report-Only` since #1935 (merged 2026-08-12) are now
sent as the single enforcing `Content-Security-Policy` header, merged with the
four directives (`frame-ancestors`/`base-uri`/`form-action`/`object-src`) that
were already enforcing.

**Why now.** The 2026-08-11 entry above set the bar: a quiet
`/api/csp-report` window plus every legitimate host folded in.
- Vercel production runtime logs (`swift2-web`, `prj_sn7u2Wn8TCFpVMGhVoBCpC6ImmsL`)
  for the trailing 24h (the plan's full retention window) show real traffic
  across `/`, `/vault/tier0`, `/vault/current/tloas`, `/vault/live-theories`,
  `/privacy`, `/terms`, `/opengraph-image`, `/_next/image`, `/api/mood`,
  `/api/clown` — 471 requests total — and **zero** hits to `/api/csp-report`
  and zero `warning`/`error`-level log lines. The report sink has been live
  14 days (since #1935); only the last day is queryable on the Pro log-
  retention plan, but a full day of real embed/image/API traffic reporting no
  violations is direct evidence, not an absence of instrumentation.
- Static check (`apps/web/lib/no-html-sink.test.ts`, added in #3174) asserts
  the only `dangerouslySetInnerHTML` in `app/`+`components/` is the static,
  hardcoded JSON-LD block in `app/layout.tsx` — the invariant the 2026-08-11
  entry's `script-src` reasoning depends on.
- No host-list changes were needed: `FRAME_SRC`, `VERCEL_ANALYTICS`, and the
  `'self'`-scoped `connect-src`/`img-src https:` policy already covered
  everything a manual pass over the embed components and `next/image` config
  found.

**What did not change.** `script-src` still carries `'unsafe-inline'` and is
still a host allowlist, not an XSS control, per the 2026-08-11 entry's
reasoning — enforcing it does not add nonce-based script protection. If the
app ever renders user-supplied HTML, that entry's nonce/middleware trade-off
needs revisiting.

**Verification:** `next build && next start`, loaded `/`, a moment/era
detail page and `/privacy` with Chrome devtools open — zero console CSP
errors, all embeds/images/fonts loaded. `npm test --workspace=@swift2/web
-- security-headers` and `npm run typecheck --workspace=@swift2/web` both
green.

**Approved by:** the owner (Decision Authority — non-product, technical
change, no new secrets/infra/spend).

---

## 2026-08-11 — Third-party embeds are click-to-load, without exception

**Decision (PENDING Wyatt's approval).** Every third-party embed on the site
mounts only after the reader opts in. YouTube (`MomentVideo`, `MoodSongCard`)
and Spotify (`EraMedia`) already worked this way; `MomentSocialPost`
(Instagram) and `SpotifyCompare` (two Spotify players side by side) did not,
and now do.

**Why:** an eager embed hands the visitor's IP, user-agent and referring URL to
Instagram/Spotify before the visitor has asked for anything. `loading="lazy"`
does not fix this — it defers the load, but any reader who scrolls to the
component still pays, and `SpotifyCompare`'s desktop layout puts both players
in the viewport together.

**Tension this resolves.** `MomentSocialPost` was deliberately made eager on
2026-07-21 on founder direction: *"can we see the post on our page? ... The
intent is to have a seamless flow in the app, not just push users over to
instagram."* That intent is preserved — the post still renders **inline, on our
page**, and the "Open on Instagram" link stays a secondary affordance. What
changed is that it costs one tap. **Wyatt should confirm he's happy with that
trade**, since it partially walks back his own direction.

**Approved by:** pending Wyatt.

---

## 2026-08-11 — Content auto-merge scope: one allowlist file, and a CI guard that fails when it drifts

**Decision (PENDING Wyatt's approval — this changes merge authority).** Three
changes to `.github/workflows/auto-merge-content.yml`:

1. **Widen the allowlist by three paths.** `theories.generated.ts`,
   `videos.generated.ts` and `song-moods.generated.ts` join
   `content-vault.generated.ts` and `tracks.generated.ts` as auto-mergeable.
2. **Move the allowlist out of the workflow** into
   `.github/content-automerge-allowlist.txt`, which the workflow fetches from
   `main` at run time via the API (never from the PR head, so a PR still cannot
   widen its own gate). One source of truth, no copy to fall behind.
3. **Guard it in CI.** `npm run check:automerge-allowlist` (new, in `build`)
   fails if any `apps/web/lib/longlive/*.generated.ts` is neither allowlisted
   nor on an explicit reasoned exclusion list, if any entry points at a path
   that no longer exists, or if the list gets re-inlined into the workflow.
   `scripts/lib/generated-content.mjs` is now the single manifest of generated
   artifacts, shared with `check:generated`.

**Why:** `apps/web/lib/longlive/` grew from two generated files to five; the
workflow's hand-typed list stayed at two. Every content PR touching theories,
videos or song moods hit the "non-content path" branch — which prints a line
and `exit 0`s, so the check reported SUCCESS. PRs #1891 and #1762 (a theory
seed plus its regenerated vault) sat open a week with nothing appearing wrong.
The three missing entries were the symptom; the defect was a duplicated list
that could desync with no signal.

**What this does and does not widen.** All five files are pure functions of
`supabase/seed/**` — each sync script writes its output wholesale from the
seeds, and `check:generated` already fails CI if any of them differs from a
fresh regeneration, so none can be hand-authored. A PR that regenerates one is
therefore exactly as reviewed as the seed edit that caused it, which was
already auto-mergeable. Nothing else moves: `apps/web/public/**` and all app
code still wait for a founder (see the 2026-07-28 entry — a bot-picked image
gets human eyes).

**Observability.** "Correctly declined" and "misconfigured" used to look
identical: one line in a log, exit 0. Declining stays exit 0 — a mixed
app-code PR legitimately is not auto-mergeable and must not fail its build —
but every run now writes a verdict to the job summary (`enabled` / `declined` /
`held` / `frozen` / `BROKEN GATE`), lists *every* offending path rather than
the first, and prints the allowlist that was actually in effect. A stale gate
is now visible in the summary of the PR it stranded. A gate that cannot be
read or does not parse is the one case that exits non-zero; `build` is the only
required check, so that goes red without blocking anything.

**Alternatives considered:** (a) just adding the three lines — rejected, it
fixes today's symptom and leaves the drift mechanism intact; (b) keeping the
list inline and having CI diff the workflow YAML against a manifest — honest,
but it detects duplication rather than removing it, and YAML-parsing a shell
heredoc in a checker is its own rot risk; (c) deriving the allowlist from the
sync scripts' outputs at run time — rejected, it would make the gate widen
itself automatically, and *what may merge unreviewed* must be an explicit human
edit. The chosen shape keeps the policy hand-written in one obvious file and
makes CI prove it stays complete.

**Known gap:** the guard proves the allowlist *covers* every generated
artifact. It cannot judge whether a path *deserves* to be auto-mergeable —
adding `apps/web/` to that file would pass CI. That is why the file carries a
merge-authority warning header and why this entry exists.

**Who approved:** proposed by Claude; **needs Wyatt's sign-off before merge**,
as a policy change rather than a config fix.

---

## 2026-08-11 — Queue exclusions are label-based and self-reporting, never hardcoded

**Decision:** No agent prompt may exclude work by issue number. Exclusions are
labels (`kevin-skip`, `cie:safety`, `cie:escalate`), every `kevin-skip` carries
a reason and a review date in a comment on the ticket, and a deterministic daily
sweep (`scripts/ops/unowned-sweep.mjs`) re-lists every parked ticket with its
age. Separately, any issue opened with zero labels is auto-stamped `needs-triage`,
which Kevin S3 now honours regardless of author.

**Why:** Kevin's Stream 1 prompt subtracted a hardcoded set
`{194,203,206,298,301,153,137,138}` from 2026-07-14 (introduced wholesale in the
cloud-routine migration #520 with no rationale, no expiry, no tracking ticket).
Those 8 tickets were unowned by construction — one was the PhotoDNA/NCMEC CSAM
ticket, and five were watermarked-image fixes of a class Kevin had already fixed
successfully elsewhere. Every scanner in the fleet pulls its queue with a filter,
and nobody owns the complement of a union of filters: the same audit found 17
open issues no scanner's filter reached at all. The individual tickets were never
the bug; the silent, permanent, unreviewable exclusion was.

**Alternatives considered:** (a) Just delete the 8 numbers — rejected, the next
agent adds nine more; nothing structural changes. (b) A `--check` CI gate that
fails `build` on any unlabeled issue — rejected, a human opening an issue must
never turn `main` red. (c) A new triage agent — rejected, this is a deterministic
set operation and CLAUDE.md rule 8 says codify it, not spend tokens on it.

**Approved by:** Wyatt (CTO) — pending PR review.

## 2026-08-11 — `needs-manual-a11y` gates the sign-off, not the build

**Decision:** The label means "the *pass criterion* cannot be asserted by axe or
a scripted probe." A fully-specified code fix is never blocked on
assistive-technology availability: it ships, and the AT confirmation happens on a
batched founder checklist (`docs/a11y-manual-queue.md`) run per milestone and
before go-live. #657/#660/#1206 lose the label; #834/#835 keep it for their
genuine residual but are buildable now.

**Why:** The queue stood at 5 open, 0 ever closed, since the label was created on
2026-07-15. All five were found by a scripted probe or a named axe rule and carry
an exact file, line and fix — none needed AT to know what to do. The label was
carrying three meanings at once ("AT needed to find it", "AT needed to confirm
it", and — as Austin's fence read it — "do not build it"), so five specified
fixes sat still for four weeks.

**Alternatives considered:** (a) Charter an agent to do AT testing — rejected,
emulating a screen reader and calling the result a pass is worse than an empty
queue because it is not obviously empty. (b) A standing weekly AT chore —
rejected, nobody will do it; batching per milestone amortises the expensive
setup against a moment that already commands attention.

**Approved by:** Wyatt (CTO) — pending PR review. Laura's charter edit included;
the matching one-line Austin charter change is handed to that charter's owner.
---


## 2026-08-06 — Instagram profile was a repeating slideshow: real-photo default, code-level guard

> **SUPERSEDED 2026-08-12** by "The Taylor-photo standard" at the top of this
> log. Demoting era art to a last resort was this entry's whole mechanism, and
> it did not hold — the last resort was taken 17 times out of 17. Era art is
> now banned from the feed outright. Kept as the first of the two failed
> demotions that argued for removal.

**Decision:** Fix the Growth desk's drafting instructions so Instagram posts
default to a real, dedicated photo of what the post is about, with generic
era-cover art (`/eras/<id>.png`) demoted to a last resort — plus a code-level
guard in `scripts/social/lib/queue.mjs`/`post-queue.mjs` that blocks a queue
item from posting if its only photo is era art already used in a recent
Instagram post, rather than relying on the instruction alone.

**Why:** Joey flagged the live profile as "very broken" from a screenshot
showing the same handful of images cycling. Investigation found every single
Instagram post ever made (17/17, back to the account's first real post) used
generic `/eras/<id>.png` era-cover art — never a real, specific photo — even
though real dedicated photos exist and are demonstrably usable (see
`apps/web/public/social/2026-07-17-electric-lady-*.png`, the one time this
was done right; nothing since replicated it). With only 12 distinct era-cover
files and the current/recent eras drawing disproportionate coverage, the
account's grid visibly repeated 2-3 images. Not a code crash — the posting
pipeline (`scripts/social/lib/platforms.mjs`) correctly sends whatever
`media` path a queue item specifies; the bug was the drafting runner always
taking the documented "safe default" instead of doing the real photo-sourcing
work. A prompt-only fix wouldn't have held (same lesson as the voice-checker
work the same week: a doc instruction is advisory, a real check is not), so
this pairs the runbook rewrite with an enforced code check.

**Also found, not fixed here (needs a human):** a documented 2026-07-17
duplicate-post incident (`docs/agents/growth.md`) left 2 duplicate Instagram
posts still live — Instagram's API has no delete endpoint
(`scripts/social/delete-media.mjs`), so removing them requires manually
deleting from the Instagram app. Flagging for Joey/Wyatt, not doing it
myself — deleting a live public post is exactly the kind of external,
hard-to-reverse action that needs a human's own hand on it.

**Alternatives considered:** loosening `auto-merge-content.yml`'s allowlist
to include `apps/web/public/**` so photo-sourcing PRs could auto-merge like
queue-only ones — rejected: a bot-selected image landing on the live profile
with zero human eyes on it is a bigger risk than a caption is, so those PRs
should keep waiting for a quick founder merge, same as any other code-adjacent
change.

**Who approved:** Claude, acting on Joey's direct bug report ("something is
very broken with our Instagram posting, please fix").

---

## 2026-07-25 — Cut agent token burn: auto-merge content, autopost social, no self-check-ins

**Decision:** Three linked changes, all approved by Wyatt (CTO) after an audit
of live cloud-routine spend:

1. **Agents never babysit their own PRs.** No `send_later` / self-check-in /
   Monitor re-arming. Every runner prompt now says: do the work, open the PR,
   exit. `docs/agents/runner-prompts/*.md` all carry a "Run discipline" block.
2. **Content PRs auto-merge on green.** New `.github/workflows/auto-merge-content.yml`
   enables GitHub-native auto-merge for PRs whose changed files are confined to
   `supabase/seed/`, `social/queue/`, `docs/audits/`, and the two generated vault
   files. Path-based, not branch-name-based. Escape hatches: a `hold` /
   `cie:escalate` / `founder-decision` label, or the `CONTENT_AUTOMERGE_FREEZE`
   repo variable.
3. **Social posts ship without per-item approval.** `isDue` in
   `scripts/social/lib/queue.mjs` no longer requires `approvedBy`/`approvedAt`.
   Growth charter rails 2 and 3 amended to match.

**Why:** An audit of the routine list found ~208 cloud sessions/day, of which
**~144 (≈69%) were agents re-reading their own unchanged PRs** — hourly loops
whose entire output was "still open, still green, re-arm in 1h". PR #1527 ran
that loop from 18:11Z hourly; #1528 for 8+ hours. Nothing in any prompt file
asked for this; the agents self-armed it. The root cause was not monitoring —
it was **merge latency**: all nine open PRs were green and clean, waiting on a
human. Auto-merge removes the thing they were waiting for at zero token cost,
and the discipline block stops the behaviour recurring. The social change is the
same argument applied to the queue: drafts were sitting approved-but-unshipped
for the same human-availability reason.

**What we are accepting:** content and social copy now reach longlivets.com and
the real @longlivetscom accounts with no human read. `build` (which runs
`validate:content`) still gates every merge, `SOCIAL_FREEZE` and
`CONTENT_AUTOMERGE_FREEZE` are instant no-PR kill switches, and the per-platform
caps are unchanged. But the mechanical checks do not cover judgment — notably
Rumor Desk's privacy redlines (security arrangements, health, minors), which are
prose rules no CI job can enforce. Wyatt was shown this specific exposure and
chose to include `content/rumor-desk-*` in auto-merge anyway. If a redline
violation ships, the fix is to add a deterministic checker for it in
`scripts/content-engine/`, not to restore a human gate that was not being
exercised in time to help.

**Alternatives considered:** (a) Keep human merge, just widen the check-in
interval — rejected: still pays a cold-boot cloud session per poll to learn
nothing, and leaves merge latency, the actual cause, in place. (b) Auto-merge by
branch-name prefix — rejected: a bot can name a branch anything, so a code change
on a `content/` branch would sail through; path allowlisting cannot be spoofed
that way. (c) Exclude Rumor Desk from auto-merge — recommended by Claude,
explicitly overruled by Wyatt.

**Approved by:** Wyatt (CTO)

---

## 2026-07-23 — Watchdog alerts weren't reaching anyone; Content Shift had no liveness check at all

**Decision:** Joey asked how to close the gap between "agents are instructed
to leave a memory trace when something goes wrong" and "that trace reliably
exists." Investigation, prompted by Content Shift and Marjorie's brief both
going silent for multiple days: `watchdog.yml` was already correctly firing
a "no Founders' Brief" alert every single day since 07-20 (#947, #1177,
#1203, #1224) — all four sat open, uncommented, because they only relied on
GitHub `@sffan15-sys` / `@wjduvall-cmd` mentions, which `brief-mailer.yml`'s
own header already documents don't reach the founders' real inboxes (bot
identities, not monitored accounts). Separately, Content Shift — a
Wyatt-account cloud routine with no GitHub Actions workflow file — was
entirely invisible to the existing cadence check, which only watches
Actions-native workflows; its own charter's "never exit silently" rule was
the only safety net, and it's LLM-prompt-compliance-dependent (the charter
itself documents this exact rule already regressing once before).

**Fix:** (1) every `watchdog-alert` issue now gets a real email via
`scripts/watchdog/send-mail.py` (extracted from `brief-mailer.yml`'s proven
SMTP path — no new credentials needed). (2) Alert issues are now persistent
— one evolving issue per condition (`scripts/watchdog/upsert-alert.sh`),
not a new disconnected one every day. (3) Added a Content Shift liveness
check to `watchdog.yml`: alerts if no PR titled `content(shift): ` has
landed in 30h (its cadence is 17:00/23:00 UTC, so this tolerates one missed
slot). Deliberately scoped to Content Shift only, not all cloud-routine
agents — extending the same check to Nils/Kevin/Karen/Laura/Paul
Blart/Austin/Growth is cheap if/when one of them is actually observed going
dark, not pre-built speculatively.

**Alternatives considered:** a formal per-agent `memory/` directory
(heavier, bigger surface area, not needed to close the acute gap); moving
memory-writes to the front of each agent's own run sequence instead of
detecting externally (still LLM-compliance-dependent, doesn't fix the
"alerts aren't seen" half of the problem on its own).

**Approved by:** Joey (requested directly; flagged for Wyatt's visibility
since it changes agent-fleet monitoring architecture he owns — not gated on
his sign-off, since this only touches this repo's own `.github/workflows/`
and doesn't touch his cloud-routine accounts).

## 2026-07-21 — Growth desk had no scheduled runner; the queue was empty by default, not broken

**Decision:** Joey asked why social media wasn't posting multiple times a day. Root cause: `social-poster.yml` (the shipping half) has run flawlessly every 30 minutes since 2026-07-17 — every run succeeds, because it correctly finds nothing to post. `social/queue/` has been empty since the Electric Lady post on 7/17. Marjorie already diagnosed this exact gap in issue #864 (2026-07-18): the Growth desk's charter (`docs/agents/growth.md`) describes a daily drafting cadence, but comparing against the runner registry (`docs/agents/runners.md`) — Marjorie, Austin, Nils, Content Shift, Kevin ×4, Karen, Paul Blart, and Laura all have scheduled cron routines; Growth had none. The charter existed; nobody was ever assigned the shift. The ticket sat open 3 days because the routine that would have picked it up didn't exist yet — a genuine chicken-and-egg gap, not a mislabeled founder blocker (which #864 itself already corrected once).

**Immediate unblock:** drafted 7 real, sourced queue items (4 content ideas × X/Instagram, one X-only) covering the "on this day" (a genuine dated match — the 2022 HAIM O2 Arena cameo), "era deep-cut" (folklore's 16-hour surprise drop), "did-you-know" (All Too Well 10-Minute Version's chart record), and "product peek" (the site's era timeline scrubber) pillars from `docs/marketing/growth-plan.md` §4. Every claim traces to real Vault content already sourced elsewhere in the repo. Written with `approvedBy`/`approvedAt` deliberately omitted — the poster ignores anything without both (`social/README.md`), so these sit inert until Joey approves each in Slack #social, per the charter's hard rail 2 (drafting is the desk's job; posting is never automatic).

**Structural fix:** added a "Growth — daily draft" row to `docs/agents/runners.md` + `runner-prompts/growth-draft.md`, on **Wyatt's account** (the standing "all scheduled agent spend runs on Wyatt's account" rule) at `0 11 * * *` UTC — one hour before Marjorie's morning brief assembles, so its Growth line reflects a same-morning queue instead of yesterday's. The runner drafts up to 4 new items/run (skipping when ≥8 are already awaiting approval, so it doesn't flood Slack #social faster than founders can triage), does the daily listening scan the charter calls for, and opens a PR for a human to merge — it never sets approval fields and never posts. This is a **spec**, not a live trigger: per `runners.md`'s own cutover process, Wyatt (or his session) still has to actually create the scheduled routine via `/schedule` or the RemoteTrigger API using this file's exact contents.

## 2026-07-20 — Photo-enrichment progress marker: comma-safe JSON, done-state recomputed live

**Decision:** The photo-enrichment worker (issue #762) tracked progress in a
`<!-- photo-done: k1,k2,... -->` HTML comment whose keys were joined by
**commas**. But most moment keys *contain* commas (e.g. `midnights|2024|2|A
record fourth Album of the Year Grammy, for Midnights`), so a split-on-comma
reader shredded them. Switched (Wyatt approved) to a **comma-safe JSON array**
marker, and moved the logic out of per-run prose into a tested module.

**How it works now** (`scripts/content-engine/lib/photo-marker.mjs` +
`scripts/content-engine/photo-queue.mjs`, unit-tested):
- The marker is `<!-- photo-done: ["key", ...] -->` — JSON, so commas/quotes/
  unicode inside keys are safe.
- The persisted marker records **only the subjective decisions**: sparse pages
  (<2 photos) a run reviewed and deliberately left at their editorial maximum.
- Whether any *other* page is done is **recomputed live from the corpus** each
  run (`isPhotoDone`: ≥2 photos, every photo has a `focalPoint`). Already-
  enriched pages therefore can never churn back into the queue.

**Why it mattered:** two failure modes were already happening. (1) **Churn** —
308 of the 449 pages the old marker called "remaining" already had ≥2 photos, so
recent hourly runs were mostly re-marking done pages. (2) **Silent corruption** —
comma-keys recorded by past runs survived only as their first fragment (the
`, for Midnights` tail split off and reordered away), so they re-queued forever.
Same class of bug as the 2026-07-20 duplicate-`focalPoint`-key incident: legal
to the parser, invisible until it isn't.

**Migration:** ran `photo-queue.mjs migrate` over the full #762 comment history —
recovered 369 recorded keys, kept 144 reviewed-sparse (dropped 225 that are
objectively done or stale); 224/697 moments are objectively done and now tracked
live. The rebuilt JSON marker is posted on #762.

**Alternatives considered:** newline-delimited body (also comma-safe, but JSON is
unambiguous and `JSON.parse` is a one-liner); keeping the format and having each
run substring-match whole keys (papers over the corruption without fixing the
churn). Rejected both.

**Follow-up for the founders (not done here):** the pinned PROTOCOL comment on
#762 should point runs at `photo-queue.mjs` and the JSON format; and since the
high-visibility queue is now essentially exhausted (what remains is low-
visibility 1-photo pages), consider winding the hourly cadence down to daily.

**Approved by:** Wyatt (CTO)

## 2026-07-20 — Fashion shopping links: offer a similar alternative instead of skipping unshoppable pieces

**Decision:** Joey asked for shop links across all fashion-tagged content — clothing and makeup, images included, not just what the text names. Scope check: 148 items carry `category: 'fashion'`; only 1 currently has `moment.products`. A large share are custom/couture/runway one-offs (the existing `content.fashion-products` checker already excludes these from its queue on purpose — "no product page exists"), which is a real dead end for an exact link. Joey's instruction: don't skip those — offer a similar alternative instead.

**Schema:** added `isAlternative?: boolean` + `altNote?: string` (<=200 chars, required when `isAlternative` is true) to `Product` (`apps/web/lib/longlive/types.ts`). No DB migration needed — `products` is seed-authored JSON with no Supabase table backing it. `validate-content.mjs` enforces the pairing (an alternative without a note explaining what's different is a hard error).

**UI:** `MomentDetail`'s "Shop the look" block gets a new "Similar style" pill (era-accent outlined, same treatment family as the existing "Sold out" pill) plus the note, on any product marked as an alternative. This was a deliberate call, not a formatting afterthought: presenting a stand-in silently as the literal garment would be misleading fans into thinking they can buy the exact thing she wore, which the whole no-fabrication standard this project holds everywhere else (photos, sources, video IDs) exists to prevent.

**Sourcing rule going forward:** try the exact piece first (verified retailer page, HTTP 200, real product). If it's genuinely unshoppable (custom/couture/discontinued and no resale listing), source a real, verified, currently-buyable alternative — same brand's closest current silhouette where possible, otherwise a comparable piece from an accessible brand — never a fabricated or unverified guess. If nothing genuinely similar exists either, skip the garment rather than force a weak match. Makeup gets the same treatment (brand + specific product, e.g., a lipstick shade), same verification bar.

**Scale note:** 148 items is a multi-session project, not a single pass — many moments carry 2-4 separate garments (a red-carpet look plus shoes plus a bag). Working it era by era, starting with `debut.mjs` (smallest file, earliest/foundational era), committing in batches the same way the top-100 career-events project did.

## 2026-07-20 — Significance needed a visual signal, not just a layout floor

**Decision:** Joey asked for a full audit of the top-100 career-events project: does the most-important content actually carry the most weight, and can a scrolling user *tell*? The honest answer was split.

**What was already working:** photo count scales for real — `significance: 'defining'` items average 6.2 photos, `'notable'` 2.3, unmarked items 1.3 (measured across the full 695-item corpus). `assignFeedTiers` (`lib/longlive/feed-tiers.ts`) already guarantees `'defining'` the full-bleed hero card and `'notable'` a floor at the `'media'` tier.

**What was broken:** that layout floor was invisible. `'media'` tier is literally the site's plain default look — a `'notable'` item rendered pixel-identical to any ordinary photo-bearing post that happened to land on the same tier by chance. `grep` confirmed `item.significance` was read in exactly one place in the entire component tree (`EraSection.tsx`'s tier assignment) — nothing rendered it as text, a badge, an icon, anything a scrolling user could actually register. Scrolling users had no way to tell a top-100 moment from routine content unless it was rare enough to earn the hero treatment outright.

**Fix:** a new `SignificanceBadge` component (`components/longlive/SignificanceBadge.tsx`) — a small icon+label pill, same visual grammar as the existing "Unconfirmed"/"Hidden clue" chips in `MomentMeta`. `'defining'` renders filled (reinforcing the hero card it already gets); `'notable'` renders outlined, one step down. Wired into both the feed card (`MomentMeta`, all tiers) and the moment-detail header (`MomentDetail.tsx`). Verified in-browser on desktop and mobile viewport, both card and detail contexts, no console errors — screenshots confirm it reads clearly while scrolling.

**A second, deeper gap found in the same audit:** the content-engine's `content.depth-deficit` checker (Wyatt's Curiosity Engine, 2026-07-18) — the thing that's actually supposed to enforce narrative/photo/source/cross-link depth on `'defining'` items — currently flags **39 of 39 `'defining'` items (100%)** as under its own bar, overwhelmingly on narrative word count (many sit at 100–200 words against a 260-word floor). This predates this session's content rounds (none of Tier 2/3 touched `'defining'` items) and its designed remediation path (Lex + the Answerer, run by the RemoteTrigger fleet) has only cleared 1 of 39 since the checker shipped. That's Wyatt's system and cadence to speed up or not — flagged to the founders rather than hand-written over by this session, which would risk duplicating or conflicting with fleet-owned PRs.

**Also fixed — the routing gap that let this happen twice:** `visibilityScore()` (`scripts/content-engine/lib/visibility.mjs`), which decides what counts as "high visibility" for `photo-sparsity` and other checkers, scored purely on era recency / category / title keywords — it had no idea `item.significance` existed. A `'defining'` or `'notable'` item could dodge every depth/photo checker in the engine just by not matching a keyword heuristic. Now `item.raw?.significance` being set unconditionally routes to `'high'` tier, so the checkers built to keep the most important pages the deepest actually see the pages the top-100 project marked as most important.

**Why not also chase full narrative depth for all 39 `'defining'` items in this pass:** that's the exact job the Curiosity Engine pipeline exists for (sourced research per item, not a mechanical word-count pad) — hand-writing 39 items now would either duplicate that fleet's queue or ship un-researched filler, both worse than surfacing the real number and letting the fleet (or an explicit follow-up session) work the queue properly.

## 2026-07-19 — Tier 3: positions 71–100, all `'notable'`, extra photo investment

**Decision:** Closes out the top-100 career-events project (`docs/content-ops/top-100-career-events.md`) with its final tier, positions 71–100 — 29 items marked `significance: 'notable'` (position 82 was skipped: confirmed a duplicate of the already-`'defining'` Miss Americana item). Same bar as Tier 2: each judged against the doc's own "would a fan remember this" test rather than applied mechanically; all 29 cleared it (real chart/venue/industry records, genuine cultural moments, or well-documented firsts) and none were force-fit to `'defining'`.

The 29 span: Billboard's youngest-ever Woman of the Year, the "This Sick Beat" trademark filing, the Seattle "Swift Quake," the MCG's 96,000-a-night shows, all four Wembley/masters/streaming/chart records that anchor TTPD's back half (Eight nights at Wembley, the $2B tour gross, the 7th AOTY nomination, the Hot 100 top-14 sweep, 7 more VMAs, the Eras Tour Book's print record), the Grammys-and-leaves-with-neither night, the Karlie Kloss road trip, the Times Square Harry Styles kiss, All Too Well's first solo piano performance, the first-ever Hot 100 No. 1, the Red Tour's country-touring record, reputation outselling the rest of the chart combined, the 23-AMA-wins record, the Rolling Stones attendance record, the LWYMMD YouTube record, the Katy Perry olive branch, breaking political silence on voter registration, the Fearless Tour's 30-second sellout opener, 11 weeks at No. 1, first woman to headline and sell out Gillette Stadium, CMA Entertainer of the Year at 19, hosting SNL, and the TLOAS-era cluster (the Grammy-eligibility miss by 34 days, the 4.002M debut week, the Luminate crown, the Songwriters Hall of Fame induction, the Vancouver finale stream, the NYT songwriters profile, and the 2025 Spotify record).

**Photo depth — the one deliberate change from Tier 2:** Joey asked explicitly for more photo investment on this pass than Tier 2 got ("especially pics"). Re-challenged every thin (1-photo) item with a fresh search rather than leaving Tier 2's lighter touch in place: added a second verified photo to the Swift Quake item (a fan-shot Lumen Field crowd photo via WWU News), added two verified Wikimedia Commons photos of the artists who beat Red at the 2014 Grammys to that item, and found a second, previously-unused Commons frame from the same June 5, 2010 show for the Gillette Stadium item (also fixed a photographer-credit typo — "Mealtedheadaches" → "Meltedheadaches" — introduced in an earlier pass on the same photographer's other Fearless Tour credits). Rejected one wrong-event photo outright (a Hollywood Reporter frame captioned "Billboard Woman of the Year 2011" that visual inspection showed was actually a different Billboard Music Awards event in Las Vegas). Every other thin item got a real, documented re-check — 2018 AMAs, the Toronto Eras Tour dates, Melbourne MCG, CMA 2009, the SNL monologue, the political-Instagram-post item — and stayed at 1–2 photos because Commons/press genuinely has no additional coverage of that exact moment (documented inline on each, same pattern as the 2026-07-18 photo-enrichment passes). Not every item needed the push: several (91, 96–98, etc.) already carried 2+ verified photos from earlier rounds.

**Delegation note:** ChatGPT/Codex remains exhausted (resets 2026-07-25); direct Claude research, same as every round since PR #865.

## 2026-07-19 — Tier 2 continuation: positions 51–70, all `'notable'`

**Decision:** Continues the top-100 career-events project (`docs/content-ops/top-100-career-events.md`) past PR #901's 41–50 batch into positions 51–70 — all 20 marked `significance: 'notable'`, none `'defining'`. Judged each against the doc's own caution ("some shouldn't be marked at all") rather than working the list mechanically; all 20 cleared a real "would a fan remember this" bar (chart/industry records, genuine cultural touchstones, or well-documented public firsts), so none were skipped, but none were force-fit to `'defining'` either — that tier stays reserved for Tier 0–1 (positions 1–40).

The 20: the All Too Well Grammy piano performance and its Short Film (both cross-linked to the already-`'defining'` 10-minute-version item), breaking political silence on voter registration, Artist of the Decade at the 2019 AMAs, the Nashville Songwriter-Artist of the Decade and BRITs Global Icon honors, the Eras Tour's Federal Reserve Beige Book mention, the TTPD 7th-AOTY-nomination record, the Eras Tour Book's print-sales record, the Joe Jonas 27-second-call breakup, the Harry Styles Times Square kiss, the Bad Blood video's Vevo record, the Apple Music open letter, the Spotify catalog pull, the Katy Perry olive branch, the Sun's original Joe Alwyn report (cross-linked to the already-`'defining'` breakup item — the relationship's bookends, not new private-life content), her first Vogue cover, the SNL hosting debut, the youngest-ever CMA Entertainer of the Year win, and Billboard's Woman of the Decade.

**Photo depth:** deliberately did NOT chase the 6+ photo floor here — that rule (set 2026-07-19, the entry above) was scoped to `'defining'` items specifically, where the feed's hero-card treatment demands real depth. `'notable'` items keep whatever real, verified photo count they already carry (mostly 1–2, same baseline as the rest of the unmarked corpus) rather than spending equivalent research effort on a lower-visibility tier.

**A caught mistake, for the record:** three `relatedIds` were hand-guessed instead of computed and came back truncated wrong (`...-longest-song-ev` instead of `...-longest-song-ever`; `...-billboard-music-awa` instead of `...-billboard-music-aw`) — caught immediately by `validate:content`'s dead-link check, not by inspection. Fixed by actually running the `slugify()` function against the real title rather than eyeballing a 60-character cutoff by memory.

**Delegation note:** ChatGPT/Codex remains exhausted (resets 2026-07-25); direct Claude research, same as every round since PR #865.

## 2026-07-19 — Resolving the theory-weaving conflict + bulking `'defining'` items to 6+ photos

**Decision:** Two follow-ups to rounds 1-3, both directed by Joey.

**1. Theory-weaving architecture.** `docs/content-ops/theory-weaving.md`
flagged an unresolved conflict: a proposed standard ("weave one sourced line
into a song's existing `moment.context`, no new schema") that contradicts
what's actually built — a dedicated `supabase/seed/theories/<era>.mjs`
table (`kind: theory | easter_egg`, required `confidence`/`outcome`,
`npm run db:seed:theories`, rendered via `theories.generated.ts`) already
seeded with 40 entries across 12 eras. Resolving it: **the seeded
`theories/<era>.mjs` system is authoritative** — it's the one actually
wired into the app. Where a `'defining'` content item's real-world event has
a genuine, already-documented match in that table, weave one sourced
summary sentence into the content item's own `moment.context` (satisfying
the original "the post itself explains it" intent) citing the same sources
already verified in the theory entry — the theory entry itself stays the
system of record, not duplicated wholesale.

The HARD BAN carried over unchanged and un-relaxed: no theory content about
relationships, private life, sexuality, family, or identity, ever, no
matter how well-documented. This excludes weaving theory content into any
of the wedding, engagement, Kelce-official, or Alwyn-breakup items — not a
gap, a guardrail.

Cross-referencing all 31 `'defining'` items (21 from rounds 1-2 + round 3's
10) against all 40 existing theory entries by topic, not by forcing a
match onto every item, found 7 genuine ones:

- Debut arrives → `liner-notes-hidden-messages` (the code tradition starts here)
- Speak Now arrives → `never-grow-up-liner-note-code`
- Fearless (Taylor's Version) first re-recorded #1 → `vault-track-anagram-reveal`
- The snake video that announced reputation → `snake-reclamation`
- reputation Stadium Tour opens → `snake-reclamation` (the Karyn-mascot payoff)
- TTPD's 2am secret-double-album reveal → `ttpd-spotify-library-eggs`
- The Life of a Showgirl arrives → `orange-era-clues`

The remaining ~24 are chart records, business/masters deals, or tour
grosses with no documented Easter-egg/theory attached — inventing one to
hit a count would be fabrication, not depth.

**2. Photo depth.** The original 10-defining-events plan aspired to 5-8
photos per item (matching the two original exemplars, msg-wedding and
showgirl-release-day, both 11+), but that bar wasn't actually enforced —
auditing all 31 found 15 items still at 1-2 photos. Joey's direction: all
`'defining'` items get more than 6 real, verified photos, no exceptions for
"already investigated, stays thin" — prior enrichment-pass comments citing
scarcity get re-challenged, not taken as final, since a harder second look
(different angle: press-kit stills, wire-service archives, official social
posts, not just Wikimedia Commons) usually finds more than an artificial
one-item photo ceiling assumed.

**Why now, not deferred further:** the founder review of round 3 (PR #865)
surfaced that "no artificial cap" (a standing rule since the original
10-defining-events plan) had drifted in practice into "no forcing," which
under-delivered relative to what defining-tier content is supposed to be.

**Delegation note:** ChatGPT/Codex remains exhausted (confirmed retested
this session, resets 2026-07-25) — this work is direct Claude research
again, same as round 3. A second, worktree-isolated Claude subagent is
running in parallel on the next 20 items (Tier 1 positions 32-40 + Tier 2
41-50 from `docs/content-ops/top-100-career-events.md`), following the same
6-photo floor and theory-matching discipline documented above.

## 2026-07-19 — Shoppable links: direct URLs in content, affiliate at one seam

**Decision:** Fashion moments can carry `moment.products` in the seed —
`[{ brand, item, retailer, url, price?, inStock? }]` — where `url` is always
the plain, direct retailer product-detail page and `retailer` is a bare
hostname. Monetization is structurally separated from content: the UI links
every product through ONE function, `buildShopUrl()` in
`apps/web/lib/longlive/shop.ts`, which today returns `url` unchanged. When
affiliate goes live (LTK/RewardStyle, Amazon Associates, Skimlinks), the
wrapping is injected inside that function, keyed by `retailer` — a
one-function code change with ZERO content re-authoring, because content
never stores affiliate URLs. `SHOP_DISCLOSURE` (the FTC line) lives next to
the seam, and shop links already ship `rel="nofollow sponsored noopener"`,
correct for both direct and paid links.

**Why:** Affiliate programs churn (deep-link formats, partner tags,
program membership), and hand-rewriting hundreds of seed URLs on every
change would be exactly the rework the cost-discipline rule bans. Storing
the neutral destination and wrapping at render keeps the vault static (no
per-user calls), keeps content PRs mergeable by non-coders, and makes the
affiliate flip reversible.

**Authoring rules (hard):** direct product-detail pages only — never a
search/category page, never a fabricated URL; verify each URL resolves
(HTTP 200) before committing; verified sold-out items get `inStock: false`
(rendered dimmed + labeled, kept for the fashion record).
`validate:content` enforces shape; the `content.product-gap` checker queues
fashion moments that name branded garments but carry no products.

**Alternatives considered:** (a) store affiliate URLs in content — rejected,
re-authoring on every program change + dead links if a program is dropped;
(b) per-retailer link components in the UI — rejected, spreads the seam
across components; (c) a redirect service (`/go/<id>`) — cleanest for
click-tracking but needs a runtime route + link registry; can be added
INSIDE `buildShopUrl()` later without content changes, so deferred.

**Approved by:** built to Wyatt's written directive (scheduled build task,
2026-07-19, which specified the schema, the buildShopUrl seam, the retailer
programs, and the pilot). Joey's product sign-off on the user-facing "Shop
the look" surface is PENDING — requested on the PR, which does not merge
without it. If Joey declines the surface, the data layer and seam keep
(they're invisible without the UI block); the MomentDetail block is the
only piece to revert.

## 2026-07-19 — The rumor tier: structural home for hot-but-thinly-sourced topics

**Decision:** Hot topics with little trustworthy sourcing (the MSG wedding is
the canonical case: no interior photos, no official statement, loud press
coverage) get a structural rumor treatment instead of either a thin page or
reported claims quietly reading as fact. Two data-model additions on the
content seed rows (`supabase/seed/content/**`), both piped through
`sync-longlive-content.mjs` into the static vault:

1. **Per-item `confidence`** — the existing 8 shared levels (mirrors
   `THEORY_CONFIDENCE`; no new enum values, so no shared-types or DB CHECK
   churn). The field existed on `ContentItem` but was never piped or
   rendered loudly; now anything below `CONFIRMED_TIER`
   (`official`/`confirmed_interview`) renders an unmissable banner in
   `MomentDetail` ("Reported — not confirmed" / "Rumor — unconfirmed" /
   "Debunked") naming the reporting outlet (the first `sources` entry —
   keep the reporting outlet first on sub-confirmed items). The qualifier
   travels to every surface: an "Unconfirmed" chip on the era-feed card and
   a `[reported — not confirmed]` marker in outbound share copy — the one
   surface no downstream banner can correct. Confirmed content is unchanged.
2. **`moment.rumors`** — attributed, dated press claims (`claim` +
   `reportedBy` + `reportedOn` + `status` + `url`, optional `note`) rendered
   in a visually distinct "What's rumored" section after the confirmed
   narrative (which gains a "What's confirmed" header). `status`
   (`unconfirmed`/`partially_confirmed`/`confirmed`/`debunked`) lets a
   resolved rumor stay on record honestly instead of being deleted.

Fail-closed everywhere: the generator drops an unattributed/undated rumor and
an unknown confidence; `validate:content` makes both hard errors (trim-aware,
real-calendar-date, both field placements) so a typo can't silently vanish
the label. Rumor claim/note prose feeds the content engine's corpus `texts`,
so redlines/claim-risk/agent review scan it like any other prose. A
deterministic `content.rumor-gap` checker (content engine, latest-news eras
only) flags high-visibility moments with <2 sources and no rumor treatment,
counting only entries the generator would actually ship. Pilot: the wedding
trio (`msg-wedding` rumors, `wedding-gown-dior-anderson` +
`watch-hill-bachelorette-weekend` banners). The 2026-07-04 hard ban carries
over verbatim into the rumors template: no sexuality/family/identity
speculation, ever — rumors are outlet-reported claims about public events.

**Why:** The theories system already keeps era-level speculation honest, but
it is era-scoped, carries the 2026-07-04 hard ban on private-life
speculation, and can't sit inside a moment's page — while the wedding-page
problem is exactly moment-scoped press claims. Reusing the shared confidence
vocabulary keeps one grading language across theories, tour shows, and
moments; a new "rumored" enum value was rejected because it would fork
`THEORY_CONFIDENCE` and require a DB CHECK migration for no expressive gain
(`reputable_reporting` + the banner IS "rumored" presentation). Rumor rules
stay strict editorial: attributed, dated, our words, estimates labeled,
nothing fabricated — rumors must never visually blend into confirmed facts.

**Alternatives considered:** era-level theory entries for wedding rumors
(wrong scope, banned subject matter); a standalone rumors dataset/surface
(new nav surface for little gain; rumors belong on the moment they orbit);
new enum values `rumored`/`speculation` (rejected above).

**DB note:** `confidence`/`rumors` are seed-file-only until a `month_item`/
`moment` migration — same standing follow-up as `slug`/`tags`/`threadIds`/
`significance` (the live site reads seed files first, 2026-07-17).

**Approved by:** pending — implemented on `feat/rumor-tier` for founder
review; the structural direction follows the standing "speculation never
renders as fact" rule (audit §5, 2026-07-04 brief).

---

## 2026-07-19 — Round 3: the next 10 career-defining events, plus a top-100 reference list

**Decision:** Before picking round 3, built `docs/content-ops/top-100-career-
events.md` — a ranked list of 100 real events already present in the seed
corpus, tiered (Tier 0: the 21 items already `'defining'` after rounds 1-2;
Tier 1: positions 22-40, `'defining'`-caliber; Tier 2: 41-70, `'notable'`-
caliber; Tier 3: 71-100, lower priority) so future rounds have a documented
queue instead of ad hoc picks, and so nobody mechanically works down the
whole list — the doc explicitly flags that doing so would dilute
`'defining'` until it stops meaning anything. Round 3 draws from Tier 1
positions 22-31:

1. The snake video that announced reputation (2017-08-21, `reputation.mjs`)
2. reputation Stadium Tour opens to a record crowd (2018-05-08,
   `reputation.mjs`)
3. She leaves Big Machine for Republic — and owns her masters going forward
   (2018-11-19, `reputation.mjs`)
4. folklore makes her the first woman to win Album of the Year three times
   (2021-03-14, `folklore.mjs`)
5. Red sells 1.2 million copies — the biggest week in a decade (2012-10-30,
   `red.mjs`; stands in for the era's arrival — no dedicated release-day
   item exists yet)
6. Lover: the first album she's ever owned (2019-08-23, `lover.mjs`)
7. Speak Now arrives, no co-writers allowed (2010-10-25, `speak-now.mjs`)
8. Time names her 2023 Person of the Year (2023-12-06, `midnights.mjs`)
9. Taylor and Joe Alwyn confirm their breakup after six years (2023-04-09,
   `midnights.mjs`)
10. All 12 tracks debut as the Hot 100's entire top 12 (2025-10-18,
    `the-life-of-a-showgirl.mjs`)

**Why these and not others:** each is either a historic chart/industry
record (3x AOTY, the Hot 100 top-12 sweep beating her own top-10 record), a
direct narrative hinge in the masters/label saga (leaving Big Machine for
Republic is the deal that made every album Lover-onward hers outright,
bracketed by the 2019 sale and the 2025 buyback already `'defining'`), the
visual/cultural launch of an era (the snake video), an album's own arrival
standing in where no dedicated release item exists (Red, Speak Now, Lover),
or a life event with direct downstream narrative consequences (the Alwyn
breakup precedes the Kelce era by five months). 5 of the 10 already had a
`MILESTONES` entry (Stadium Tour, folklore AOTY, Lover released, Speak Now
released, Hot 100 sweep); 4 new entries were added to close the rest
(`m-rep-0`, `m-rep-3`, `m-mid-2a`, `m-mid-3a`) — Red's item deliberately did
not get a new entry since `m-red-1` (Red released, 2012-10-22) already
marks the era's arrival on the scrubber, 8 days before the sales milestone
this item is keyed to.

Cross-linked to each other and to rounds 1-2's items via `relatedIds`,
including two reciprocal backlinks into pre-existing `'defining'` items from
earlier rounds: the Republic move → the masters buyback
(`tortured-poets.mjs`, round 2), and the folklore 3rd-AOTY win → the
Midnights 4th-AOTY win (round 2) is already bidirectional from that side.
`threadIds` opt-in used where it applies (`taylors-version` on the Republic
move and the Lover item; `the-proposal` already covered by the existing
Kelce-official/Alwyn-breakup link).

**Delegation note:** both parallel-work channels established in rounds 1-2
were exhausted going into round 3 — the Claude subagent pool hit its
monthly spend cap during round 2, and `ask-chatgpt.mjs`/`codex exec` (same
OpenAI account, separate billing) hit its own usage limit reviewing round
2's diff, not resetting until 2026-07-25. Round 3's mechanical fields
(`significance`, `relatedIds`, `threadIds`) were done directly rather than
delegated; photo-sourcing for round 3 follows the same direct-research path
once the mechanical baseline is verified and committed.

## 2026-07-18 — Standing grant: Marjorie merges held content-shift PRs herself

**Decision:** `needs-human-review` on a routine Content-desk PR (label
`content-shift`, seed/content files only) is advisory, not blocking.
Marjorie merges that class under her existing envelope — green required CI,
no changes-requested review, no founder hold, reversible by plain revert —
without a per-item founder ask. Post-merge audit (Karen's nightly scan +
Nils's walks) replaces the pre-merge human look; rollback duty unchanged.

**Why:** The label marks PRs whose authoring environment couldn't run Codex
review; founders were merging them unchanged as a formality (#769/#779/#782/
#790). Joey directed the change by email (2026-07-18 06:29 UTC) and, because
merge-authority grants can't vest by email, confirmed it natively the same
day: "Confirmed" on brief #822
(https://github.com/JW-Incorporated/swift2/issues/822#issuecomment-5011423323).

**Alternatives considered:** keep per-item founder merges (rejected —
founder bottleneck on a rubber-stamp class); drop the label (rejected — it
still records that pre-merge Codex review didn't run, which the audit desks
use).

**Approved by:** Joey (CEO) — founder-authored comment on brief #822.

## 2026-07-18 — MOBILE launch gate closed (founder device check)

**Decision:** The MOBILE gate (#634, founder-declared 2026-07-14) is 🟢:
Joey verified the new landing-page front door on his phone — "Checked on
mobile. Good to go." (#634, 2026-07-18 13:13 UTC). Second gate green after
SONGS; any regression reopens via a new ticket.

**Why recorded:** #634 was a founder-declared launch gate; its closure is
the go/no-go trail.

**Approved by:** Joey (CEO), on-device, on #634.

## 2026-07-19 — Round 2: the next 10 career-defining events

**Decision:** Follow-up to the first 10-event pass (same-day, separate PR
`content/ten-defining-events`, #849): Joey asked for the next 10 most
important events after that batch. Picked (again career-wide, keeping
`'defining'` rare):

1. Fearless (Taylor's Version) — first re-recorded album ever to hit #1
   (2021-04-18, `evermore.mjs`)
2. All Too Well (10 Minute Version) — longest song ever to hit #1
   (2021-11-22, `evermore.mjs`)
3. Midnights sweeps the entire Hot 100 top 10 (2022-11-05, `midnights.mjs`)
4. The Eras Tour presale breaks Ticketmaster, leads to a Senate hearing
   (2022-11-15, `midnights.mjs`)
5. A record 4th Album of the Year Grammy, for Midnights (2024-02-04,
   `midnights.mjs`)
6. Super Bowl LVIII appearance — the relationship's biggest mainstream
   crossover moment (2024-02-11, `midnights.mjs`)
7. TTPD's 2am reveal as a secret double album (2024-04-19,
   `tortured-poets.mjs`)
8. The Eras Tour's Vancouver finale — first tour ever to gross $2 billion
   (2024-12-08, `tortured-poets.mjs`)
9. The masters buyback — "All of the music I've ever made... now belongs...
   to me" (2025-05-30, `tortured-poets.mjs`)
10. The engagement announcement (2025-08-26, `the-life-of-a-showgirl.mjs`)

**Why these and not others:** each is a historic chart/industry record
(first re-recorded #1, longest #1 song, entire top 10, 4th AOTY, first
$2B tour), a genuine cultural/political flashpoint (the Ticketmaster
Senate hearing), a mainstream-crossover peak (Super Bowl LVIII), or a
direct narrative resolution of a round-1 event (the masters buyback closes
the Big Machine sale; the engagement is the direct precursor to the
wedding). 4 of the 10 already had a `MILESTONES` entry before this pass
(Hot 100 sweep, TTPD released, Eras Tour finale, engagement announced); 6
new entries were added to close the rest of the gap
(`m-ever-2`, `m-ever-3`, `m-mid-1c`, `m-mid-3b`, `m-mid-3c`, `m-ttpd-3`).

Cross-linked to each other and to round 1's items via `relatedIds` (e.g.
the masters buyback → the Big Machine sale and the first Taylor's Version
#1, closing that loop three items deep; the Super Bowl appearance → the
Kelce-official moment → the engagement → the wedding, the full relationship
arc across both rounds) and `threadIds` opt-ins (`taylors-version`,
`the-proposal`) matching round 1's pattern.

**Parallelization note:** since round 1 established the methodology
(mechanical fields done directly, photo-sourcing delegated to
`ask-chatgpt.mjs`, every candidate fact-checked with both curl and a real
browser `Image()` load before merging — see the 2026-07-18 entries below),
and this round's 10 items span 4 disjoint seed files with no shared lines,
the photo-sourcing step was split into 3 parallel background passes (one
per file group) instead of run serially, at Joey's request.

## 2026-07-18 — Content weighted by real-world significance, not incidental signals

**Decision:** Added `ContentItem.significance?: 'defining' | 'notable'`
(`apps/web/lib/longlive/types.ts`) as an explicit authoring judgment of how
major a real-world event was in Taylor's life. It now drives two things that
previously had no real-importance signal at all:

1. **Depth** — a `'defining'` item gets the same comprehensive-coverage
   exception `music` items already had (`docs/content-ops/editorial-voice-
   and-pipeline.md` § Length discipline), instead of the routine one-line
   cap.
2. **Feed prominence** — `lib/longlive/feed-tiers.ts`'s card-tier system
   (`hero`/`media`/`chip`/`text`) previously inferred "weight" only from
   incidental signals (a real photo, a video, body length) via a pacing
   algorithm designed to break visual monotony, not to reflect importance —
   a routine sighting with several photos could out-rank a defining event
   with fewer. `significance` is now authoritative where set: `'defining'`
   always renders full-bleed hero, bypassing the pacing throttle that
   otherwise spaces heroes out; `'notable'` gets a guaranteed floor tier.
   Items with no significance set (the vast majority) are governed by the
   existing heuristic, unchanged.

Also added a `MILESTONES` entry (`content.ts`) for the wedding
(2026-07-03), which was absent despite being exactly the kind of event that
list exists for — the era's milestone list had stopped at 2025-10-18.

**Schema:** `month_item.significance` column added
(`supabase/migrations/20260718150000_month_item_significance.sql`) for
parity, not yet wired into the sync script's Supabase read path — the live
site reads seed files first (2026-07-17 decision), so nothing consumes that
column today; a documented follow-up, not an oversight.

**Applied to real content this pass:** `msg-wedding` and `showgirl-release-
day` (`supabase/seed/content/the-life-of-a-showgirl.mjs`) are the first two
items marked `'defining'`. Reviewing the other 10 eras for their own
defining events (a breakup, an album release, a major life turn — every era
has a small number) is real content work, explicitly **not** done in this
pass — flagged as follow-up, not silently deferred.

**Why:** Joey and Wyatt discussed this directly (Slack, 2026-07-18) and
agreed importance should drive both depth and visual prominence — "Taylor's
wedding... should not only have 10x more content than any other post, it
should also be more visible when a user is scrolling." Investigated first
rather than building fresh: the codebase already had two independent,
partially-built mechanisms for exactly this (`CardTier`'s hero tier,
`MILESTONES`) that inferred importance incidentally instead of taking it as
input — extending both was more correct and far less code than a new system.

**Alternatives considered:** A numeric 1-10 importance scale (matching the
News/Current pipeline's `news_story.importance`, #468) — rejected for Vault
content specifically: that pipeline's scale feeds an algorithmic ranking
function, but Vault authoring is manual human judgment, and a coarse
two-value scale (plus "unset = routine") is easier to apply consistently
across ~350 items than calibrating a 1-10 judgment call per item, per
`depth-rubric.md`'s existing philosophy of small, discrete tiers over
continuous scores (see its own Wavetop/Active/Quiet rubric). Automating
`MILESTONES` sync from `significance: 'defining'` — deferred; both lists
are hand-curated today and keeping them in explicit sync is a small, real
authoring discipline, not yet worth the code to automate for two data points.

**Approved by:** Joey + Wyatt (Slack, 2026-07-18); implemented same-day per
Joey's direct instruction to build the architecture and apply it to real
content immediately, not just spec it.

---

## 2026-07-18 — News/Current pipeline (V2, #468): schema, cadence, cost cap — DRAFT, pending Wyatt

**Status: draft, built under Joey's explicit "go now, flag him after" direction
on #468** (ticket text: "V2... owner: Wyatt... never preempts V1"). Proceeding
on Joey's word, not silently overriding the ticket's own ownership note —
Wyatt's real review is still owed on the three items below, per the
architecture proposal's own §9 list of what needs his sign-off. Anything here
is one line to revert if he disagrees; nothing here touches the Vault's
runtime path.

**Decision (schema shape):** Adopt `docs/proposals/2026-07-07-news-pipeline-architecture.md`
§4 verbatim — `news_source`, `news_raw_item`, `news_story`, `news_story_source`,
`news_llm_usage`, all `news_`-prefixed, zero foreign keys in either direction
to Vault tables (`era`, `milestone`, `month_item`, `moment`, `track_note`), no
Vault query may join or read `news_*`. `news_story` / `news_story_source`
public-read RLS; `news_raw_item` / `news_source` / `news_llm_usage` service-role
only (pipeline internals, never exposed).

**Decision (cadence):** Hourly GitHub Actions cron, one-shot process (run a
full cycle, exit — no resident worker), `concurrency` group so cycles never
overlap. Matches the proposal's own recommendation (§6) and this session's
2026-07-18 cron-scheduling-contention fix (offset off `:00`/`:30`, the two
minutes already contended by this repo's two `*/30` workflows).

**Decision (cost cap + model vendor):** Model vendor is **OpenAI**, not the
proposal's original "Haiku-class" suggestion — a deliberate deviation, per
Joey's explicit 2026-07-18 instruction to leverage OpenAI tokens for this
build. Cost-cheap model tier (e.g. the `gpt-*-mini`/`nano` class current at
build time), hard daily cap of **100 LLM calls/day** across classify +
semantic-dedupe-assist + verify-flagging combined (durable counter in
`news_llm_usage`, in-process floor so the cap holds even if the DB is briefly
unreachable — Orbit's `claude_usage` pattern, renamed), **≤400 output
tokens/call**, one retry. Cap hit ⇒ deterministic `RuleBasedClassifier`
fallback and the semantic dedupe pass skips — **the pipeline is fully
functional with zero LLM calls**, degraded quality only. No LLM call ever in
a user-request path; all calls are inside the scheduled worker cycle.
**No `OPENAI_API_KEY` secret exists in this repo yet** (checked — neither an
OpenAI nor an Anthropic production API key is configured today) — that's a
founder TX item (new API key, likely new billing), not something built here.
Until it's added, the worker ships and runs **fully on the rule-based
fallback**; the LLM path is wired and ready, not gated behind a future code
change. Worst-case cost, once the key exists, is small multiples of Orbit's
own observed "order of $0.x/day" at a comparable call volume — Swift2's cap
is set *lower* than Orbit's ~200/day since this product is single-subject (no
multi-figure `channels` loop) and volume should track well under Orbit's.
Wyatt's call whether 100/day is the right starting number; it's a config
constant (`packages/shared/src/config.ts`), not a schema commitment — cheap
to retune.

**Why now, not "when scheduled" per the proposal's own §9:** Joey's direct
instruction, 2026-07-18 chat, after being told the ticket names this V2/
filler/Wyatt-owned and V1 is at 1/12 gates green — he chose "go now" over
looping Wyatt in first or waiting. Recorded here so the reasoning isn't lost,
not to relitigate his call.

**Alternatives considered:** Waiting for Wyatt's explicit pre-approval before
any schema/worker code (rejected by Joey's direct instruction — see above).
A lower/higher starting cap than 100/day (100 chosen as a round number
comfortably under Orbit's proven-safe ~200/day, adjustable by Wyatt).
Sub-hourly cadence (rejected per the proposal: cron floor considerations and
no evidence hourly is too slow for this content's news cycle; revisit with
real usage data if it turns out to be).

**Approved by:** Joey (product direction + explicit "go now" instruction,
2026-07-18 chat). **Wyatt's technical sign-off on the three decisions above
is still owed**, per the proposal's own §9 ("Wyatt: approve the `news_`
table shape + no-cross-world-FK rule... cadence... cap numbers/model") — this
entry is the artifact for that review, not a claim it already happened.

## 2026-07-17 — LongLive build sync reads repo seeds, not the Supabase DB

**Decision:** The four LongLive `prebuild` sync generators
(`scripts/sync-longlive-{content,tracks,theories,videos}.mjs`) read the
**repo's `supabase/seed/**` files** as their source of truth. The live-DB
read still exists but is opt-in only (`LONGLIVE_SYNC_SOURCE=db`, seeds as
fallback). The DB seeding commands (`db:seed:*`) remain the way to populate
Supabase for its own consumers (the Tier-0 API path, the future mobile app) —
but the shipped website no longer depends on them.

**Why:** The 2026-07-08 DB-first order failed in production: content PRs
merge seed-file changes, but nothing re-seeded the DB, so every deploy baked
in stale rows — the live site showed month-only dates for weeks after
day-precision fixes landed in the repo (#723, found investigating #682).
Seed files are what reviews approve and what `main` records; building from
them makes "merged = live on next deploy" true by construction, needs no
credentials in the build, and removes an entire class of silent drift.
Alternatives considered: a CI job that re-seeds on merge (rejected: needs a
production write secret in Actions plus deploy-ordering guarantees — the
seed job racing Vercel's build); a build-time staleness warning (rejected:
still relies on a human noticing and acting).

**Approved by:** Joey directed the fix and delegated the mechanism choice
(in-session, 2026-07-17: "make the call... pick the best thing and go").
Flagged for Wyatt's ratification as it reverses a documented architecture
choice; revert is one line per script if he disagrees.

## 2026-07-16 — Founders' main interface: a shared Slack channel

**Decision (Joey, on #673; shape asked for by Wyatt 2026-07-15):** Option A —
**Slack.** One shared channel where both founders talk to the org's agents
and all org traffic lands: Anthropic's first-party "Claude in Slack" app
(@-mention Claude in the channel) plus GitHub's Slack app subscribed to
`JW-Incorporated/swift2` (briefs, PRs, watchdog alerts). Wyatt creates the
channel and installs both apps — agents never create accounts. The email
mailer stays as delivery backup: once the channel is live this supersedes
the 2026-07-11 "briefs by email" decision as the founders' *primary*
interface. #479 (Twilio/SMS wait) is unchanged.

**Why:** Wyatt's ask was a group chat with both founders and the bots.
WhatsApp's official API can't put bots in group chats, so the shape only
exists on platforms with native group-bot support; Slack delivers it with
~30 minutes of founder setup, zero custom build, and $0 at 2-seat scale.

**Alternatives considered:** Telegram group + custom bridge (needs a build
slot that belongs to launch gates); WhatsApp via Twilio (1:1 threads only —
fails the group shape); status quo email + GitHub (remains the fallback
until Slack is live).

**Approved by:** Joey (comment on #673, 2026-07-16 13:22 UTC: "We're going
with slack. Prep everything"); Wyatt (original ask, 2026-07-15 session).

## 2026-07-16 — Founders talk to Marjorie by replying to her emails

**Decision (Joey):** Replying to a brief/delta email is now a real channel
to Marjorie. A deterministic Action (`marjorie-inbox.yml`) reads her Gmail
inbox every 30 minutes, verifies the reply comes from a founder address
with a passing DKIM signature, and relays it onto the brief issue as a
`📧 Reply from <founder>` comment; Marjorie answers at her next run and
her reply reaches the founder via the next mailed brief/delta.

**Authority boundary (the important part):** relayed email is
**conversation-grade, never decision-grade.** Decisions still trace only
to founder-authored GitHub artifacts (checkbox edits, native comments) —
email is spoofable in ways a GitHub login is not, so the high-blast-radius
set (spending, merge/deploy grants, charters, security) can never be
granted by email; Marjorie restates any emailed decision as a bank item
for native confirmation.

**Why:** Joey asked to talk to Marjorie directly; email reply is the
lowest-friction interface he already lives in. Zero AI in the relay; ~30
runs/day of seconds-long Actions time.

**Alternatives considered:** a live chat with Marjorie (rejected for now —
she is a twice-daily scheduled runner, not a resident service; a chat
implies a paid always-on session); founders commenting on GitHub (still
works, still the only decision-grade path).

**Approved by:** Joey (in-session, 2026-07-16).

## 2026-07-15 — Era Secrets: every era entry teaches the fan something new

**Decision (Joey, product call):** Integrate the "Era Secrets" concept —
full research + design in `docs/proposals/2026-07-15-era-secrets.md` —
into the site. Core thesis, Joey verbatim: *"if a fan can learn something
they didn't know, they will ascribe value to the website."* Approved
scope, content-first sequencing: (1) author per-era secrets pools +
liner-note-code eggs into the existing content waves; (2) the **Era
Secret card** — one sourced, obscure, daily-rotating fact as the first
thing inside every era; (3) the **Track Five pill** — the artist-confirmed
track-5 tradition as a badge + cross-era rail in every Track Guide; (4)
later: "How every era ends" thread and secrets-found progress counter.
No runtime LLM anywhere — secrets are seed data on a deterministic daily
rotation (runtime-cost rule upheld).

**Why:** The Track 5 insight generalizes: the catalog is full of
artist-confirmed, fandom-documented patterns (track-13 grandparent
tributes, liner-note codes and the 1989 inversion, the healing-closer
arc, "seven" at seven) that even engaged fans haven't all seen. Surfacing
one at era entry is the cheapest possible proof of the site's depth at
the exact moment a visitor forms their value judgment.

**Alternatives considered:** Quiz/gamification-first (deferred — progress
counter is phase 2); random-per-pageload rotation (rejected — daily
deterministic feels curated and costs nothing).

**Approved by:** Joey (in-session, 2026-07-15: "log them as decisions from
me to integrate into the site"); Marjorie owns run order + routing.

## 2026-07-15 — The "Choose an era" screen becomes the landing page

**Decision (Joey, product call):** The site's first screen is the era
chooser — the existing EraSelector grid design ("Choose an era · Twelve
chapters, newest first"), promoted from a pop-up overlay to a **real
landing page**: the **Long Live** wordmark at the top, the **Eras / Threads
toggle** prominent up there with it, then the era grid. Tapping an era (or
Threads) steps inside the experience as today.

**Why:** New visitors currently land mid-experience and don't know what the
site is — the era/threads switcher is invisible to them (#634, the MOBILE
launch gate). The chooser grid communicates the entire concept in one
glance: twelve eras, pick where to start. It solves first-visit
comprehension *inside* the product, without an explanatory landing page —
which Joey considers against the ethos of good web design and holds only as
the fallback if this doesn't work.

**Alternatives considered:** (a) two-row top nav with the eras/threads
toggle as a full-width second row — Joey's earlier idea, superseded by this
same-day; (b) an explanatory marketing landing page — rejected unless the
chooser-as-landing fails with real users.

**Implementation notes (not part of the decision):** needs real thinking on
returning-visitor behavior (skip straight to their era? show chooser with
"HERE" state?), back-gesture semantics from the chooser, and it naturally
advances SEO/discoverability (#653) by giving the site a real front door.
Tracked in the implementation ticket; this unblocks the MOBILE gate's
design-intent ask (#634).

**Approved by:** Joey (explicit in-session directive, 2026-07-15: "call it
a decision and ask the team to implement it").

## 2026-07-15 — Autonomy expansion: content merges + work self-assignment

**Decision:** Two founder bottlenecks are removed from the daily pipeline:

1. **Content PRs are inside Marjorie's merge envelope.** A PR from the
   Content desk (label `content-shift`, touching only seed/content files per
   that desk's fence) may be merged by Marjorie when the standard envelope
   conditions hold: green required CI, no changes-requested review, no
   founder hold. "Brand voice / public-facing copy" no longer blankets
   routine content work — Karen's nightly integrity scan and Nils's daily
   walks audit content AFTER it ships, and a content merge is a plain
   `git revert` away from undone.
2. **Work is self-assigned.** Marjorie (with Kevin's triage) routes open
   launch-gate and build work directly into desk queues, ranked by cost of
   delay, without waiting for a founder-granted "build slot." A routed item
   counts as greenlit for the receiving desk's queue check. Founders steer
   by veto/comment and by the brief, not by per-item assignment.

**What still requires a founder:** product design intent (what should it
look like / do for users), legal/policy, pricing, spending, auth/secrets/
security, charter changes, and anything a founder has explicitly held. The
decision bank continues to exist for exactly these.

**Why:** The 2026-07-15 pipeline diagnosis showed the org healthy but
stalled at founder gates: finished content PRs sat unmerged for days, four
launch gates went five consecutive briefs waiting for a founder-assigned
build slot, and the founder-facing email channel was down (typo'd
MARJORIE_EMAIL variable, fixed same day) — so the asks never even reached
an inbox. Joey's directive: the system merges content and assigns its own
work; founders monitor via the now-working briefs.

**Alternatives considered:** Keeping founder merges with better nudging —
rejected by Joey: the bottleneck itself was the problem, not its
visibility.

**Approved by:** Joey (explicit in-session directive, 2026-07-15: "I want
the system to merge content and self-assign work without me. We already
approve.")

## 2026-07-12 — Product name and domain: Long Live / longlivets.com

**Decision:** The product's public name is **Long Live**. The website
domain will be **longlivets.com** — Joey is purchasing it now; Wyatt will
get it wired up (DNS/hosting) soon after. This resolves the "name TBD"
placeholder in `CLAUDE.md` and unblocks social-account naming (#518) and
any other naming-dependent work.

**Why:** Joey's call — the shipped reader was already internally called
"Long Live," and this makes it the actual public/company brand rather than
just a feature name.

**Alternatives considered:** None recorded; a direct founder decision, not
a debated option set.

**Approved by:** Joey.

## 2026-07-12 — Absorbed improvements from Joey's external AI review (charters amended)

**Decision:** From the ChatGPT/Gemini assessments Joey commissioned, absorb
four improvements (rejecting prompt-over-charter authority, precondition
skipping, and unbounded in-session loops): (1) reporting-is-not-progress +
idle-reason discipline (a briefs-only day is a failed org day); (2)
empty-queue fallbacks — no desk idles while gates are red (Austin falls back
to launch-gate work; Content Shift flags supply gaps); (3) claim-lease
expiry (24h) + reviews bounded at two rounds with Marjorie as tiebreak for
reversible matters; (4) the completion model — a per-surface coverage
matrix in docs/launch-readiness.md judged against the DEPLOYED site (Nils
now walks the live prod URL; three consecutive clean passes close a
surface), plus a zero-AI daily prod smoke check in the watchdog, and Karen's
nightly wired as a registered runner. Merge/deploy autonomy stays on the
already-approved ladder behind #488 (inertness) + #496 (branch protection),
now prioritized to the top of Wyatt's queue.

**Why:** the external reviews' valid core — close the loop through
merge→deploy→verify, and never let coordination substitute for progress —
without adopting their mechanism (pasted prompts overriding charters), which
is the authority-laundering pattern the provenance design exists to resist.

**Approved by:** Joey (in session, 2026-07-12 — 'Go. Merge it too').

## 2026-07-11 — Build desk autonomous lane (Austin) — approved in direction, activation gated

**Decision:** The Build desk gains an autonomous lane: **Austin**
(`docs/agents/austin.md`), a chartered agent that implements eng tickets
Kevin's triage labels tractable — and only those that also pass the
reversibility criterion (entry below), a semantic change-type allowlist
(no migrations/deps/workflows/API-routes/governance-docs; tests never
weakened), diff bounds (≤5 files/≤150 lines), and founder-or-desk
authorship. Rails: atomic claim (assignment + revalidation), stop triggers
instead of invention, regression test per bug fix, mandatory Codex review
with **no self-rebuttal**, human merge of every PR (v1), 2-attempt ledger,
2 starts/day, WIP limit of 3 open PRs blocking new claims. Autonomy expands
only class-by-class by founder grant (the §5.4 gate) — Austin never merges,
same as every agent. Kevin's charter records the handoff; his
never-auto-code invariant is unchanged (his triage is intake, the founder's
merge click is authorization).

**Why:** #470 — a fully-specified two-line fix — sat unbuilt for hours
because executing the queued tractable backlog was no one's job (gap
analysis: `docs/reviews/2026-07-11-operating-model-gap-analysis.md`, G1).
Design + Codex round: `docs/proposals/2026-07-11-build-desk-autonomous-lane.md`.

**Alternatives considered:** let Kevin auto-code Stream 3 (rejected — his
charter's unattended-loop concern is sound, and mixing triage with
execution removes a check); humans-only forever (rejected — the gap is
structural, not a discipline lapse).

**Approved by:** Joey (direction + commissioning, 2026-07-11).
**Activation gated on:** brief ticks for activate/name/caps **plus two
preconditions from the gap analysis — G3 branch protection enabled and G10
kill switch documented.** Austin runs nothing until those land.

**Activated same day (Joey, #494):** bundle approved; G10 done; **G3 turned
out to be paywalled** (GitHub requires Pro/Team for protection on private
repos — the gap analysis wrongly called it a free toggle). Joey chose
**option C — waive G3 for now — with option A (upgrade the org to GitHub
Team, then enable the ruleset) explicitly wanted later**; the upgrade is
banked as a TX item. Until it lands, "never push main" remains
charter-enforced rather than mechanical — a known, founder-accepted gap.

## 2026-07-11 — Marjorie's T2 gate redefined: reversibility is the criterion

**Decision:** Going forward, if a decision is reversible within a reasonable
window, Marjorie (or the relevant desk) decides it unilaterally and reports
it — founders reverse it after the fact if they disagree. Brief user-visible
exposure before a founder catches and reverses something does **not**
disqualify it as reversible. This is a new, independent route into T1 for
decisions outside the non-ratchetable set (`docs/proposals/2026-07-11-agentic-operating-model.md`
§5.3: product direction/scope, brand voice/public posting, legal/policy,
pricing, spending, merge/deploy authority, charter changes) — that set
remains a hard floor, gated regardless of whether a specific instance seems
reversible, unaffected by this decision.

**Why:** #477 (choice of analytics vendor) got banked as a T2 founder
decision even though switching vendors later is cheap and easy — the
ticket's own text said so. The prior T2 definition mixed named categories
(spec approvals, product direction, policy changes) with "anything expensive
to reverse," so a genuinely-reversible instance still consumed founder
attention because of its category. Joey's directive: define risk by
reversibility, not category — "who cares if a few users see it? The
founders will catch it and reverse it with reasonable timing, and therefore
reasonable damage control."

**Alternatives considered:** Keep the ratchet as the only path to T1
(rejected — requires two identical founder answers before Marjorie can act,
which is slower than a founder just stating the general rule directly, as
happened here). Redefine T2 by category only, tuning which categories
qualify (rejected — reversibility is the actual test Joey stated; recasting
it as category-tuning would drift from what was actually decided).

**Not yet resolved — explicitly not decided either way:** whether this
applies retroactively to items already in the decision bank or already
answered. Joey: "I think I should apply retroactively but I don't know if I
fully understand the implications." Tracked on issue #482; not implemented
until resolved.

**Approved by:** Joey (founder), issue #482, 2026-07-11.

## 2026-07-11 — Agentic operating model v2 (desks, chief of staff, Founders' Brief)

**Decision:** Adopt the desk model: chartered, sandboxed agents
(`docs/agents/`) with artifact-only interfaces; a chief-of-staff agent
(**Marjorie**) that curates a decision bank (`founder-decision` label +
required template) into a **6:00 AM Founders' Brief + 8:00 PM changes-only
delta**; tiered interrupt authority (T0–T3 + TX) with a founder-approved-only
autonomy ratchet and a non-ratchetable strategic set; a non-LLM GitHub-Action
watchdog watching Marjorie; decision provenance only from founder-authored
artifacts. **Merge authority granted by both founders:** autonomous merging
is the standing goal, earned class-by-class behind a deterministic merge gate
(never an LLM), starting with content-fix PRs once a content-inertness check
exists in CI; deploys stay human. **T3 paging:** SMS primary once the
provider account exists (TX item), email until then and as backup. **Growth &
Community desk starts pre-launch** (launch campaign plan, listening baseline,
account-creation lead time); the /marketing command is retired for a standing
marketing agent. **Marjorie also wears the manager hat** (Joey, same day):
deterministic team telemetry (tokens/outcome, no-op run ratio, findings-per-
PR by agent, cycle time, rework, escaped defects) + monthly mini-retros and
end-of-project retros proposing team changes as banked decisions — quality
up, tokens down, every cycle, because this team builds the next app too.

**Why:** founder attention is the scarcest resource; today every agent
interrupts ad hoc and nobody owns the queue. Full design + two-round Codex
debate record: `docs/proposals/2026-07-11-agentic-operating-model.md`
(PR #472); launch-ops work tracked as roadmap L-track.

**Alternatives considered:** pure deterministic digest with no chief-of-staff
(largely adopted as Marjorie's v1 scope and the degraded mode); many always-on
role agents (rejected 2026-07-02, ceremony at 2-person scale); wait for V2
engine (rejected — interrupt tax and intake gap are today-problems).

**Approved by:** Joey (product) + Wyatt (CTO), 2026-07-11 — Wyatt's sign-off
relayed by Joey in session; PRs #472/#463 merged by founders same day.
CLAUDE.md's merge rule is amended only when the gate + CI preconditions ship.

## 2026-07-11 — Clarification: "V1 is Vault-only" defers the automated engine, not recent content

**Decision:** The 2026-07-03 "V1 scope is Vault only" decision (below) means
the **automated** ingestion/clustering/ranking/notification engine (the
News/Current pipeline in `docs/proposals/2026-07-07-news-pipeline-architecture.md`)
is deferred to V2 — not that the Vault excludes recent events. The Vault's
scope has always been "anything that has already happened," and recency
doesn't disqualify content: an event from last week is exactly as valid a
Vault item as an event from 2008, as long as it's sourced and authored
through the normal Vault pipeline (Karen, the editorial voice standard, the
sourcing bar) like everything else.

Until V2's automated engine ships, recent content is added **manually** —
Joey brings in subject matter (real, already-happened events) as they occur,
which gets distilled into short, sourced Vault moments the same way any
other era content is authored. This is expected to be a daily habit, not an
edge case.

**Why:** This ambiguity caused a real mistake (2026-07-11): three
manually-curated, already-happened news subjects were initially treated as
conflicting with "V1 is Vault-only," when the actual scope boundary is
specifically about the *automated engine*, not about content recency. See
`JW-Incorporated/swift2` issue #464 for the incident this clarifies.

**Approved by:** Joey

---

## 2026-07-11 — Persona author copy desk

**Decision:** Adopt four named persona authors (charters in
`docs/content-ops/personas/`) layered on the #449 house voice — Theo (music/
releases/dossiers), Loren (theories/eggs), Vera (fashion/sightings), Deb
(relationships/business/tour); names are Joey's to rename before bylines
ship. Category→author routing lives in `scripts/copy-desk/routing.mjs` with
explicit per-item seed overrides; authorship is **derived at sync time, never
stored in the DB** (persona slugs permanent, display names mutable); on-site
bylines + a meet-the-desk page with honest editorial-characters framing,
gated on Joey approving the disclosure wording. Karen gains per-persona voice
checks (deterministic checks gate; agent judgment advisory only), calibrated
against committed golden fixtures per charter.

**Why:** One anonymous voice reads like an aggregator (#462); personas make
authorship legible and voice maintainable, and deriving (not storing) the
author keeps renames/beat changes a one-file edit. Retro pass is cheap by
design: bylines come free from sync derivation; only voice-check failures get
rewritten.

**Alternatives considered:** replace the single #449 voice standard entirely
(rejected — personas are a dial within house rules, so #461 proceeds
unchanged); store `author` as a CHECK-constrained DB column (rejected in
Codex review — duplicates derived data, makes renames a migration).

**Ref:** `docs/specs/2026-07-11-persona-authors-copy-desk.md` (PR #463),
issue #462.

**Approved by:** Joey (product) + Wyatt (CTO), 2026-07-11 — Wyatt's sign-off
relayed by Joey in session.

## 2026-07-10 — Track dossier data model: grouped fields on TrackNote, one jsonb dossier column

**Decision:** The Track Guide overhaul (issue #440) extends `TrackNote` with
two grouped optional objects instead of ~20 flat fields: `facts`
(writers/producers/release/single status/themes — data the seed files already
authored but the seed runner's INSERT list dropped) and `dossier`
(why-it-matters, tiered meaning, explained connections, live highlights,
collaborator voices, required sources). DB-side, the facts get real columns
(queryable scalars) and the dossier is ONE `jsonb` column validated by the
sync generator, not a column per section. Cross-song linking uses a new
`song:<slug>` RelatedId namespace on the existing `RelatedId` convention —
not a parallel linking system — which requires track slugs to stay globally
unique (asserted in tests). Meaning tiers reuse the existing
confidence-pill visual language (accent = confirmed, solid = supported,
dashed = fan theory), not a new one.

**Why:** grouped fields keep `tracks.generated.ts` diffable and let the UI
render whole sections from one prop; a single validated jsonb column avoids
a migration per future dossier section while the shape is still evolving
(Phases 2–3 of #440 will add more); reusing `RelatedId` was an explicit
acceptance criterion on the ticket.

**Alternatives considered:** one flat interface with ~20 optional fields
(rejected by Joey on the ticket — "Grouped fields"); a full page instead of
the overlay (rejected — "Overlay"); extending the Clue Web motif system now
(deferred — blocked on #445's rebuild landing first, per Kevin's plan).

**Approved by:** Joey (product) on issue #440, 2026-07-10.

## 2026-07-10 — Threads content derives from tagged content items, not hand-authored arrays

**Decision:** The six Threads (`love-story`, `fashion`, `taylors-version`,
`easter-eggs`, `hidden-clues`, `the-proposal`) currently render from
hand-authored TypeScript arrays in `apps/web/lib/longlive/lenses.ts`
(`RELATIONSHIPS`, `RUNWAY_LOOKS`, `RERECORDS`, `PROPOSAL_BEATS`, `CLUE_PAIRS`,
`EGG_NODES`/`EGG_LINKS`), completely disconnected from
`supabase/seed/content/**` — the pipeline every Era moment flows through.
Going forward, thread membership is derived from **tags on content items**
(new items in `supabase/seed/content/**` get one or more thread tags at
authoring time) rather than a second, hand-maintained data source. A thread's
rendered list should be a query/selector over tagged content, not a separate
array that has to be remembered and kept in sync by hand.

**Rollout is two phases, not one landing:** phase 1 (2026-07-10, this PR) is
the derivation mechanism itself — `ContentItem.threadIds`, the
`contentForThread()` selector, real tagged data via the existing
Relationship/Fashion category defaults. **`ThreadsMode.tsx` still renders
from the old `lenses.ts` arrays as of this PR — the mechanism exists but
nothing consumes it yet.** Phase 2, done per-thread as each thread's UI
rework lands (tracked in `docs/threads-rework-2026-07-10.md`), is wiring the
actual rendered UI to `contentForThread()` and retiring the corresponding
old array. Don't read this decision as "Threads already render from tagged
content" until phase 2 closes per thread.

**Why:** Joey flagged that new content isn't naturally flowing into Threads —
e.g. real relationship/sighting content added to an era file has no path
into the Love Story thread unless someone remembers to also hand-edit
`lenses.ts`. That's a structural drift risk, not a one-off oversight: the
two data sources will keep diverging as content authoring continues weekly
(see `docs/roadmap.md` J7). Auto-deriving from tags means new tagged content
appears in the right thread automatically, the same guarantee Era moments
already have.

**What this does NOT change:** thread-specific narrative structure that
doesn't map to a single content item — e.g. Love Story's single/solo periods
between relationships, or the Clue Web's motif-trail groupings and node-link
graph — still needs dedicated schema beyond a tag on one item. Those get
first-class fields/tables of their own (not another parallel hand-authored
array); the tag-derivation decision applies to "which content items surface
in which thread," not to every piece of thread-specific presentation data.

**Alternatives considered:** (1) keep `lenses.ts` hand-authored, add a
process rule + CI lint flagging likely-missed cases — rejected as treating
the symptom, not the drift; (2) hybrid — ship the current thread reworks
against today's `lenses.ts` shape, migrate after launch — rejected because
every thread rework happening now is the natural point to build the tagged
shape once instead of building on the old shape and migrating twice.

**Approved by:** Joey (product), 2026-07-10.

## 2026-07-10 — Love Story thread uses real names, not the earlier non-identifying convention

**Decision:** `RELATIONSHIPS` in `lenses.ts` previously used deliberately
non-identifying labels ("The Debut Sweetheart," "The Fearless Actor") per a
naming convention set in an earlier session. The Love Story thread rework
switches to real names (Joe Jonas, Taylor Lautner, John Mayer, Jake
Gyllenhaal, Conor Kennedy, Harry Styles, Calvin Harris, Tom Hiddleston, Joe
Alwyn, Travis Kelce).

**Why:** The thread's entire premise — both the original product brief
("who each era was written about") and the v0 design built against it — is
answering "who was she with, when." A relationship thread that hides who
defeats its own purpose. All of these are widely-reported public
relationships between public figures (nothing private or contested), and
this app's photo/media policy (2026-07-09 entries above) already accepted a
more permissive posture than the caution the non-identifying convention
implied.

**Alternatives considered:** Keep non-identifying labels — rejected, makes
the shipped feature confusing/useless relative to what was actually asked
for and designed.

**Approved by:** Claude, acting on the explicit product brief for this
thread rework — flagging here rather than treating silently, since it
reverses a previously deliberate convention. Low-risk/easily reversible
(display strings, not data-model or infra), so implementing directly rather
than blocking on a synchronous approval; revert is a one-line diff if this
call is wrong.

## 2026-07-09 — Superseded same-day: full lyrics reproduction rejected in favor of per-song analysis + short quotes

**Decision:** The entry directly below this one ("Full song lyrics may be
reproduced on-site") is superseded after further discussion, the same day it
was written. We will NOT reproduce complete song lyrics anywhere in the app.

Instead, every song gets its own page (`TrackDetail`, reached from the Track
Guide) with real, researched discussion — why she wrote it, what it's about,
its place in the album/era — grounded with a FEW short illustrative quoted
lines, the way music journalism quotes a couplet. This is exactly the
existing "original words + links, never paste verbatim" rule already applied
everywhere else in the app; there was never a real reason to treat songs
differently.

**Why the reversal:** a licensing/API tangent (Musixmatch, Genius) was
explored and dropped — Joey correctly pointed out that's solving the wrong
problem. The actual work is research and writing (what the song means, why
it was written), same as every other content pass in this app, not a data
source to license.

**Implementation note (2026-07-09):** it turned out every seeded track
already carries real, sourced `summary`/`inspiration`/`easterEggs` fields
(written during an earlier content pass) that were never surfaced in the UI
at all — another instance of this app's recurring "plumbing, not writing"
gap. The `TrackDetail` page's discussion is auto-derived from those fields
where no hand-written `discussion` override exists, so all ~244 songs got
real per-song pages with zero new content-writing required for this pass.

**Approved by:** Joey (product), 2026-07-09.

## 2026-07-09 — Full song lyrics may be reproduced on-site (SUPERSEDED, see entry above)

**Decision:** Reproducing complete song lyrics (not just short quoted lines)
is allowed in the track guide / song-meaning sections, at the same risk
tolerance as the photo-rehosting decision below: a knowing acceptance of
copyright-infringement exposure rather than an oversight.

**The actual risk being accepted, stated plainly:** song lyrics are
copyrighted works; the NMPA and Genius have both pursued infringement claims
over unlicensed lyric reproduction, historically more aggressively than
photo agencies pursue paparazzi-photo rehosting. This is a **larger** legal
exposure than the photo decision, not an equivalent one, even though the
same "knowing acceptance" framing applies.

**What this does NOT change:** the no-fabrication rule; text elsewhere (event
summaries, moment bodies) still must be original words + links, never pasted
verbatim, per the 2026-07-08 media policy below.

**Approved by:** Joey (product), 2026-07-09.

## 2026-07-09 — Deuxmoi may be cited as a source, always explicitly labeled

**Decision:** Deuxmoi (an anonymous gossip/blind-item Instagram account that
publishes unverified reader-submitted tips, not a reported news outlet with
editorial standards) may be used as a source. It must always be labeled
transparently as "Source: Deuxmoi" — never disguised as or blended with
reputable-press citations — so users can see for themselves that a claim
traces back to an anonymous tip account rather than confirmed reporting.

**Why:** Some real information about Taylor Swift genuinely does surface
first through Deuxmoi before (or instead of) verified press pickup.
Transparency about the source, not exclusion of it, is the honesty
mechanism — consistent with the existing confidence-label system
(`official` / `confirmed_interview` / `reputable_reporting` / etc. in
`apps/web/lib/longlive/types.ts`); a Deuxmoi-sourced claim should carry a
low confidence label (`plausible` or below), never `confirmed` or `official`.

**Approved by:** Joey (product), 2026-07-09.

## 2026-07-09 — Hosting/rehosting real internet photos IS allowed — no rules against it

**Decision:** There is **no rule against hosting photos.** Any real photo may
appear on-site by **any** means — embedded via oEmbed, hotlinked, or
**copied/rehosted to our own CDN** — with a credit line where available. Every
prior ban or restriction on rehosting is **deleted**, including the one that
had stood in the "Media & content sourcing policy" entry below (dated
2026-07-08, which had called an earlier same-day reversal an "over-correction").
That ban text has been removed from that entry too, so the log no longer
contradicts itself. Confirmed directly by Joey and Wyatt.

**Why this needed resolving explicitly:** the two entries directly
contradicted each other, and — independent of which one was "supposed" to be
current — Wyatt's content team had already shipped multiple merged PRs
rehosting real photos under what their own commit messages called "the
relaxed image policy" (e.g. `content/showgirl-marquee-photos`,
`content/red-photos`). Docs and shipped code disagreed; per CLAUDE.md's
"disagreements surface, not settle" rule, this was raised to Joey rather than
silently picked.

**What stands, unchanged from the 2026-07-08 entry below:** the no-fabrication
rule, the reference/comparable-image honesty-labeling requirement (never
present a stand-in as the real photo), and the monetization IP-counsel gate.
oEmbed is still the *preferred* path for social-post embeds (no hosting cost),
but is no longer the only way images may appear on-site.

**Approved by:** Joey (product), 2026-07-09.

## 2026-07-08 — LongLive content synced from Supabase at build time, not runtime (SUPERSEDED 2026-07-17: build reads repo seeds; DB read is opt-in)

**Decision:** `apps/web/lib/longlive/content-vault.generated.ts` (the
generated half of the LongLive UI's content layer) is now produced by
`scripts/sync-longlive-content.mjs` running as a Next.js `prebuild` step.
That script tries the **live Supabase `month_item` table first** (same
public/RLS-read `NEXT_PUBLIC_SUPABASE_URL`/`_ANON_KEY` env as the dormant
`VaultReader` path) and **falls back to the local `supabase/seed/content/**`
seed files** when Supabase isn't configured or the fetch fails (local dev
without secrets, CI, or before the DB is seeded).

**Why:** Earlier today the generated file was produced by a manual,
human-remembered script run against local seed files only — content changes
required someone to re-run it and commit the output, with no connection to
the actual Supabase database the seed files are meant to populate. This
closes that gap: seed the DB (`npm run db:seed:content`) → redeploy → the
build reads fresh data automatically. It stays a **build-time** read, not a
live per-request one — consistent with `CLAUDE.md`'s cost-discipline rule
("keep the Vault static, no per-user DB calls in the request path") and
`docs/architecture.md`'s Tier-0-static design. The fallback keeps local dev
and CI working without provisioning secrets everywhere.

**Alternatives considered:** wire live client-side/server-component Supabase
reads into the LongLive UI directly (rejected for now — a much larger,
riskier refactor across ~15 components that currently import static data
synchronously; also reintroduces runtime DB dependency the static design
deliberately avoids. Real architectural convergence, tracked as future work
in `docs/longlive-experience.md` §9, not done today); keep the manual-only
sync script (rejected — doesn't fix the actual problem, which is that
content updates require a human to remember a step).

**Not yet done:** Tier-1 `moment.context` (long-form body text) isn't fetched
in the live path — 400+ individual queries at build time was judged not
worth it right now; live-synced items fall back to the snippet as body, same
as any seed item without `moment.context`. The videos/theories/tours/
releases seed pipelines are still unsynced entirely (tracked in
`docs/longlive-experience.md` §9).

**Approved by:** Joey, in this session — explicit "go for it" on architecture
integration #1 from the Supabase review.

## 2026-07-08 — Media & content sourcing policy

**Decision:** Replace the inherited blanket "never store article bodies or
rehost images — metadata only" rule with a **three-part policy** that makes
goal #7 (a rich, self-contained on-site experience — users never click out)
achievable while confining the real legal exposure. (Refines and supersedes the
blunt same-day "just reverse it / allow rehosting" note — that over-corrected.)

1. **Text — relaxed.** We write **original summaries of events in our own
   words** and link to sources. Facts aren't copyrightable; expression is. We
   **never paste article bodies, lyrics, or official statements verbatim.** The
   no-fabrication rule still applies (summaries must be real + sourced).
   Low-risk; unblocked.

2. **Images — no hosting restriction (see the 2026-07-09 entry above).** Any
   real photo may appear on-site by **any** means — embedded via oEmbed,
   hotlinked, or **copied/rehosted to our own CDN** — with a credit line where
   available. There is **no ban on rehosting** (the clause that used to sit here
   banning "arbitrary internet photos" is **deleted**). oEmbed remains a
   convenient path for social posts, not a requirement. The only image rules
   that remain are content-integrity, not hosting: **no AI-generated fakes,**
   and **clearly label any reference/comparable stand-in** so it's never
   presented as the real thing.

3. **Monetization gate.** The affiliate/fashion (commercial) layer shifts us
   from editorial toward commercial and raises **right-of-publicity /
   false-endorsement** questions. **Nothing monetized ships without external
   IP-counsel review,** and the **UNOFFICIAL fan-project disclaimer stays
   prominent.**

**Why:** The inherited blanket "metadata only" ban made the product impossible
(goal #7 needs on-site media). The image half of this policy has since been
fully opened up — see the 2026-07-09 "no rules against hosting" entry above,
which is the current word: hosting/rehosting real photos (paparazzi, press,
agency) is allowed, with credit; only AI fakes and mislabeled stand-ins are
barred.

**Must go to a real lawyer before we monetize (explicit):**
- Any monetization / affiliate / commercial feature → external IP counsel
  (right-of-publicity, false endorsement, FTC affiliate-disclosure).
- Before accepting any **fan submissions / UGC** → register a **DMCA agent** +
  takedown workflow (safe-harbor).
- Editorial-imagery **licensing scope** confirmed before hosting licensed assets.

**Technical implications:**
- **oEmbed content model:** store provider + canonical post URL (+ cached
  oEmbed HTML/metadata with attribution + fetched-at); render via provider
  embed; respect provider ToS/rate limits; graceful fallback when a post is
  deleted. oEmbed is an **external dependency**, so treat social embeds as
  current/ephemeral and prefer licensed **owned** assets for permanent/hero
  imagery.
- **Caching + attribution** kept with every asset (credit = attribution, not a
  license).
- Owned/licensed media stays **off the Tier 0 payload budget**.

**Unchanged:** no-fabrication rule; Tier 0 payload budget; UNOFFICIAL stance;
RLS. Point-in-time references in `docs/specs/`, `docs/proposals/`,
`docs/marketing/`, and the `packages/shared/src/vault-types.ts` comments predate
this entry and are superseded by it; they'll be updated when the media pipeline
lands.

**CTO agent's evaluation (surfaced, not rubber-stamped):** agree with all three
parts. One caveat, not a disagreement — oEmbed's external dependency means
deleted source posts break embeds, so license/own anything that must persist.

**Approved by:** Wyatt (CTO). Product direction from Joey.

## 2026-07-08 — Web app upgraded to Next 16 / React 19 / Tailwind 4 (retroactive)

**Decision:** `apps/web` moved from Next 14.2 / React 18.3 / Tailwind 3 to
Next 16.0 / React 19.2 / Tailwind 4.3, plus a set of Radix UI primitives
(dialog, slider, slot, toggle-group, tooltip, visually-hidden), as part of the
LongLive front-end rewrite (PR #73, branch `dev-script-not-seen`).

**Why documented after the fact:** this shipped inside v0's (Vercel's AI
builder) large front-end rewrite rather than as a standalone decision, so it
wasn't logged before implementation as the workflow rules require. By the
time it surfaced in codex review, the app was already built, tested, and
merge-ready against the new stack — reverting the framework bump would mean
reverting the entire rewrite, not a small change. The versions typecheck,
lint, and test clean, and the app runs correctly on them, so we're recording
the decision now rather than unwinding working code to backfill process.

**Alternatives considered:** revert to Next 14/React 18 and re-port the
LongLive components (rejected: throws away a full day of tested, reviewed
work over a paperwork gap, not a functional problem); keep both versions
side by side per-workspace (rejected: `apps/web` is a single Next app, there
is no per-route framework split to make this meaningful).

**Approved by:** Joey (product), retroactively, given the rewrite was already
built end-to-end and passing review. **Process note for future sessions:**
framework/major-version bumps must get a decisions.md entry BEFORE
implementation per `CLAUDE.md` rule 6 — this entry exists to close that gap
for this specific change, not to establish after-the-fact logging as normal
practice.

---

## 2026-07-07 — DRAFT: Mood→Song bot ships on a deterministic matcher, no LLM

**Status: DRAFT — pending Wyatt (architecture/cost) and Joey (product). Not
approved; do not build the serving/UI layer against this yet.**

**Decision:** The post-v1 Mood→Song bot's core is an **authored mood taxonomy
+ authored weighted mood↔song tags + a pure deterministic matcher** — chips
and a synonym-lexicon free-text matcher, running client-side over a small
static, CDN-cached payload (Vault-world data, off the Tier-0 budget). **Zero
LLM calls anywhere in the feature**, request path or worker. The only
sanctioned future LLM role is an *offline, capped, worker-side* lexicon miner
that proposes taxonomy improvements as PRs. Request-path classification (even
capped) stays banned unless Wyatt amends the standing no-request-path-LLM
rule via a new entry. Cost model (required per CLAUDE.md before ship): LLM
$0/month; marginal cost per interaction $0; interaction latency <1 ms after a
~15–40 KB gz payload load; availability independent of any AI vendor.

**Why:** The mood↔song mapping over a ~250-song catalog is editorial data,
not intelligence — authoring it once beats paying a model to improvise it per
request forever, and the deterministic version is instant, explainable, and
cannot hallucinate songs. Free text only needs mapping onto a closed set of
~10–25 moods, which a synonym lexicon covers for the head of real inputs,
with starter chips as a total fallback.

**Alternatives considered:** Request-path capped LLM classification
(rejected: violates the letter of the standing rule for marginal quality on a
closed-set problem — documented as option (c) in the proposal so the choice
is conscious); generative "DJ" chat (rejected: open-ended per-user
generation, the exact anti-pattern); embeddings over lyrics (rejected:
net-new infra + rights questions, for a problem curation solves better).

**Ref:** `docs/proposals/2026-07-07-chatbots-architecture.md` §3, §5. Matching
engine + validators + strawman landed in `packages/shared/src/mood/`
(subpath-only export, nothing imports it).

**Approved by:** _pending Wyatt (boundary + data home) and Joey (taxonomy,
bot priority)_

## 2026-07-07 — DRAFT: Clownbot is worker-side pre-generation over News+Vault; blocked on the news pipeline

**Status: DRAFT — pending Wyatt and Joey. Explicitly BLOCKED on: news
pipeline built + running, v1 shipped, and issue #36's decision gate. Do not
build.**

**Decision:** Clownbot (rumor/Easter-egg ideation persona, GitHub issue #36)
is a **serving/ideation layer, not a chat engine**: a scheduled worker stage
after each news-pipeline cycle pre-generates a bounded pool of speculation
"takes" from already-verified-and-labeled `news_story` rows plus Vault lore;
users browse/retrieve the pool via a chat-costumed board with button inputs
(no free-text box). **Zero LLM calls in any user-request path.** Generation:
Haiku-class, hard global cap ≤30 calls/day on a durable counter (news
pipeline's capped-client pattern, per-feature cap rows), ≤400 output
tokens/take; worst case <$3/month. Fallback: cap hit ⇒ pool doesn't grow;
serving never degrades. Safety is rule-based and deterministic, not
model-trusted: schema-enforced `speculation` labeling on every take, required
receipts (takes citing no sourced story are dropped pre-insert), a hard topic
blocklist (health, pregnancy, sexuality, family/minors, legal wrongdoing,
private individuals; relationship-existence speculation banned outright),
per-take unpublish + whole-bot kill switch, and (pending Joey) an
approve-before-publish queue. The full community theory board from issue #36
(accounts, submissions, novelty scoring, notifications) remains
NOT recommended — unchanged.

**Why:** Gossip content is the highest defamation/misinfo-risk surface the
product could ship (`vision.md` requires speculation be labeled, never
asserted; feature-brief 2026-07-04 documents live public sensitivity to AI
content about Taylor). Pre-generation over pipeline-verified sources keeps
every take receipt-backed and human-killable, keeps cost fixed and capped
regardless of user count, and honors the no-request-path-LLM rule instead of
carving exceptions for the riskiest feature.

**Alternatives considered:** Interactive generative chat (rejected: per-user
request-path LLM, unbounded cost, prompt-injection + defamation surface);
building the rumor corpus inside Clownbot (rejected: duplicates the news
pipeline without its verify stage — the one thing that makes gossip
survivable); shelving with no design (rejected: issue #36 explicitly asks for
a decision artifact).

**Ref:** `docs/proposals/2026-07-07-chatbots-architecture.md` §2, §4;
`docs/proposals/2026-07-07-news-pipeline-architecture.md` (branch
`docs/news-architecture`).

**Reconciliation note (2026-07-17, added when this entry landed):** the
2026-07-10 egg-threads clowning rework (Mastermind + Invisible Strings,
`docs/proposals/2026-07-10-egg-threads-clowning-rework.md`) now serves the
"clown on open cases" need with *authored* case files — no generation, no
LLM. Clownbot remains the future *generated-speculation* layer on top of the
news pipeline; if it is ever activated, its takes should surface through the
Mastermind open-case surface rather than a separate board, and this entry's
UX sketch is superseded to that extent.

**Approved by:** _pending Wyatt (caps, bot_ table group) and Joey
(hide-vs-label rumors, moderation model, topic lines)_

## 2026-07-07 — News data model: `news_`-prefixed two-tier schema, zero coupling to Vault (DRAFT)

**Status: DRAFT — needs Wyatt's approval before any migration is written.
Nothing is implemented against this entry; it exists so the expensive-to-
reverse shape is reviewed before news work is ever scheduled.**

**Decision (proposed):** When the post-v1 News/Current world is built, its
schema is a two-tier model adapted from Orbit's production pipeline —
`news_raw_item` (every ingested item; many) collapsing into `news_story` (the
deduplicated unit users read; few), plus `news_source` (config rows, with a
credibility `tier`), `news_story_source` (audit trail / "reported by N"),
and `news_llm_usage` (durable daily LLM-call cap counter). All news tables
carry the **`news_` prefix**; **no foreign keys in either direction** between
`news_*` and Vault tables; raw/internal tables get **no public RLS policies**
(worker-only), stories are public-read like the Vault. Orbit's multi-figure
`channels` concept is dropped — Swift2 is single-subject; search terms become
worker config. Stories carry `verification_status` so the "hide vs. label
fake stories" product choice stays a serving-time filter, not a schema change.

**Why:** The raw→story split is what makes dedup, "N sources" credibility,
and classify-once cost control possible, and it's proven in Orbit. The prefix
+ no-FK rule makes the 2026-07-02 "separate data worlds" decision mechanically
enforceable rather than conventional. Deciding the shape now is cheap;
re-shaping deployed news tables later is not.

**Alternatives considered:** Single flat `news_story` table with a jsonb
source list (rejected: loses per-item dedup keys and ingest idempotency);
reusing Orbit's schema verbatim incl. `channels` (rejected: multi-figure
indirection with no product behind it); schema-per-world Postgres schemas
(viable, but a prefix is simpler and matches existing table style).

**Ref:** `docs/proposals/2026-07-07-news-pipeline-architecture.md` (§4, §5).

**Approved by:** _pending Wyatt_ — do not migrate before sign-off.

---

## 2026-07-04 — Persistent glass era-rail replaces the peek-strip summon

**Decision:** Drop the summon affordance entirely. The prior design (see the next
entry) had a thin **peek strip** at the top that you grabbed to expand into the
scrubber, plus overscroll-to-summon at the scroll top. Both are removed. In their
place: a **persistent, always-visible era rail** pinned to the right edge — a
glassmorphic capsule with one colour dot per era (the whole timeline visible at a
glance), the active dot enlarged, drag/tap to jump, and a magnified album
"bubble" while dragging. The continuous-stacked-timeline + scroll-spy + two-way
coupling decision below is UNCHANGED; only the *navigator affordance* changed.

**Why:** On-device testing (Wyatt, real phone) found the peek strip scrolled
**off the top of the screen and was unreachable**, and it wasn't obvious which
era each position mapped to. An always-present rail showing every era colour is
reachable at any scroll position and makes the destinations legible without a
summon gesture — which also removes the overscroll-vs-scroll-up ambiguity the
superseded entry was carefully working around.

**Alternatives considered:** Keep the peek strip but make it position-fixed
(rejected: still a hidden-until-grabbed control, and a fixed bar over a
continuous scroller competes with content); bottom-edge scrubber (rejected:
collides with mobile browser chrome / home indicator). Implementation notes and
the interaction-lag fixes from a Fable review are in PR #23.

**Approved by:** Wyatt (CTO) — from direct device testing.

## 2026-07-04 — Continuous stacked timeline over per-era paging (scrubber summon)

**Decision:** The Vault reader is one continuous vertical scroller with all eras
stacked (scroll-spy drives the era indicator + theme), not a per-era paged view.
Consequence for the summon affordance: the **peek strip is always visible and
grab-to-expand is the primary summon** (works from any era); **overscroll-to-
summon fires only at the global scroll top.** A per-era overscroll trigger is
deliberately NOT implemented — in a continuous scroller it would collide with
scrolling up into the previous era, which the architecture spec forbids
("never fights normal vertical scroll").

**Why:** Joey's spec is era-snap horizontal scrubber + vertical month scroll; a
continuous stack makes scrubbing and scroll-spy two-way coupling natural and
keeps months reachable by plain scrolling. The spec's "overscroll at the top of
an era" language predates the continuous-stack choice and assumed paging. The
always-present grab strip covers summon everywhere, so nothing is lost.

**Alternatives considered:** Per-era paged scroller with rubber-band overscroll
per era (rejected: heavier, and re-introduces a network/scroll-position seam
between eras); per-era overscroll detection in the continuous scroller (rejected:
fights scroll-up-to-previous-era). Flagged by a Codex review of the reader.

**Approved by:** _pending Wyatt/Joey_ (documented divergence from the spec's
per-era overscroll wording; primary grab-summon unaffected)

## 2026-07-04 — Ship-readiness bar: wavetop everywhere + 2 flagship eras deep, then weekly post-launch drops

**Decision:** v1's content ship bar is revised from wavetop-only (all 11 eras,
met by #38) to: wavetop-only stays the floor for all 11 eras, **plus Midnights
and Tortured Poets must reach Active-tier depth** (the framework's 3-tier rubric
applied beyond just milestone months) **before public launch**, weighted toward
`relationship`, `sighting`, and `fashion` — the categories currently at 0, 2,
and 11 items respectively, against `vision.md`'s explicit promise to cover
sightings, fashion, and relationships. The remaining 9 eras ship at the wavetop
floor and are deepened on a **public weekly cadence after launch** ("era
drops"), each announced externally.

**Why:** Joey challenged the wavetop-only bar on retention grounds — v1 has no
notifications or news feed (2026-07-03 decision below), so unexplored content
depth is the app's only mechanic for bringing a lapsed user back, and a
100-item archive is exhaustible in a single session. Full depth across all 11
eras before launch (~350 items, a ~3.5x jump concentrated in the
slowest-to-source categories) was rejected: it defers all launch value behind
one large authoring push with nothing shippable in between, and compounds
already-open quality debt (`docs/marketing/content-review-2026-07-04.md`)
rather than fixing it first. Two flagship eras deepened pre-launch, with the
rest on a weekly cadence, ships incrementally like every other track in this
project and gives the founders a recurring reason to post externally instead
of one launch mention.

**The retention logic's real dependency, stated explicitly so it isn't
glossed over:** with no in-app notification system, the weekly-drop cadence
only produces retention if it is **publicly announced** (external/social
posts naming what changed) — a silently-deepened backend is retention-
equivalent to shipping nothing extra. This makes the cadence a marketing-
operations commitment on Joey, not just a content-authoring schedule. If that
weekly commitment can't be sustained, this option collapses to the old
wavetop-only bar's retention profile with extra pre-launch authoring cost and
no offsetting benefit.

**Alternatives considered:** (A) Keep the wavetop-only bar as the sole ship
floor — rejected as the weakest retention story of the three, not because it's
wrong on effort/speed grounds. (B) Full curated depth across all 11 eras before
launch — rejected per the sizing above, not because it's technically
infeasible (a payload-budget objection in the prior framework doc doesn't
hold: 100 items measures at 0.6% of the 2MB gzipped Tier-0 budget, per
`docs/roadmap.md` W6 — real cost is authoring time and quality risk, not
payload).

**Update, same day — Joey asked why not front-load full depth with more AI
effort, since Max's constraint is a rate-limit window, not dollars, and
tokens are cheap. Correct on one point, not on two others (see
`docs/marketing/ship-readiness-review-2026-07-04.md` addendum):** the "B
defers everything behind one 11-era batch" reasoning above was wrong — each
era is an independently owned/shippable seed file
(`supabase/seed/content/<era>.mjs`), so full-depth authoring can run in
**parallel across eras beyond the two named here**, with each era shipping
full-depth the moment it individually clears Codex review + Joey's spot-check,
rather than waiting on all 11 together. **This is additive to the gate below,
not a replacement for it** — Midnights + Tortured Poets at Active-tier depth
remain the fixed minimum that blocks launch; any additional eras that clear
review in time ship deep too, reducing (not eliminating) reliance on the
post-launch weekly-drop plan for whatever's left. What tokens still can't buy:
real sources for months where nothing public happened (no padding, no
fabrication, ever — unchanged), and Joey's own spot-check time, which is the
one step in the pipeline that scales with his hours, not compute. Nobody has
timed that review step yet — doing so on the next batch is the actual
constraint on how many eras "parallel effort" can realistically clear before
launch, not token budget.

**Ref:** `docs/marketing/ship-readiness-review-2026-07-04.md` (Codex
adversarial-review round included), superseding the ship-readiness bar in
`docs/marketing/content-framework-2026-07-03.md`.

**Approved by:** Pending Joey sign-off on this PR — this is the marketing
dept's recommendation, not yet a confirmed product decision.

## 2026-07-04 — Song track guide is a separate, non-month-scoped shape

**Decision:** Full song-catalog coverage lives in a new `track_note` table
(per-album song notes: `era_slug`, `track_title`, `track_number`, `note`,
`source_url`, `sources[]`), **not** as `month_item` rows. It is reached from the
album/era and served **on demand** per album (`GET /vault/album/[slug]/tracks`),
like Tier 1 moments — deliberately kept **off the Tier 0 timeline payload**.
Same discipline as the rest of the Vault: short sourced note (≤400 chars, DB
CHECK), links only, no fabrication, RLS public-read, authored via repo seed
files (`supabase/seed/tracks/*.mjs`, `npm run db:seed:tracks`).

**Why:** Content approved full-catalog song annotation (Taylor's catalog is
unusually well-documented). Songs currently only become content as month-scoped
`month_item` rows, capped at 1–2 standout tracks/album to respect the
wavetop-month depth ceiling (5–8 items/month) and the Tier-0 payload budget gate
(W6, ≤2MB gz, CI-enforced). Midnights (13 tracks) and TTPD (31 w/ Anthology)
would blow both immediately. A separate album-scoped shape gives unlimited song
coverage without touching the timeline payload.

**Alternatives considered:** Extend `moment` with nullable month linkage + a
discriminator (rejected: `moment` is 1:1 and month-scoped; overloading it
muddies the timeline model). Bundle track guides into Tier 0 (rejected: that is
exactly the payload the budget gate protects). Keep cramming songs into
`month_item` (rejected: breaks both limits, needs migration later).

**Knock-on:** the staged Orbit song port (`candidates/00-orbit.mjs`, 218 songs
as `month_item` rows) is the anti-pattern this replaces — those should be
re-mapped to `track_note`s or dropped, and must not be seeded as month items.

**Ref:** `docs/proposals/2026-07-04-song-track-guide-content-shape.md`,
`docs/marketing/feature-brief-2026-07-04.md` (Addendum).

**Approved by:** Wyatt (CTO)

## 2026-07-03 — V1 scope is Vault (time machine) only

**Decision:** v1 ships the Vault/era-scrubber time-travel experience and
nothing else. Features 2–8 from the 2026-07-02 marketing brief (news feed,
notification onboarding, source-credibility tagging, collections, live
event companion) are not scheduled — not ruled out, just out of v1 entirely.
This narrows the brief's "ship #1, then #2, then #3" sequence down to #1
alone. Engineering spec: `docs/specs/2026-07-03-vault-mvp-v1-spec.md`.

**Why:** Product direction from Joey — focus the first release on the one
feature nobody else can clone quickly, rather than bundling in the
notification/news pillars before the Vault itself has shipped.

**Alternatives considered:** The brief's original 3-feature sequence
(rejected for v1: defers a shippable release behind two additional builds
that aren't needed to prove the core mechanic). Bundling notification
onboarding with the Vault as one release (the brief's still-open A/B
question — moot now, since notifications aren't in v1 at all).

**Approved by:** Joey

## 2026-07-02 — Cost strategy: two bills, and codify repetition

**Decision:** Manage build cost and runtime cost separately. Build: we run both
Max (scarce resource = rate-limit window; sequence heavy jobs around refreshes,
grip-and-rip within a window) and API (scarce resource = dollars; use a Console
spend cap + alerts, not manual tracking). Runtime: keep the Vault static, any
product LLM call is worker-side/capped/fallback, never in a user path. Standing
rule (now CLAUDE.md workflow rule 8): if an AI does the same procedural task
twice, or foresees it recurring >2×, it writes and commits reusable code for it
instead of re-executing token-by-token.

**Why:** Repeated manual execution costs tokens linearly and drifts; codifying
it is O(1) and deterministic. The biggest build-cost sink is rework, addressed
by spec-before-code + small PRs. A hand-kept spend spreadsheet is stale on
arrival; Console caps/alerts aren't.

**Alternatives considered:** Manual Excel bill-tracking (rejected: stale,
redundant with Console on API and meaningless on flat-rate Max). Pay-everything
-up-front with no discipline (rejected: fine for dollars, but ignores rework and
rate-limit throughput, the actual constraints).

**Approved by:** Wyatt (CTO)

## 2026-07-02 — Reuse Orbit's stack, separate backend

**Decision:** Adopt the sibling project Orbit's stack topology wholesale —
TypeScript, Next.js (App Router) on Vercel for web, Expo/React Native for
mobile, Supabase for DB/auth/storage, npm-workspace monorepo with
`packages/shared` (portable domain, no I/O) + `packages/core` (data access).
Reuse Orbit's *code patterns and layout*, but stand up a **new, isolated
Supabase project** — do NOT share Orbit's backend, data, or quota.

**Why:** Orbit already runs this exact shape of problem in production; a
two-person AI-first team can't afford novel infra. Isolating the backend keeps
two products' prod data, cost, and blast radius separate (Orbit's own rules are
strict about a single shared backend).

**Alternatives considered:** (a) Green-field stack selection — rejected, no
upside over a proven one we operate daily. (b) Literally share Orbit's Supabase
project — rejected, entangles two products' data and quota; Wyatt can flip this
if Swift2 turns out to be an Orbit evolution rather than a distinct product.

**Approved by:** Wyatt (CTO)

## 2026-07-02 — Vault and News are separate data worlds

**Decision:** Curated Vault content (eras, milestones, fashion) and live
News/Current content live in separate tables and separate app surfaces. Vault
is authored/versioned in the repo, static between deploys, CDN-cached; News is
volatile and pipeline-driven.

**Why:** They have opposite freshness/caching needs; coupling would force the
Vault to inherit the feed's volatility for no benefit.

**Approved by:** Wyatt (CTO)

## 2026-07-02 — Era-scrubber gesture layer is per-platform

**Decision:** The Vault timeline scrubber is built as the app's reference
workload with a hard 60fps budget. Its data model, ordering, and snap math live
in shared packages, but the gesture recognizer + animated timeline are
implemented **twice** — web (Pointer Events + CSS transforms + rAF) and native
(Reanimated worklets + Gesture Handler on the UI thread). v1 snaps to **era
boundaries only**; milestones (wavetops: album releases + tours) are anchors,
not snap targets.

**Why:** "Smooth and low-latency" is the feature. A shared abstraction over two
very different animation runtimes would risk the frame budget and cost more than
it saves. Per-frame React state is banned on both platforms.

**Approved by:** Wyatt (CTO)

## 2026-07-02 — Adopt dual-AI operating model

**Decision:** Claude Code is the hub (planning + building); Codex runs inside
it via the official plugin (reviewing + delegated tasks). Roles are modes
defined in CLAUDE.md, not separate agents. QA is automated tests + CI, not an
AI role.

**Why:** Cross-provider review catches issues self-review can't; one-session
workflow avoids copy-paste overhead; lean docs over an 11-file process that
would go stale.

**Alternatives considered:** Separate PM/Engineer/Reviewer/QA AI agents
(rejected: ceremony without benefit at 2-person scale, unaffordable on
current plans).

**Approved by:** Joey

## 2026-07-02 — Repo is the source of truth

**Decision:** All knowledge lives in Git. Nothing important exists only in an
AI conversation. Core docs: CLAUDE.md, AGENTS.md, docs/vision.md,
docs/architecture.md, docs/decisions.md. New docs added only when their
absence causes real pain.

**Why:** Docs nobody maintains are worse than none; agents act on stale info.

## 2026-08-15 — No rehosted third-party press photos, going forward; the Getty preview comps are gone from the served site

**Decision:** the product no longer rehosts unlicensed third-party press
photography as binary files under `apps/web/public/social/**`. Going forward,
any editorial photograph of Taylor comes from one of two sources: (1) a
properly licensed/CC-cleared image, credited and — where the license permits —
rehosted locally, the same way `apps/web/lib/longlive/content-vault.generated.ts`
already sources and license-captures Wikimedia and press imagery for the
Vault; or (2) a hotlink to the source's own hosted URL, always with visible
credit, never rehosted without a checked license. What is retired is the
practice this repo had been running under the 2026-08-13 "knowing acceptance
of infringement exposure" entry above: rehosting Getty's unauthenticated
preview-comp thumbnails as local binaries and shipping them as our own asset.
That acceptance is not revoked as a historical record of what was approved and
why — it stands, unedited, above — but it no longer describes current
practice.

**What changed on this date:** the 12 Getty preview-comp images described in
the 2026-08-13 entry above (`apps/web/public/social/library/photos/*.jpg`)
were removed from HEAD. `social/posted/**` records that already shipped with
one of these images keep their historical media path unchanged — they are an
append-only ledger of what was actually posted, not a live index of files that
must keep existing. Queued-but-unposted drafts referencing a removed photo
were fixed in place (image-only carousels fell back to their remaining
site-screen slide; image-less-capable X drafts had their media field cleared
entirely; the one Instagram draft with no non-photo fallback was retired to
`social/failed/` by hand, matching this repo's existing retirement pattern).
One image already in that same directory, `taylor-lover-eras-minneapolis-2023.jpg`,
is not a Getty preview comp — it is CC BY 2.0 (Michael Hicks, via Wikimedia
Commons), already credited and sourced under the model this policy asks for —
and was left in place and unchanged.

**Why:** the exposure the 2026-08-13 entry knowingly accepted was never free;
it was a bet the founders chose to hold rather than eliminate. The owner has
now decided to stop making that bet going forward. Hotlinking with credit (or
using cleared, license-captured images) gets the same visual coverage without
asserting rights the product hasn't licensed.

**Scope:** forward-looking only. This entry does not rewrite git history, does
not retract the 2026-08-13 approval as a record of what was decided and by
whom, and does not touch `social/posted/**`'s historical media references.
Editorial-imagery licensing at large is still the 2026-07-09 entry's open
question for IP counsel; this entry only closes the social-library rehosting
practice going forward.

**Approved by:** Joey

## 2026-08-15 — Merch cards need a real product photo, not a paparazzi shot of Taylor wearing it

**Problem:** `merchItemImage()` (`apps/web/lib/longlive/merch-filters.ts`) derived
every merch card's image from the source moment's photo for 150 of 156
products (the other 6 fell to a brand-initial monogram) — a shopper sees a
picture of Taylor at an event, not the item they're about to buy.

**Schema:** added `imageUrl?: string` to `Product`
(`apps/web/lib/longlive/types.ts`) — a direct https URL to the retailer's own
product photo, hotlinked (never downloaded/re-hosted — copyright), typically
captured from a Shopify `/products/<handle>.json` response's `images[0].src`.
Fully optional; nothing breaks for products without one.

**Fallback honesty:** when `imageUrl` is absent, the card still shows the
moment photo rather than going straight to the monogram, but now visibly
labels it as the look, not the product — the same "never imply something
untrue" principle behind the 2026-07-20 "We found something similar" alt-piece
label above. The monogram tile only appears when neither image exists.

**Capture mechanism:** extended the existing
`scripts/content-engine/product-liveness.mjs` liveness pass (not a second
script) — for a `/products/<handle>` URL it also fetches `<url>.json` and
captures `images[0].src` when Shopify's product JSON parses. A `.json` 404 is
ambiguous (not-Shopify vs delisted) and is reported as such, never conflated.

**Approved by:** Joey (item #7, 2026-08-15 punch list)

**Approved by:** Joey

## 2026-08-23 — Knowledge engine kickoff: architecture decisions logged before build (proposal §10)

**Context:** `docs/proposals/2026-08-23-knowledge-engine.md` (Fable), overnight
autonomous build authorized directly by Joey. Rule 6 requires expensive-to-
reverse decisions logged before implementation. Corrected against actual repo
state first (a ground-truth audit found several of the proposal's claimed
file paths don't exist as described — see the "corrections" bullet below).

**Decisions ratified/made (proposal §10 items 1, 3, 4, 8; item 6 partial):**

1. **Current tier is a first-class, reader-visible Supabase store**, read at
   request time via Next.js ISR for the current era only; the Vault stays
   static/CDN-cached exactly as `architecture.md` requires. One new store
   (`current_item`, `fan_signal`, `live_theory`, `symbol_activity`,
   `knowledge_doc`), two tiers (`vault`/`current`), every surface (site, mobile
   via `packages/core`, Clownbot) reads the same tables.
2. **Ingestion runs on GitHub Actions with API keys, never a Claude routine.**
   The extract stage (structured, our-words summarization of a clustered
   story) runs on **Anthropic (Haiku 4.5)**, matching Clownbot's existing
   vendor (`apps/web/lib/longlive/clown-client.ts` already calls
   `api.anthropic.com`) rather than adding a second vendor. This is additive,
   not a replacement — `apps/worker/src/classify/openai-client.ts` (OpenAI,
   the existing raw-item relevance classifier) is untouched; extract is a new
   downstream stage on the clustered output.
3. **Google News**: ratifying Joey's 2026-08-23 call already recorded in the
   proposal body (§4.2) — drop it as primary, replace with publisher tag
   feeds (free, citable, backbone) + official-surface diffs (free,
   deterministic) as the immediate build; a licensed recall API (GNews or
   Perigon, real monthly cost) is parked pending Joey's pick
   (`HUMAN-ACTIONS.md` #12). Google News stays running unmodified until the
   replacement's one-week shadow recall test passes 95%.
4. **Fan-platform posture**: Bluesky (free, no key) and Reddit-via-RSS
   (free, interim, disclosed — §4.4's posture, already a founder call in the
   proposal body) build now; Tumblr waits on a free-but-account-gated API key
   (`HUMAN-ACTIONS.md` #12); X stays pay-per-use and capped, built later once
   budget is set; TikTok never; every fan source aggregate-only, hashed
   author, no comment bodies beyond what a public RSS already exposes.
6. **Clownbot conversation persistence** (retention 180d, no IPs, Supabase
   anonymous auth): schema and code land now, but the write path stays
   feature-flagged off until "Allow anonymous sign-ins" is toggled in the
   Supabase dashboard (`HUMAN-ACTIONS.md` #12 item 5) — an agent can't reach
   that toggle.
8. **"Freshness on Actions, judgment on routines"** is now a standing rule —
   added to `CLAUDE.md` § Cost discipline in the same change that makes this
   decision. A routine going dark (as the Content Shift/Rumor Desk migration
   already has, per the proposal's diagnosis) must never make the site stale.

**Deferred, logged but not decided** (both are proposal §10 item 7 and part
of item 3 — real recurring cost, need Joey's pick): embedding vendor (Voyage
vs. OpenAI) and the licensed news API (GNews vs. Perigon vs. accept the risk).
`HUMAN-ACTIONS.md` #12 carries both. Until an embedding vendor is chosen,
`knowledge_doc.embedding` stays null and retrieval is FTS-only (`tsv` column)
— degraded, not broken.

**Corrections to the proposal's claimed current state**, found by a
ground-truth audit before writing PLAN.md (so PLAN.md reflects reality, not
the proposal's guesses): `packages/shared/src/redline.ts` does not exist —
the real screening code is `apps/web/lib/longlive/clown-safety.ts` +
`clown-blocklist.ts`, already wired into `apps/api/clown/route.ts` (the
proposal's audit items 0a/0b were already resolved, not open gaps).
`scripts/sync-clown-knowledge.mjs` doesn't exist (greenfield, not a rename).
`packages/core/src/knowledge/` doesn't exist yet (greenfield). No
`ANTHROPIC_API_KEY` repo secret exists for the worker (`gh secret list`
confirmed) — blocks a live extract-stage run until added
(`HUMAN-ACTIONS.md` #13). No pgvector precedent anywhere in
`supabase/migrations/` — genuinely greenfield, `create extension vector`
untested in this project. `apps/mobile` reads Supabase live via
`@swift2/core`; `apps/web` reads the generated Vault TS — the "one engine
feeds every surface" goal is true going forward for the *Current* tier (both
read the same new tables) but does not retroactively unify how the Vault
itself is read by web vs. mobile; that's a larger, separate migration, out of
scope here.

**Not decided here, explicitly deferred to a human session per the proposal's
own rule (§9 issue 5):** the `technique` table's actual content
(`techniques.mjs` seed, 7–10 records) — the proposal states this must be
"written in a frontier-model session with a human — not an autonomous run."
Overnight work builds the schema, the sync scaffolding, and the coverage
audit script; it does not author technique records claiming a stylistic
pattern without Joey (or Wyatt) in the loop to check them against the actual
corpus.

**Approved by:** Joey (direct instruction to build the full proposal
overnight, 2026-08-23 22:01 PDT); architecture calls within it made under
existing Decision Authority (CLAUDE.md: AI may write code, refactor,
document decisions for non-money, non-infra-credential calls without asking).

---

## 2026-08-24 — Watchdog alarm remediation: six alerts fixed at the architecture level

Six watchdog/brief-mailer alerts fired at once (Joey forwarded them). Root-caused
and fixed persistently so each stops re-firing, rather than muting:

1. **Knowledge-engine current-tier "stale" (freshness check crashed).**
   `scripts/knowledge-freshness.mjs` imported the worker's `@supabase/supabase-js`
   client at module load, but `watchdog.yml` runs it with no `npm ci` (it is
   deliberately dependency-free) → `ERR_MODULE_NOT_FOUND` crash reported as
   exit 1 → false daily page. Rewrote it to query PostgREST via the built-in
   `fetch` — zero third-party deps — and to exit 2 (skip, not alarm) when the
   `knowledge_doc` table is absent (pre-migration) or creds are unset.

2. **news-worker failing every 4h (email 6) + current tier genuinely empty
   (email 1's real cause).** The worker crashed (exit 1) on schema-cache errors
   for columns/tables from unapplied knowledge-engine migrations
   (`resolved_tier`, `symbol_lexicon`, `news_story.extracted_at`). Applying
   those needs `SUPABASE_DB_URL` (a direct Postgres connection), which is not a
   repo secret and cannot be added by an agent (guard-denied) — it stays
   HUMAN-ACTIONS #14 (Wyatt, `npm run db:migrate`). To stop the daily CI noise
   while that is pending, `apps/worker/src/index.ts` now treats
   `/schema cache|does not exist/` errors as a degraded no-op (job stays green,
   matching the worker's "zero sources = no-op usefully" design) while genuine
   errors still fail. Those PostgREST codes fire only when an object is truly
   absent, so once migrated the same calls succeed and real failures resurface —
   no masking.

3. **Content Shift lane liveness alarm (email 3).** The standalone Content Shift
   cloud routine was deleted when it was folded into the Vault Run
   (HUMAN-ACTIONS #11 / PR #2289), so `content-shift/*` branches can no longer
   appear and the `check_lane "content-shift/"` in watchdog.yml alarmed daily.
   Deleted that one line — the exact migration the check's own comment
   prescribed for this moment. The `vault/` lane check stays.

4. **Karen / CIE stale 255h (email 4) — the architecture fix.** Karen ran only
   as a Wyatt-account Claude routine and went dark 10+ days unseen. Per CLAUDE.md
   "Freshness on Actions, judgment on routines," the deterministic half (detect
   + file tickets) moved to a new GitHub Action `.github/workflows/cie-scan.yml`
   (`run.mjs all --no-images --create`, twice weekly, zero LLM, `GITHUB_TOKEN` +
   `SOCIAL_POSTER_PAT` to land the report PR on protected `main` — same pattern
   as growth-snapshot.yml). CIE report freshness no longer depends on a founder's
   Claude login; the routine is now needed only for the AI `Karen Deep` review.

5. **PR #2175 stuck on `build` 8 days (email 5).** Its branch was 52 commits
   behind with a stale generated vault (`check:generated` red). Re-applied its
   four context-field trims cleanly on current `main` (#3160, green) and closed
   #2175 as superseded.

6. **"FB group export never closed" (email 2) — false positive.** watchdog.yml's
   skip-guard `grep -q "slug:"` matched the `{ slug: 'example-group-slug' }`
   EXAMPLE in a doc comment, so it never took the intended skip branch while
   `FB_GROUPS_CHECKLIST` is `[]` (HUMAN-ACTIONS #16 still open). Replaced it with
   a real array-length check via `node -e` (import the module), and the skip
   branch now closes any standing alert so the pre-configuration state self-heals.

Approved under existing Decision Authority (CLAUDE.md: AI may write code,
refactor, fix CI/workflows, document decisions for non-money, non-credential
calls). The one credential-gated piece — applying the DB migrations — remains
HUMAN-ACTIONS #14 (Wyatt); the worker/freshness degrade above is what stops the
alarms in the meantime without masking a real regression.

## 2026-08-25 — Reversed: Reddit fan-source posture now includes comment bodies

**Context:** the 2026-08-23 knowledge-engine kickoff entry (item 4, above)
set Reddit-via-RSS to aggregate-only, hashed author, no comment bodies
beyond what a public RSS already exposes — the most conservative posture
available at build time, deliberately narrow pending a real product call.
That call has now been made.

**Decision:** Reddit comment bodies (not just post titles/selftext) are now
in scope for the fan-signal/theory-detection pipeline. Joey's reasoning,
verbatim: "that's public info, reddit people WANT their info public, that's
the entire idea behind the site. I am an avid redditor and moderator, this
is fact." Joey personally moderates Reddit communities and is speaking from
direct standing in that community, not a guess — the prior posture's caution
was appropriate given the alternative was pure speculation about Reddit
users' expectations at build time.

**Scope, still to be engineered:** comment threads (not just post bodies) on
relevant subreddits become a real extract-stage input, specifically for
detecting Easter-egg/theory/new-song discussion signal — the exact gap
flagged in the 2026-08-25 architect (Fable) review dispatched this session.
Hashed-author convention and every other privacy safeguard from the 2026-08-23
entry stay in force (this reverses ONLY the no-comment-bodies clause, nothing
else in item 4). Which subreddits, comment-depth/volume caps, and how this
interacts with the parked Reddit Data API request (`HUMAN-ACTIONS.md` #12
item... — see that file for current status) are engineering-scope questions
for whoever implements this, not re-opened by this entry.

**Approved by:** Joey, in chat, 2026-08-25 06:38 PDT.

## 2026-08-25 — Detection-triggered social auto-post: confirmed live, not staged; email on every send

**Context:** the "auto-stage social posts on official-upload detection"
recommendation (2026-08-25 architect review + Joey's earlier "I want both,
auto-stage and notify") ran into a real finding during implementation: this
repo's social queue has had NO per-item founder-approval gate since
2026-07-25 (`social/README.md`, `scripts/social/lib/queue.mjs`) — a file
dropped in `social/queue/` with a near-term `scheduledAt` posts live on the
next `social-poster.yml` cycle, no human review. "Auto-stage" as a
safe-sounding middle ground doesn't exist in the current pipeline.

**Decision:** Joey confirmed directly — no review gate wanted. Detection-
triggered posts (official YouTube uploads, etc.) go straight into the
existing queue mechanism exactly like every other social draft and post
automatically on their scheduled time, same as today's Content Shift
drafts. No new approval step, no new safety gate.

**Also decided:** an email notification fires on every social post that
actually goes out (not just failures — see the separate `social-poster.yml`
failure-alert fix landing the same night), with a link to each platform the
post reached. Joey's words: "I dont mind more emails for social" — this is
an explicit, deliberate exception to the 2026-08-23 1-2/day founder-email
cap, scoped only to social-post notifications.

**Approved by:** Joey, in chat, 2026-08-25 06:49 PDT.

## 2026-08-25 — X + Instagram pairing is mandatory for every social campaign

**Context:** the Grammy Museum Icon Sessions campaign surfaced the actual
delivery gap: its queue item targeted X only, even though Joey expected the
campaign to reach X, Instagram, and Facebook together. The poster has no
single “post everywhere” item type. An `x` item reaches only X; an
`instagram` item reaches Instagram and then uses the existing
`FB_PAGE_ID`/`IG_ACCESS_TOKEN` cross-post path to reach Facebook. The posted
history confirmed this was not an isolated miss: most campaigns had been
authored for only one platform, with an Instagram sibling added only when a
drafter happened to remember.

**Decision:** every real social campaign is authored as a pair in the same
change: one queue item with `platform: "x"` and one with
`platform: "instagram"`, both carrying the same story-unique `campaign`
value. The two bodies remain platform-native rather than copies. Facebook is
covered by the Instagram item’s existing automatic cross-post, so no separate
Facebook queue item is drafted. A genuinely unsuitable format may be
single-platform only when its `why` contains an explicit
`Single-platform exception: <specific human-readable reason>` note; omission,
missing media, or convenience is not an exception. Historical gaps are
reported, not automatically backfilled.

**Approved by:** Joey, in chat, 2026-08-25.

## 2026-08-25 — social-ledger unprotected branch: dedupe correctness no longer depends on a PR merging (issue #2040)

**Context:** two incidents (2026-07-17, 2026-08-11/12, issue #2031) shared
one structural cause — the poster's source of truth for "what already
posted" is `social/posted/` on `main`, and writing to it required a
throwaway-branch PR to merge. Any failure of that merge (allowlist gap,
disarm guard, a conflicting state PR, a required check that never ran) left
the ledger silently stale, and posting on a stale ledger manufactures live
duplicates Instagram/Facebook cannot delete after the fact. PR #2039
mitigated this (state PRs auto-merge again; the poster fails closed while
one is open) but did not remove the dependency itself. The stakes rose the
same night this fix landed: Joey confirmed social posting has NO human
review gate at all any more (see the entry immediately above) — this ledger
is now the last real safety net against a live duplicate, with a
post-notification email the only other signal.

**Decision:** implemented Option A from issue #2040 — a dedicated
UNPROTECTED branch, `social-ledger`, that `social-poster.yml` pushes to
directly with a plain `git push` (no PR, no required check; confirmed via
the repo's rulesets API that `protect-main` scopes to `refs/heads/main`
only, so this branch is untouched by it). Each run:

1. Overlays `social-ledger`'s `social/queue|posted|failed` onto the main
   checkout ADDITIVELY (`git archive | tar -x` — writes files the ledger
   has, never deletes a file main already has), so post-queue.mjs always
   sees the union of what main knows and what this job has ever posted.
2. Posts as before, then immediately pushes the updated ledger straight to
   `social-ledger` — a plain fast-forward, each commit parented on the
   branch's own previous tip, no `--force`. If this push fails, the run
   goes red in THAT run, not silently three runs later.
3. Still opens the existing throwaway-branch auto-merge PR into `main`
   (issue #2031's mechanism, unchanged), but that PR is now VISIBILITY-only
   — folding the ledger back into `main` for humans and for
   check-drafts.mjs's recent-history heuristics, not a correctness
   dependency. A stuck fold-back PR is a staleness-on-main problem now, not
   a duplicate-post risk.

Rejected Option B (treat platform APIs as the dedupe source of truth at
post time) per the issue's own recommendation: it adds a network call and
X's lookup limits on every run for a check the repo-side ledger already
does deterministically and offline; Option A also let the existing
fold-back-PR/allowlist/append-only mechanics from PR #2039 be reused almost
unchanged instead of replaced.

**Why this is the durable fix, not another mitigation:** every prior fix in
this class (the PAT fix, the allowlist fix, PR #2039's fail-closed guard)
still had "did the merge into `main` succeed" somewhere on the critical
path. This one doesn't — the write that correctness depends on is a direct,
unprotected `git push`, and the PR path left in the workflow is provably
non-load-bearing (verified locally: a simulated stuck/unmerged fold-back PR
still let a second run correctly detect the duplicate via the ledger
branch alone).

**Approved by:** Joey directed this fix directly in the same session that
confirmed no human review gate remains on social posting (context above),
explicitly as a design task with engineering judgment on the approach. The
issue itself flagged "needs a small spec + Wyatt's call" at filing time;
that predates both the no-review-gate confirmation and the 2026-08-22
loosening of AI decision authority to include merge/push. This entry is
that spec, filed with the implementing PR per CLAUDE.md rule 6 — Wyatt has
not separately reviewed the design; flag for his attention if he wants to
revisit the Option A vs. B call.

## 2026-08-31 — Tier-2 optimization T-13/T-14: two live triggers disabled by founder

Following Fable's Tier-2 cost/benefit analysis (`docs/TIER2-OPTIMIZATION.md`),
Joey disabled two live claude.ai scheduled routines directly in the routines
UI, since only an operator-authenticated session can flip a live trigger
(no repo-side RemoteTrigger access exists in any worker sandbox):

1. **Marjorie — 8 PM Evening Delta** (`trig_01L2EG5veWBQwMowaykXAi6B`, T-13).
   Disabled as a warm spare — prompt preserved at
   `docs/agents/runner-prompts/marjorie-delta.md`, trigger config not
   deleted, reversible by re-enabling in the routines UI.
2. **swift2 Getty purge — GitHub GC watch** (`trig_018QuJozjMr1bYMPcqgKUmvL`,
   T-14). Disabled after independently re-confirming the purge it watchdogs
   is complete (zero `media.gettyimages.com` references anywhere in the
   repo; PR #3246, merged 2026-08-25, retired the last live comp URLs).
   This trigger had no prompt file, so its full `job_config` (schedule,
   sources, model) was not captured before disable — not recoverable from
   this repo if ever needed again; a fresh watchdog would need to be
   authored from scratch.

`docs/agents/runners.md`'s live trigger table updated to reflect both as
disabled (⛔, not removed). Fleet count corrected: 23 Swift2 routines total,
21 enabled in the standing fleet (Lex depth and Marjorie's delta both
paused).

## 2026-09-01 — T-20 Phase 1: attribution-trailer sync to all 24 live Tier-2 routines complete

Per HUMAN-ACTIONS.md item #37, synced every live routine's inline
`job_config` prompt to its current `docs/agents/runner-prompts/` file
content (never a partial PUT — `get` the trigger, replace only the
`prompt` field in the full returned `job_config`, PUT the whole object
back). 21 of the 24 tracked routines carry a live prompt and were
re-synced; the remaining 3 were out of scope by design (Karen Deep review
and the Notification-quality desk are approved but not yet created; News
Triage's recall-check trigger was created fresh, already carrying the
trailer, under item #36 the same session).

Every re-synced routine now includes the `## Attribution trailer (T-20
Phase 1)` section verbatim, so every PR/issue it opens from here forward
carries a `Tier-2: <routine name>` line — the input Phase 2's daily
per-routine telemetry rollup in Marjorie's Founders' Brief will read.
**This date starts the "season for a few days of real PRs" clock** —
Phase 2 should not be built to read real counts before a few days of
post-sync output exist.

Two routines kept a deliberate divergence from their file beyond the
trailer itself, both judgment calls, not oversights:
- **Kevin — S3 comment radar**: the repo file's cadence description does
  not match the trigger's real twice-daily (`23 1,13 * * *`) schedule; the
  live prompt's cadence text already correctly described the real
  schedule. Resynced the trailer only, left the (correct) live cadence
  text as-is, and flagged the file itself as needing a fix — inverted from
  the usual "file is truth" default, and worth fixing in the file so a
  future full resync doesn't regress it.
- **The Vault Run**: its live prompt is deliberately a short pointer, not
  the full ~12KB orchestrator-contract file — the file's own text warns
  against baking that much undocumented instruction inline. Appended only
  the trailer.

**Marjorie — 8 PM Evening Delta** was re-synced (its file-sourced prompt
now carries the trailer too) but left `enabled: false`, unchanged from its
T-13 disable (see the 2026-08-31 entry above).

Commented on kanban card `t_017c1e5b` with this same completion date so
Phase 2 work knows when it's safe to start reading real per-routine
output counts.

**Follow-ups surfaced, not part of this item, not actioned:** the 4
MCP connectors auto-attached to the new recall-check trigger on creation
(item #36) still need manual removal via the routines UI; Laura's live
`cron_expression` (`20 18 * * *`) differs from this file's table
(`20 18 * * 2,5`); Austin's live model may not yet match the
`claude-opus-4-8` 2-week trial the table already records as decided
(D5=A) — worth a live re-check; Karen's pending rename is tracked
separately as issue #3616.

## 2026-09-05 — The mobile app ships the website in a native shell (WebView), native port deferred

**Decision (Wyatt, owner, in session 2026-09-05 — final; Joey informed via #531):**
`apps/mobile` renders **www.longlivets.com in a full-screen WebView**
(`components/SiteShell.tsx`) and keeps everything built natively around it:
device registry, opt-in push registration, the bell → notification settings,
the inbox, and notification deep links (which now navigate the WebView to the
matching site URL). The native Vault navigator (`VaultNavigator.tsx`,
`EraTimeline.tsx`) stays in the tree unmounted as the long-term port target.

**Why:** the first TestFlight build (v1.0.0 build 3, 2026-09-05) exposed that
the two apps had diverged completely. The website is the self-contained
experience layer under `apps/web/lib/longlive` (~64k lines, 99 components,
generated in-repo content — see `docs/longlive-experience.md`); the native
app was the ~2k-line Supabase "Vault" MVP that `docs/architecture.md` intended
the web to converge on, which never happened. Porting the site to React
Native is weeks of work; a shell ships the real product today and every web
deploy reaches the app instantly. Reversible: a later build can swap the
shell for native screens one at a time.

**Accepted risk:** App Store guideline 4.2 (minimum functionality) rejects
"repackaged websites". The native push/settings/inbox surface, deep links,
and in-app offline handling are the defense. If App Review rejects on 4.2,
the fallback is to re-mount `VaultNavigator` as an additional native tab
rather than argue.

**Consequences:** the `/privacy` mobile section and both stores' data-safety
answers now inherit the website's collection (feedback text, mood/Clownbot
text to the Claude API, Vercel Web Analytics, Clownbot cookie) on top of the
device id + push token — App Privacy label becomes Identifiers (Device ID,
User ID), User Content, Usage Data, all not linked, no tracking.
`apps/mobile/lib/vault.ts` and `@swift2/core` are no longer called from
the mounted app; `architecture.md`'s "reuse packages/* unchanged" holds only
for the deferred native port.

## 2026-09-05 — Convergence decisions D1–D4 ratified: one content bundle, two renderers on one core, progressive native port, EAS Update

**Decided by:** Wyatt (owner), in session, 2026-09-05 — final, not pending
Joey's confirmation. Joey informed via issue #531. Spec:
`docs/specs/2026-09-05-one-source-three-surfaces.md` (now marked ratified).

- **D1 — Content source of truth = git seeds → published, versioned bundle.**
  Authoring stays in `supabase/seed/**` (the content agents are untouched);
  `scripts/build-content-bundle.mjs` publishes a hashed JSON bundle on every
  merge that web, iOS and Android all read through `packages/content`.
  Supabase keeps only dynamic data (devices, prefs, notification events,
  clown memory). *Rejected:* Supabase as the runtime content source — it
  re-creates the stale-production failure of #723/#725 and puts a DB call in
  every page load.
- **D2 — Two renderers, one headless core.** Next.js stays for the web,
  React Native for mobile; both consume `packages/experience`. *Rejected:*
  a universal react-native-web app — a full rewrite of a working 64k-line
  site with weaker SEO and performance.
- **D3 — Progressive native port, route by route, behind flags, with the
  WebView shell as fallback** until the last route lands. *Rejected:*
  big-bang rewrite behind the shell (months with nothing shipping).
- **D4 — EAS Update for JS-only mobile changes**, fingerprint runtime
  policy; store builds only when native code changes. *Rejected:* store
  builds only (the app would lag the web by days on every change).

**Why now:** the WebView shell (entry above) is a stop-gap; without these
four calls no Phase 1+ card in the spec was Ready. All phases are unblocked.

## 2026-09-05 — Mobile release train: iOS and Android ship as one unit, from EAS, never from a laptop

**Decided by:** Wyatt (owner), in session, 2026-09-05 — "I don't want one to
ever fall behind the other or we accidentally only push out fixes to half
of our users." Runbook: `docs/mobile-release.md`.

**What:** every merge to `main` touching `apps/mobile/**` or
`packages/**` triggers `apps/mobile/.eas/workflows/release.yml` (an EAS
Workflow, kicked off by `.github/workflows/mobile-release.yml`). EAS
fingerprints the commit's native layer for each platform; platforms whose
fingerprint already has a production build get ONE over-the-air update
group (both platforms in one job); platforms without one get a store build,
and **neither platform is submitted until both builds succeed**. An
independent check, `scripts/mobile/check-parity.mjs` (run by
`.github/workflows/mobile-parity.yml` every 6h and after every train),
raises one persistent alert issue if the platforms' latest builds or
updates diverge (`STRANDED_OTA`, `SPLIT_UPDATE`, `VERSION_SKEW`,
`BUILD_LAG`) or if it cannot run.

**Why now:** the 2026-09-05 manual builds of `main` failed on both platforms
in `CONFIGURE_EXPO_UPDATES` with a runtime-version mismatch — the
fingerprint computed on a Windows checkout of this monorepo differs from the
one EAS computes (hoisting paths for `@expo/config-plugins`). A laptop in the
loop is therefore not just a process risk but a correctness bug: a build
that did slip through would never match an OTA update. Separately, the Play
internal track was still on the 2026-08-30 bundle while iOS had moved to
build 4 — exactly the half-shipped state this rules out.

**Supersedes:** `.github/workflows/eas-update.yml` (OS-040), which
published per-platform, unconditionally, with no store-build path — removed.
The `production-local` iOS profile (PR #3809) becomes a stop-gap to retire
once HUMAN-ACTIONS #45 moves the iOS credentials into EAS.

**Human prerequisites (filed):** #44 `EXPO_TOKEN` repo secret; #45 iOS
credentials + ASC key into EAS; #46 Google Play service-account key into
EAS. Until all three exist the train fails loudly on both platforms rather
than shipping one.

**Alternatives rejected:** GitHub Actions running `eas build` per platform
with base64 secrets (puts signing material in a second secret store and
keeps the runner's fingerprint in play); keeping manual `eas build` +
manual Play upload (the failure mode this replaces).

## 2026-09-30 — Facebook export collects via a Chrome extension, not CDP

Facebook stunts the feed (about 3 slots, never infinite) for any
CDP-controlled Chrome, including plain Chrome with a debugging port, while the
same profile in a normal browser loads fine. The weekly export therefore uses
a content-script extension loaded unpacked in the dedicated profile; Chrome is
started with no `--remote-debugging-port`, and the extension talks only to a
local receiver on `127.0.0.1` with a per-run random token, from its background
worker. **Removed:** the Puppeteer collector (`fb-export-browser.mjs`,
`fb-export-collect.mjs`, `fb-export-profile.mjs`), the DPAPI login and the
`--probe-profile` path. New stop status `stunted` halts the run like a
checkpoint. **Comments** are collected but private and local (per #4649): stored
only under `%LOCALAPPDATA%\longlive-fb\comments`, never in the repo or uploaded.
**Trade-off:** the extension must be loaded by hand once (Chrome 137+ ignores
`--load-extension`) and the profile must stay logged in.

## 2026-10-01 — auto-merge-content disarms only the auto-merge it armed (#4680)

`auto-merge-content.yml` used to run `--disable-auto` on every non-`enabled` verdict, stranding agent PRs that set `gh pr merge --auto` themselves. It now stamps an `automerge:content` label before arming and disarms (and unlabels) only when that label is present; `social-draft` PRs, `social-poster/state-*` branches and the social-draft decline verdict keep the always-disarm behaviour. Tested in `scripts/automerge-own-arm.test.ts`.

## 2026-10-04 — Shared (DOM) UI is the default for everyone; legacy native UI to be deleted later

**Decision (Joey, CEO, 2026-10-04 16:03):** the shared (DOM) UI becomes everyone's default now; the legacy native UI will be deleted in a later PR. This supersedes the "default-off until S7+S8" roadmap.

- Android-only for now (PM, 2026-10-04): the iOS shared UI never reaches ready on iPhone yet, so iOS reads a separate gate `sharedUiIos` (default and JSON `false`); Android reads `sharedUi`. iOS is enabled by a one-line JSON/OTA change after the iOS DOM fix is verified on device. An iOS cache-miss is native `flag-off` (the legacy interim UI).
- A committed attempt write is bounded at 3000 ms; a hung write mounts native `attempt-failed`.
- `DEFAULT_ROUTE_FLAGS.sharedUi = true`; `config/mobile/app-config.json` ships `sharedUi: true` and `watchdogReports: false` (global auto-reporting is deferred until shared sampling/aggregation exists).
- Launch reads exactly two local inputs in parallel: the watchdog record (safety; fail-closed to native on read failure) and the last-good flag cache (an explicit cached OFF is honoured). The Diagnostics "Force shared UI" control and its SecureStore key are removed. `PENDING_MAX_MS` stays 1500 and pending expiry is terminal for the launch: no late swap of an interactive native UI; the next launch decides normally.
- Interim: strikes, fallback and quarantine are unchanged, and the fallback surface is the Recovery screen; only `flag-off` (kill switch) shows the legacy native UI until PR3.
- Order: the S8 drill moves before the deletion PR (PR3); S7 becomes production telemetry.
- Kill switch: JSON `sharedUi: false`, effective on the next launch.
- Wrong-signal threshold: any `quarantined` or `ready-timeout` `[watchdog]`/`[diag]` report from testers/devices that send reports (absolute, not a percentage).

## 2026-10-04 — One UI PR3: the legacy native UI is deleted (draft, gated on the S8 drill)

**Decision (Joey, CEO, 2026-10-04):** users never see the legacy native UI, so it is deleted rather than kept as a fallback. Supersedes the "legacy native UI to be deleted later" interim above. **Do not merge before the S8 device drill passes** (force DOM failure + airplane mode, Android and iPhone).

- Deleted: `NativeScreenRouter`, `SiteShell`, `VaultNavigator`, `BottomTabBar`, every native Era/Thread/Song/Track/Community/Merch/Clown/Search/Legal/Settings/Onboarding screen with its helpers, data layers (`vault`, `*-data`, `clown-client`, `mood-client`), hooks (`use-native-screen-state`, `settings-entry`, `visible-screen`, `recovery-surface`) and tests.
- Kept: UpdateRequired, Recovery, Inbox overlay (About/Diagnostics via the hot corner), tap/deep-link intake, `registerDevice`, the watchdog, the JSON route keys in `config/mobile/app-config.json` (old OTAs parse them) and `react-native-webview` in `package.json` (removing it changes the native fingerprint and forces a store build).
- `flag-off` now shows the Recovery screen. The kill switch for the legacy UI no longer exists; the emergency lever is an OTA rollback (`mobile-rollback.yml`).
- `lib/routes.ts` shrinks to `sharedUi`; Diagnostics override remnants (`clearOverride`, the `override` want-source) are removed from the watchdog.
- Native fingerprint is unchanged: no `package.json`, `app.json` or plugin edits.

## 2026-10-04 — Phones are portrait-only; feedback stays in the public repo for now

Joey, 2026-10-04 21:06 PDT; Fable concurred.

**Phone orientation.** The app is portrait-only on phones; tablets rotate. This is an accepted divergence from the website (listed in `docs/one-ui/parity.md`). Rationale: platform convention for content and fan apps, and it avoids a second test matrix. Revisit if user feedback asks. Watch: fullscreen video must still rotate under the lock; if it does not, unlock on fullscreen and relock, never a global unlock.

**Feedback destination.** Feedback issues stay in the public `JW-Incorporated/swift2` repo for now. The founder wants a private repo eventually. Deferred because five same-repo consumers read `user-feedback` issues through the repo-scoped `GITHUB_TOKEN`: `routine-marjorie-triage.yml`, Kevin's daily-desk digest, `scripts/marjorie/lib/status-fans.mjs`, `scripts/ops/unowned-sweep.mjs` and assemble-brief. Privacy mitigations in place: #5029 disclosure, #5085 minimisation, #5098 escaping. The feedback form now says "Posted publicly on GitHub — please don't include personal details." Tracked in the move-to-private issue.

## 2026-10-05 — The app may cache other sites' photos on the device for offline use (#5112)

Joey, 2026-10-05 05:52 PDT, in chat: "Yes the app can store other sites photos for offline use."

**Decision.** The Expo app extends its offline art cache (#5111) to the third-party primary images of recently viewed eras. The cache is on-device only and is never re-served, uploaded or shared: the same as a browser cache holding the pages a user opened. It stays under the existing 40 MB LRU cap, 10 MB session budget, 5 MB per-item ceiling and next-launch orphan sweep.

**Shape.** Trigger is the reader's `route` event snapshot (`snap.eraId`, #5123), read natively; no new bridge message. After content has loaded and interactions settle, `syncEra` fetches the current era first, then the last 2 viewed eras (MRU list in the manifest). MRU eras' third-party URLs count as referenced, so they are not evicted as orphans. Guard against hotlink placeholders: `image/*` content-type, HEAD Content-Length of at least 2 KB, and a JPEG/PNG/WebP/GIF magic-byte check after download. A 429 skips that host for the session. Requests carry a descriptive `User-Agent` (supported by `File.downloadFileAsync` headers in expo-file-system 57).

## 2026-10-05 — Shared UI ships default-on for iOS without the iOS-1 device session

Joey, 2026-10-05 06:48 PDT: land the held One UI stack now, at risk, without the iOS device check.

**Decision.** `sharedUiIos` is true in both the shipped `config/mobile/app-config.json` and the compiled `DEFAULT_ROUTE_FLAGS` (a fresh install has no cached config and uses the compiled default). Android was already on, so both platforms default ON.

**Rollback.** Remote config `sharedUiIos: false` (devices with a cached config) plus the watchdog fallback to Recovery. Post-landing iOS confirmation stays on HUMAN-ACTIONS HA #100.

## 2026-10-05 — Privacy policy corrected to describe the app as the shared UI in a web view with analytics off

Parity audit PA-3/PA-4. The policy still described native screens, in-app website analytics on Privacy/Terms/Support, and a cookie-based Clownbot identity. Code: the app renders the shared UI in an in-app web view (`apps/mobile/dom/AppReader.tsx`), legal pages render from the bundled copy (`apps/mobile/dom/slots/legal-overlay.tsx`), `@vercel/analytics` is only in `apps/web`, and the app Clownbot identity is a bearer token in secure storage. Policy copy and the parity manifest entry (`analytics-web-only`) corrected; `data-inventory.ts` and the store data-safety doc are left as-is (founder decision, over-declaring is safe).

## 2026-10-05 — Watchdog: in-launch failures never make Recovery sticky; ready timeout 20 s

Fable ruling 2026-10-05 07:40 (revises its 2026-10-04 16:30 ruling in part).

**Decision.** In-launch failures (ready-timeout, dom-error, webview-terminated/render-gone, protocol: everything the attempt monitor's `onStrike` sees) send this launch to Recovery and record `state: 'failed'` plus `lastReason` via `recordLaunchFailure`. `strikes`, `fallbackLaunchesRemaining` and `fallbackCycles` are untouched, so the next cold launch always attempts DOM; an in-launch failure never owes a fallback launch and never quarantines. Cross-launch deaths (`decideMount`: attempting and not backgrounded, abandoned-repeated) are unchanged: 2 consecutive deaths without ready owe a fallback launch, 2 cycles quarantine. `READY_TIMEOUT_MS` 10 s to 20 s (one constant, no first-launch special case). Retry counter semantics unchanged. No schema `v` bump (old records still parse). `pending-expired` removed from `NativeReason` and the `slow` RecoveryScreen variant deleted (dead). Every in-launch failure is reported when `watchdogReports` is on (previously only fallback/quarantined).

**Why.** A slow-but-working first launch hit the 10 s timeout twice, which owed a fallback launch and then quarantined the build: a healthy build became permanently Recovery until the next OTA.

## 2026-10-05 — ops-fixer routine: a bot may edit workflows and scripts and land its own fix (founder decision A)

Joey, 2026-10-05 15:50 PDT, in chat: "A. But minimal guard rails. I want it to fix everything without needing me."

**Decision.** Option A: a dedicated `ops-fixer` routine (`.github/workflows/routine-ops-fix.yml`, charter `docs/agents/ops-fixer.md`) fixes any bot or automation problem Marjorie routes to it, including `.github/workflows/**`, `scripts/**`, configs, prompts and app code. Its PR must pass CI and then auto-merges. Exactly four guard rails, nothing more:

1. Never read/print/change secret VALUES; never run `gh secret`/`gh variable` mutations. If a fix needs a secret value set → file a HUMAN-ACTIONS.md item (format v2) and stop. (May reference secret NAMES in workflow YAML.)
2. Never force-push, never delete branches other than its own merged fix branch, never delete data (DB rows, storage objects, issues), never disable/modify branch protection or repository rulesets.
3. Never run the social live-send paths (`scripts/social/post-queue.mjs`, `delete-media.mjs`) and never modify social approval/signing logic (`social-approval-poll.yml` HMAC/stamp code, `scripts/automerge-social-approval-gate.mjs`) or write "approval" keys into `social/queue/**`. It MAY fix other social/Tree code.
4. Merge only via `gh pr merge <n> --squash --auto --delete-branch` so the required checks (`build`, `parity-gate`) gate it; never bypass checks.

Max 2 attempts per issue, then `ops-fix:stuck` plus a paste-ready prompt (founder addendum, 15:51 PDT: a bot that cannot fix something posts a copy-paste prompt and where to paste it, not a problem description). `scripts/marjorie/ops-fix-guard.mjs` enforces rails 1-3 on the diff before merge.

**Supersedes in part** the 2026-08-11 merge-delegation proposal's "workflows/CI: human merge" line, for this routine only, by the founder's explicit choice. Pushing under `.github/workflows/**` additionally needs the "Workflows: Read and write" permission, so the routine uses a dedicated `OPS_FIXER_PAT` (falling back to `SOCIAL_POSTER_PAT`) rather than widening the social poster's token (HUMAN-ACTIONS #108). Review round 1 hardened enforcement without adding rails: an issue-author + label trust gate before the agent, a deterministic 2-run cap, a post-agent `finish` job that runs the guard from main's copy and disables auto-merge on a violation, and a guard that refuses edits to the ops-fixer's own machinery and the required-check workflows.

**Update 2026-10-05:** OPS_FIXER_PAT (classic PAT with scopes Repo and Workflows) created and saved as `OPS_FIXER_PAT` secret; HA #108 resolved.

## 2026-10-05 — Bots self-heal: routine failures auto-file to Marjorie; founder only for founder-only items

Joey, 2026-10-05 (BOTS-LOOP; the founder requirement added in chat the same day is item 4 below).

**Decision.** (1) `bot-failure-triage.yml` (plain Action, no LLM, `workflow_run` on every `routine-*`) files ONE deduped issue per failed workflow per UTC day — hidden marker `<!-- routine-failure: <workflow> <date> -->`, labels `desk:ops` + `marjorie-filed` + `routine-failure`, the failing job and step names and the run URL only — no log text, the repo being public; Marjorie reads the logs via the run URL; a repeat failure the same day adds at most one comment an hour and five in all, a closed same-day issue is commented on never duplicated or reopened, a timeout-minutes stop (reported as cancelled) is detected only from the cancelled job's check-run annotation ("exceeded the maximum execution time"; a plain "The operation was canceled." is a manual stop and is skipped, as is an unreadable annotation, with a warning) — max-turns stops surface as `failure`, so no log is parsed, dispatches have their own 6-a-day cap, and `routine-ops-fix` failures are labelled `ops-fix:stuck` and never dispatched back — and starts `routine-marjorie-ask-response.yml` through the existing guarded dispatcher (creation only, once per issue, 6 a day, never on itself). Tree's `desk:tree` draft receipts are adopted into the same mechanism (labels and markers added, `desk:tree` swapped for `desk:ops` because exactly one `desk:*` label means "routed"), not duplicated. Logic and tests: `scripts/marjorie/routine-failure-triage.mjs`. (2) Tree's errors, blockers, broken links, missing data and tool failures always go to Marjorie (`loop-live.mjs save-help --error`; `"kind": "error"` in `needsFromMarjorie`) and are NOT counted against the 2-a-day help cap, which stays for discretionary asks (backstop: 6 error asks a day). Tree never messages the founder about an error. (3) Marjorie diagnoses a routine failure and REROUTEs it to the build desk with a concrete fix brief; her weekly review and daily brief re-dispatch any `desk:ops`/`desk:build` issue older than 3 days with no linked PR and list anything older than 7 days once as stuck with the blocker named. (4) **Any escalation to the founder carries WHERE and a complete copy-paste PROMPT**: exactly which session to open ("Claude Code in Documents\Claude\Projects\Swift2", "…\Projects\Hermes" for anything on the Hermes VM, bots, allowlist or doorbell, or literal clicks for a pure login/payment/secret-value action) and a self-contained prompt in a fenced block in the GitHub issue (issue number, context, goal, acceptance check, "open a PR and land it per CLAUDE.md"); the `HUMAN-ACTIONS.md` card (format v2) is only "1. Open Claude Code in <project>. 2. Paste the prompt from issue #N." Never a description alone — rendered and validated (empty parts refused) by `scripts/marjorie/escalate.mjs`. Only genuinely founder-only items (login, payment, secret value, approval, physical-world action) reach the founder, as `HUMAN-ACTIONS.md` cards, not `founder-task` prose. (5) `max_turns` 40 → 80 on `routine-austin-build`, `routine-laura-a11y-walk`, `routine-kevin-daily-desk` and `routine-kevin-s1-karen-solver` (a ceiling, only consumed when needed).

**Why.** Failures sat as red runs or `desk:tree` receipts nobody read; Tree's help ask was optional and capped, so blockers spilled into founder chat; four build routines died on the 40-turn ceiling (#5010). Bots must find, file and fix their own problems; a founder is for what only a founder can do, and then must get something pasteable.

**Out of scope, unchanged** (founder decision pending): any bot write access to `.github/**`, Austin's allowlist, merge authority, `scripts/social/**`, `social/queue/**`, the Hermes VM.

**2026-10-06 amendment.** `workflow_run` is never emitted for a run started with `GITHUB_TOKEN` (run 37392659004, `routine-marjorie-ops`, dispatched by github-actions[bot], failed unseen), so `bot-failure-triage.yml` also runs a half-hourly sweep (`schedule` + `workflow_dispatch`, `routine-failure-triage.mjs --sweep`) over the last 2h of failed `routine-*` runs on main, through the same per-run handler; the daily marker and run-URL check make overlap idempotent (one issue, one dispatch), the day key is the run's completion day, and one global concurrency group serialises sweep and `workflow_run`. `routine-marjorie-ops` `max_turns` 60 → 90.

**2026-10-06 fallback dispatch.** GitHub never emitted a `schedule` event for `bot-failure-triage.yml` (none since 2026-10-06T01:26Z, even after the cron was changed to force re-registration, #5213), though manual dispatch works. GitHub drops most scheduled runs in this repo (watchdog's hourly cron was observed firing every 1–6h on 2026-10-05/06), so `scripts/marjorie/dispatch-triage-sweep.mjs` (skip if the latest triage run started under 25 minutes ago, else `gh workflow run bot-failure-triage.yml --ref main`; a gh error is a warning, never a failure) is called by a final `if: always()` step of `bot-chat-poll.yml` (primary: its ~5-minute clock, throttled to ~30 minutes) and by an independent `triage-sweep-dispatch` job in `watchdog.yml` (backup, schedule events only). The triage cron stays; the global concurrency group makes overlap safe.

**2026-10-06 Clock dispatch table** (supersedes the single-workflow `dispatch-triage-sweep.mjs` above, which is deleted). Delivery over 48h (2026-10-04 to 06): GitHub ran only 2-22% of hourly-or-faster crons — `watchdog` 11/49, `routine-marjorie-ops` 8/48, `marjorie-status` 9/48, `auto-merge-keepup` 10/192 — while daily/weekly crons were ~100%. So `scripts/ops/clock-dispatch.mjs` is table-driven (`scripts/ops/clock-table.json`: `bot-failure-triage.yml` 25 min, `watchdog.yml` 55, `routine-marjorie-ops.yml` 55, `marjorie-status.yml` 55, `auto-merge-keepup.yml` 14): per entry it dispatches on `main` unless a `schedule`/`workflow_dispatch` run started within the gap (`workflow_run` runs ignored), one entry's gh error is a warning that never stops the others, and the script always exits 0. Same two callers: `bot-chat-poll.yml` (primary, ~5-min) and `watchdog.yml`'s backup job (schedule events only; a clock-dispatched watchdog is `workflow_dispatch`, so it never re-dispatches itself). GitHub's crons stay as backup. Double-fire safety: `routine-marjorie-ops` (`marjorie-ops-sweep`), `auto-merge-keepup`, `bot-failure-triage` and `marjorie-status` (per-job groups) already serialise with `cancel-in-progress: false`; `watchdog` gained a job-level `watchdog-daily`/`watchdog-hourly` group (daily in its own lane so a queued hourly run can never replace it). Because `watchdog.yml` treated every `workflow_dispatch` as a manual DAILY run (brief alert, mailer retry, cadence jobs), it gained a boolean `hourly` dispatch input, passed by the clock, that restores hourly-trigger gating. Social workflows are deliberately not in the table (founder decision pending). `routine-marjorie-ops` runs Claude, so its 55-min gap matches its hourly cron (`18 * * * *`) intent, no more.

**2026-10-06 (later) clock table + watchdog retry.** `merch-awin-sync.yml` joined the clock table at `minGapMinutes: 360`: it now succeeds (run 37517840689: 60 changed feeds, 515 pending) but its daily cron would need ~9 days to drain the backlog; every 6h (~4 runs/day, 60 feeds/run at the existing 12s spacing) clears it in ~2 days. It already has `workflow_dispatch` and a `merch-awin-sync` concurrency group with `cancel-in-progress: false`, so a cron+clock overlap queues instead of running two refreshes on one cache. Separately, watchdog daily run 37521424662 lost three steps to one transient `GraphQL: Something went wrong` from `gh issue` calls (alert-opening is daily-only, so a blip cost a day of alerts); `scripts/watchdog/gh-retry.sh` (`gh_retry`: 3 attempts, 5s/15s backoff, retry only on non-zero exit, `::warning::` per retry, original exit code after the 3rd failure) now wraps `upsert-alert.sh`'s gh calls and the per-workflow `OPEN_TITLES` lookup.

**Supersedes in part** the "`.github/**` stays out of every bot's reach" line of the 2026-10-05 "Bots self-heal" entry (and `docs/agents/marjorie.md`): the ops-fixer is the one bot that may edit `.github/**`, under the four rails. Failures of `routine-ops-fix` itself are routed by `bot-failure-triage.yml` to `ops-fix:stuck`, never back to the ops-fixer, and the guard refuses any ops-fixer edit to that triage loop.

## 2026-10-05 — Merch drop-card image auto-merge exemption (founder decision A)

Joey, 2026-10-05 19:14 PDT, in chat: option A — allow merch-official-sync drop-card images to auto-merge.

**Decision.** A narrow carve-out that AMENDS, and does not delete, the 2026-08-11 merge-machinery item 3 ("a social image only auto-merges when it rides with a `social/queue/**.json` draft that `check-drafts.mjs` validated") and the allowlist-scope item 5. An image counts as accompanied ONLY when ALL hold: (1) the PR head branch is `merch-official-sync/*`; (2) the image path is exactly `apps/web/public/social/library/merch-drop-<digits>.png` and the PR newly adds it; (3) the same PR adds at least one top-level `social/inbox/merch-*.json`; (4) the existing branch/author gate already passed for that branch. Every other image case stays fail-closed exactly as before, and `social/queue/` drafts are untouched. The predicate is `scripts/automerge-merch-drop-exemption.mjs` (unit-tested), run from a base-ref checkout in `auto-merge-content.yml`'s `enable` job.

**Why.** merch-official-sync drop PRs (#5162, #5202, #5204) carry a rendered library card plus a `social/inbox` fact sheet but no `social/queue` draft, so every drop needed a manual merge. The inbox fact sheet is the draft intent: Tree drafts the post from it in its next run and the founder still approves that post in #longlive-tree, so no post ships without founder approval.

## 2026-10-06 — Watchdog "failed its last 2 scheduled runs" covers every scheduled workflow

**Decision.** The per-workflow alert now targets every `.github/workflows/*.yml` with a `schedule:` trigger (derived at runtime by `scripts/watchdog/scheduled-failures.mjs`), minus an explicit `EXCLUDE` map with a reason per entry (today: `mobile-parity.yml`, which fails on purpose and raises its own "diverged" issue). It runs on every watchdog trigger so a recovered workflow closes within the hour; opening stays daily-only. Latest settled `schedule`/`workflow_dispatch` runs count; `timed_out` now counts as failing.

**Why.** `link-sweep` and `merch-awin-sync` were red on every daily run 2026-10-02..06 and nobody was alerted: the check only covered a hand-kept list. Alerts #4996 and #5174 also stayed open after a success because the close path only ran in the daily 14:35 pass and only looked at `schedule` events.

**Amended 2026-10-09 (issue #4475 item D).** Consecutive failures are no longer the only alerting shape: the rule is now "the last 2 settled runs both failed, OR >=2 of the last 5 settled runs failed and the newest is one of them." `routine-vault-run.yml` went fail 09-14 / success 09-15 / fail 09-16 and the consecutive-only rule never fired, so a workflow failing every other run was invisible. The newest-run-red precondition is load-bearing — it is what still lets a recovered workflow close its alert on its first green run instead of staying red for five more. The alert TITLE is deliberately unchanged ("failed its last 2 scheduled runs"): it is the alert's dedupe identity across the open/close lifecycle and a verbatim cross-script contract (`alert-router.mjs`'s `workflow-failed-last-2-runs` key, `issue-sweeper-rules.mjs`, the marjorie-ops prompt table), so the body carries which of the two rules actually fired (`scheduled-failures.mjs reason`).

## 2026-10-06 — Agents may flip allowlisted non-secret switches (founder decision, Joey)

**Decision.** `scripts/ops/set-switch.mjs <NAME> <VALUE> --reason "..."` lets agents set an allowlist of NON-SECRET repo variables: every `*_ENABLED` variable the workflows read (`AWARENESS_LANE_ENABLED`, `BOT_CHAT_ENABLED`, `COMMUNITY_CRAWL_ENABLED`, `COMMUNITY_SCAN_ENABLED`, `CONCERT_PHOTO_SOURCING_ENABLED`, `REPLY_NOTIFIER_ENABLED`; true/false), `COMMUNITY_CRAWL_BUDGET` (positive integer), and the freezes `SOCIAL_FREEZE` and `CONTENT_AUTOMERGE_FREEZE` and `CODE_SCANNING_ENABLED` with value `true` ONLY (turning security scanning off stays founder-only) (brakes agents engage, only the founder lifts). Secrets, `MARJORIE_EMAIL`, `DISCORD_FOUNDER_IDS`, `OWNER_DISCORD_ID`, `HOME_RELAY_URL` and any name containing TOKEN/KEY/SECRET/PASSWORD/WEBHOOK/ID/EMAIL stay founder-only. The wrapper never deletes (a deleted `SOCIAL_FREEZE` reads as unfrozen) and logs every flip to `docs/ops/switch-ledger.md`. guard.sh still denies all `gh secret` mutation, `gh variable delete` and raw `gh variable set`.

**Why.** The blanket guard deny forced founder relays for harmless flips (HA #56/#60/#61/#65/#68/#112 freeze flips; #84/#54 feature flags). Agents may now engage the social freeze, but only the founder lifts it. An agent may re-enable a founder-paused lane via `*_ENABLED=true` only with a `--reason`, and it is ledgered. Follow-up (security review of PR #5257): guard.sh also denies flag-first CLI forms and non-GET REST calls to the Actions variables/secrets API (`gh api`, `curl`), so the on-only guarantee cannot be bypassed.

## 2026-10-06 — CI check: workflow jobs must install the deps their scripts import

**Decision.** `npm run check:workflow-deps` (ci.yml build-full) fails when a workflow job runs a repo node/tsx script that imports an npm/workspace package (transitively through relative imports) without installing deps, or imports a gitignored `*.generated.*` module without `npm run sync:content`. Builtin-only scripts keep the no-install fast path. Fixed alongside: merch-awin-directory-shortlist/recommendations, merch-e5-evidence, routine-marjorie-weekly-review (collect), merch-audit-detect/authoring (sync:content).

**Why.** `.github/actions/setup-repo` defaults `npm-ci` to false; the trap bit twice in one day (#5219 merch-awin-sync, #5224 appearance-discovery), each red on every scheduled run for days. Second occurrence means an automated check (CLAUDE.md rule 8).

## 2026-10-06 — Social poster and approval poll go on the 5-minute clock

**Decision.** Founder decision (Joey, chat, "social yes"): `social-poster.yml` (minGap 28) and `social-approval-poll.yml` (minGap 14) join `scripts/ops/clock-table.json`, so `clock-dispatch.mjs` starts them from the 5-minute clock; their GitHub cron stays as backup. Dispatched runs are identical to scheduled ones (no `event_name` branching, no inputs; both already have `workflow_dispatch` and a serialising `concurrency` group with `cancel-in-progress: false`). Approval is unchanged: nothing posts without the founder's own Discord check.

**Why.** GitHub delivered about 9 of 96 expected `*/30` poster fires and about 10 of 192 expected 15-minute poll fires per 48h, so approved posts went out late.

## 2026-10-07 — Official music-video stills allowed for social (founder decision 2026-10-07 06:23, "frames yes")

**Decision.** Founder decision (Joey, chat, 2026-10-07 06:23 PDT, "frames yes"; the rights call is his): stills from Taylor Swift's OFFICIAL music videos and official-channel videos may enter the social photo library, toward the stated goal of more than 10,000 good Taylor photos. `scripts/social/source-video-frames.mjs` feeds the existing merge + `import-photo-library.mjs --fetch --write` path from `concert-photo-sourcing.yml` (non-fatal step). Credit `Taylor Swift (official video)`, `source` = the watch URL (so `mediaSource` is always present), tags `official-video` + the era.

**Exclusions (unchanged rules, applied to frames).** Only Taylor Swift's own channel (the vault seed's `Taylor Swift — official YouTube channel` media attribution; kinds music video, short film, performance, behind-the-scenes documentary): never other channels' uploads (talk shows, awards, press, ZAYN), lyric videos or trailers (burned-in text). No AI images, no fan edits. No watermarks: frames with channel bugs, logos or overlays are DROPPED, never cropped; the first/last 3% of a video (title cards, end screens) is skipped, near-black/near-white/flat/blurry/letterboxed frames and near-duplicates are dropped, and the uploader's custom thumbnail (`maxresdefault.jpg`, designed art) is opt-in only. Takedown on request. Posts still need Joey's checkmark in `#longlive-tree`.

**Mechanics.** Mode A = yt-dlp (<=1080p) + ffmpeg scene frames, tried first within a time budget and abandoned on the first YouTube bot-check/403 (datacenter IPs are often refused); Mode B = YouTube's static `maxres1/2/3.jpg` stills, no video download, kept only at >=1280px wide. A committed ledger (`social/video-frames-ledger.json`) makes runs resumable. Separately, in the same PR: the shared importer now normalizes EVERY imported photo (any source) to a 2048px long edge max, never upscaled, JPEG quality 85, metadata stripped (repo size: 10k photos at ~1 MB would be ~10 GB of git history).

**Hardening (review round 1).** Titles/attributions matching `lyric|visualizer|audio|teaser|trailer|behind the scenes|bts` are excluded. Each yt-dlp (5 min) / ffmpeg (3 min) process has a SIGKILL timer, yt-dlp runs with `--socket-timeout 30 --max-filesize 400M` and a pinned version, and the ledger plus candidates file are rewritten after EACH video, so a step timeout loses at most one video. The importer only reads local `file://` frames that resolve (symlinks included) inside `.artifacts/video-scratch/frames` and end in `.jpg`.

**Watermark heuristics and their limits.** (1) Persistent corner mark: per video, each 12%x12% corner patch (on a 160x90 greyscale) is compared with its per-pixel median across the video's frames; a corner where >=70% of frames match (>=75% of pixels within 12 grey levels), the median patch has detail (stddev >=10) and the image centre varies (mean abs diff >=12) is a burned-in logo, and the WHOLE video is dropped and logged, never cropped. Mode B applies it to its 3 stills (all three must match; needs >=3 frames). (2) Title/end card: a frame is dropped when >=50% of its pixels are one flat background (+-12), 0.3%-20% are high-contrast (>90 levels off) ink, AND that ink contains a line of >=6 glyph-sized connected components with matching heights and vertical centres (`lib/frame-text.mjs`). A cheaper rows-crossed test was tried first and rejected: on 45 real stills it dropped 16 good frames (sequins, curtains); the glyph-line test flags 4 of 135 real stills, all genuine title cards. Limits: faint, animated, mid-frame or only-some-frames marks are NOT caught; a static-camera video with a detailed fixed corner and a changing centre can false-positive (dropped, the safe direction); Mode B's 3 stills are a weak sample. Founder review of the first imported batch is the backstop. **Accepted:** a video whose frames the importer later drops (fetch failure, duplicate of an existing hash) is recorded in the ledger and is not retried.

## 2026-10-07 — Social photo library moves to Git LFS

**Decision.** Architect ruling (2026-10-07). `apps/web/public/social/library/photos/**` is stored in Git LFS (`.gitattributes`). Posts load these photos from `https://media.githubusercontent.com/media/JW-Incorporated/swift2/main/apps/web/public` (`PHOTO_MEDIA_BASE_URL`, `mediaUrlFor` in `scripts/social/lib/queue.mjs`), not from longlivets.com. `apps/web/.vercelignore` keeps the folder out of the Vercel deploy. `.lfsconfig` sets `fetchexclude` so clones and CI hold pointers only; no workflow may use `lfs: true` (guarded by `scripts/social/lfs-media.test.ts`). Each `social/photo-library.json` entry records `width`/`height`/`bytes` so `check-drafts` and the pre-compute never read the binary. Never rewrite a photo in place: a new crop is a new id and path. Never `git lfs prune` or rewrite history.

**Why.** The library is heading past 10,000 photos; as plain blobs they bloat every clone, every one of ~92 workflow checkouts, and the website deploy, though the site never references them. Quota: org JW-Incorporated is on GitHub Team, 250 GiB LFS storage and 250 GiB/month bandwidth, so no founder action.

**Follow-ups (2026-10-07, same ruling).** (1) The 1.5 MB image cap in `auto-merge-content.yml` reads the Contents API size, which is the ~131-byte pointer for LFS files, so it is void for library photos; `validate:social` now enforces it from each entry's recorded `bytes` (eight pre-LFS entries are grandfathered in `validate-queue.mjs`). (2) The two workflows that write library photos (`concert-photo-sourcing.yml`, `appearance-discovery.yml` via `.github/actions/commit-and-pr`) run `git lfs install --local` before staging and gate on every new photo being an LFS pointer; `create-pull-request` stays in git-CLI mode (never `sign-commits: true`, which commits via the API and bypasses LFS). `scripts/social/lfs-media.test.ts` pins this.

**Follow-up (2026-10-07, run 37641878433).** The photo-writing workflows also set `git config lfs.locksverify false` (plus the per-URL key) because the git-lfs pre-push hook calls the LFS locks API, which the PAT cannot satisfy (`Unable to verify locks` failed the push after 294 photos imported). `lfs-media.test.ts` pins it.

## 2026-10-07 — Vision quality gate on auto-sourced social photos (founder decision "QC sonnet")

**Decision.** Founder decision (Joey, chat, 2026-10-07 20:19 PDT, "QC sonnet"): every photo the concert-photo-sourcing pipeline (and the local `photos:frames:local` path) imports passes a Claude Sonnet 5.5 vision check before it is written to the library. Approved spend about $18-25/month. Visual audits found roughly 70% of auto-sourced photos off-brief (Taylor a speck in a wide stage shot, press images with no Taylor, crowds, other people dominant, dancer frames, blurry or back-view, cover art or screenshots, sponsor walls, watermarks).

**Cost model (CLAUDE.md: new AI feature gets a cost model before ship).** Model `claude-sonnet-5-5` at $2 per million input tokens, $10 per million output tokens. Image downscaled to 768px long edge for QC (about width x height / 750 = 450-800 tokens), prompt about 300 tokens, structured output about 60 tokens, so about $0.002 per photo. Estimate before measuring: 350 checks per run, one run per day, ceiling about $0.75/day, about $23/month. The measurement below showed the real per-photo cost is about twice the estimate, so the shipped hard cap `QC_MAX_CHECKS_PER_RUN` defaults to 200 checks per run (200 x $0.0041 = $0.82/day, about $24.6/month, inside the approved $18-25); raising it to 350 would cost about $45/month and needs a new founder call. Candidates over the cap are deferred, not imported, and retried next run. A ledger of rejected photos (`social/photo-qc-rejected.json`) means a rejected candidate is never paid for twice. Fail-closed: a missing key, API error, refusal or unparsable answer holds the photo out of the library; nothing is imported unchecked. The check runs worker-side in Actions only, never in a user request path, with the existing `ANTHROPIC_API_KEY` repo secret (no new secret).

**Design.** `scripts/social/photo-qc.mjs` (`qcPhoto`) sends one 768px JPEG plus caption/source/kind with a JSON-schema structured output (`output_config.format`, effort low). The model is told not to identify anyone from facial features; it judges composition, photo type, quality, overlays and consistency with the caption. `keep` requires every positive check and no watermark. Wired into `fetchCandidates` in `import-photo-library.mjs` after normalize and dedupe, before the file is written; `--no-qc` skips it for tests and local maintenance only.

**Measured (3 live calls, 2026-10-07, local video frames).** 1441 input / 139-147 output tokens each, $0.0043 per photo (about 2x the estimate: the rubric prompt plus the 768px image is about 1440 input tokens, and the model writes a 100-140 token verdict). Verdicts were sensible (dancer rejected, off-caption man rejected, stylized effect frame rejected as not a plain photograph). Calibration (same day): turning thinking off (`thinking: { type: "between_tools" }`) and shortening the prompt changed nothing material, because the ~130 output tokens are the JSON verdict itself, not reasoning; 55-photo eval measured 1417 input / 129 output tokens, $0.0041 per photo. A 512px image trial cut that only to $0.00365 and was not adopted (accuracy unverified), so the 768px size and the 200-check cap stand; the $0.0028 target is not reachable with this schema. Ground-truth eval (`scripts/social/photo-qc-eval.mjs`, 55 hand-labelled photos): accuracy 83.6%, 6 of 31 known-drops admitted (19%), 3 of 24 known-keeps rejected. The gate cannot see who is pictured (no face identification), so look-alike drops that fit the caption pass; treat it as a filter for the ~70% obvious misses, not as a guarantee.

**2026-10-15 — P1-28.** P1-28 moved news extract/dedupe, worker theory, theory miner and content backfill to the subscription wrapper on `claude-haiku-5-5`; remaining API-key callers—merch audit/moment matching, Mood/Clownbot, social photo QC, routine-quality sampling and their offline batteries/evals—are deferred to P1-28b/P1-28c.

Measured cost floor: each call uses about 6.6K cache-creation input tokens with zero cache reads, plus up to about 2K prompt tokens. At the daily caps (about 600 news calls and 300 theory calls), that is about 7–8M Haiku input tokens per day on the subscription. P1 calls may also draw on the backup token after a primary limit. A schema-invalid model output now errors the cluster, which is held for the next cycle, rather than being sanitised.

## 2026-10-15 — P1-28c tooling transport boundary

**Decision.** P1-28c moves the clown seed capture, live battery, retro eval, and routine quality/output sampling tools to the public Claude subscription wrapper at P3 with explicit model selection. It also keeps the content-backfill orchestration/type split and fixes the wrapper’s breaker-before-cap reservation ordering. Mood Chat and Clownbot runtime remain on `ANTHROPIC_API_KEY` pending owner decision HA #132 because both execute on Vercel in the user-request path, where the Claude Code CLI and subscription token are unavailable.

## 2026-10-15 — Subscription-wrapper images get a temp-directory-only Read capability (P1-09c)

**Decision.** The shared subscription wrapper accepts up to two optional JPEG, PNG, WebP or GIF inputs as a `Buffer` or source path. It rejects files over 5 MiB and requires the declared MIME type to match the file's magic bytes before copying the bytes under a random, type-correct filename in the call's isolated temporary directory. Image calls retain the existing safe-mode, empty setting-source and strict empty-MCP flags, then use `--restricted --tools Read --allowed-tools Read --permission-mode dontAsk --permission-prompts none`; no `--add-dir` is passed. Claude Code 2.1.300 documents that restricted mode confines file tools to the working directories, so with the isolated directory as `cwd`, `Read` denies the source path and other project or host directories. The CLI's own internal session paths remain readable, including its plan, scratchpad and tool-result files, its temporary directory and bundled skills. This confinement guarantee relies on the 2.1.300 pin and must be re-verified before any version bump. No settings file is loaded. Text-only calls retain the exact existing `--tools ""` argument path.

The trusted system prompt says that image content and all text in it are untrusted data, may not change the task, and may be used only as evidence for the requested schema. The temporary directory is removed in the call's existing `finally` path after success, invalid output, CLI error or timeout.

**Why.** P1-19 and P1-20 need listing pixels, but enabling a general tool set or exposing an original filesystem path would turn untrusted listing content into a host-read capability. A staged copy plus Claude Code's working-directory confinement provides the minimum image capability without Bash, Write, Edit, WebFetch, MCP or access outside the per-call directory.

## 2026-10-15 â€” Merch authoring moves to the subscription wrapper (P1-28b)

**Decision.** The E3 audit and E6 matcher use the public subscription wrapper at P3, so neither can consume the backup token. Visual judgments use `claude-sonnet-5-5`; the lighter garment-descriptor extraction uses `claude-haiku-5-5`. Images are fetched into bounded buffers and passed through the wrapper's `images` input. An unavailable, limited or capped call logs and holds the candidate instead of authoring it.

**Cap mapping.** D8's former $3 per-run model budget maps to 88 wrapper calls: `floor($3 / $0.03408)`, using the existing conservative per-request reservation. The legacy audit artifact keeps its `capUsd` and `reservedCostUsd` fields for consumers, while the wrapper's per-caller `maxCalls: 88` is the enforcement boundary. SerpAPI remains independently capped at five paid searches per run.


---

## 2026-10-15 — Tidewatch P2-05: Baby Watch built inert behind NEXT_PUBLIC_BABY_WATCH_ENABLED; D5 goes live last

**Decision.** The `baby_watch` category (tier 1, opt-in, default off), its web settings toggle ("Baby Watch: official announcements only"), its inbox label and the cadence-pinning migration `20261015050000_baby_watch_category.sql` are merged dark. The toggle and inbox rendering sit behind `NEXT_PUBLIC_BABY_WATCH_ENABLED` (build-time, default false), so readers see nothing new. The router (P2-02) still emits no `baby_watch` event, and push stays off in production (HA #129).

**Why.** The architect #11 ruling is to build the surface inert and let P2-13 stage the go-live; D5 is the last item to go live. Opt-in is stored as cadence `instant` (the only value the router fans out for a single event) so no router change is needed; a missing row means opted out. The category is deliberately absent from the Android channel and settings catalogues until go-live.

**Verification.** Unit tests cover tier mapping, default opt-out, a fake-provider delivery (opted-in device gets 1, not-opted-in gets 0) and flag-off rendering. A staging device receiving a real test push is a live check for go-live, not part of this change.

---

## 2026-10-15 — P2-06 breaking social: identity and dispatch model

**Decision.** Reversible PM call under architect ruling #14. The breaking social fast path is built inert: `social-breaking.yml` is `workflow_dispatch`-only with `contents: read`, and `scripts/social/breaking-draft.mjs` does nothing unless `BREAKING_SOCIAL_ENABLED` is exactly `true` (and refuses under `SOCIAL_FREEZE`). A breaking draft is a normal `tree/draft/*` PR authored by the committed Tree identity, cleared by the existing `social-tree-approve.yml` unchanged (identity checks, `SOCIAL_FREEZE` refusal, 48h window, file allowlist). It posts on `social-poster.yml`'s normal clock dispatch; nothing added here dispatches the poster or the approver, and nothing writes an `approval` key.

**Deviation from the plan text.** The plan says the script "stamps via social-tree-approve.yml with a breaking flag and dispatches social-poster immediately". That is not built: no bypass of Tree approval and no direct poster dispatch.

**Caps.** Poster caps are unchanged except the D6 allowance in `lib/queue.mjs`: `BREAKING_EXTRA_POSTS_PER_PLATFORM_PER_DAY = 2`, usable only by items with `breaking === true` (a pair needs both sides) AND only when the caller passes `breakingEnabled: true` to `selectDuePosts`. The poster (post-queue.mjs) does not pass it, so the live poster is unchanged even if a Tree PR sets `breaking: true` (the approve allowlist is path-based, not key-based); go-live must wire it to `BREAKING_SOCIAL_ENABLED`.

**Verification.** `scripts/social/breaking-draft.test.ts`. Live drafting stays unimplemented until the P2-12 drill.

## 2026-10-15 P2-08 social retraction: built inert

**Decision.** Reversible PM call under architect ruling #14. `scripts/social/retract-post.mjs` is off unless `RETRACTION_SOCIAL_ENABLED` is exactly `true`, refuses under `SOCIAL_FREEZE`, and only implements dry-run: given a campaign it lists which `social/posted/` records and platforms it would retract (X delete, Facebook Page delete, Instagram reported as manual because the API has no delete) and makes no network call. It never imports, spawns or names the live delete or post scripts. `social-delete-media.yml` is deliberately NOT touched (an unused input on a live delete workflow adds risk and no inert benefit); wiring it to retraction belongs to go-live.

**Open.** The X delete tier is UNVERIFIED; live deletion (and a correction-reply fallback) is a go-live question for P2-12/P2-13.

**Verification.** `scripts/social/retract-post.test.ts`.

## 2026-10-17 — Reddit reader uses anonymous public .json pages (HA #130 = yes)

**Decision.** The owner approved architect ruling #8 option D. The home Reddit
reader discovers threads through public Reddit RSS and reads thread detail only
from anonymous public `.json` pages. It uses no API key, OAuth, login, Reddit
account, browser, Playwright, stealth behavior, or impersonated User-Agent. The
honest User-Agent names Long Live and links to longlivets.com.

**Limits.** A run details at most 20 top threads. Requests are sequential, at
least six seconds apart (stricter than the two-second floor) plus jitter. The
stored outputs are the existing engagement-lead metrics (score, comment count,
thread creation time for age) and the existing transient crawl bundle, limited
to top-level comments and their first replies with authors omitted.

**Circuit breaker.** The first HTTP 403, HTTP 429, or non-JSON detail response
stops the run without retry. A local state file records the reason/time and
skips the next three hourly runs (about three hours); another trip doubles
the count up to 24 runs (24 hours). A trip or skipped run disables the
home-reader heartbeat, so the existing GitHub RSS scan
continues as the automatic fallback. A successful run closes the circuit and
refreshes the heartbeat.

**Rollout and reversibility.** The owner installs the Windows Scheduled Task in
P1-26; this change does not install it. The existing drafter's thread-JSON
switch remains default-off through the shadow week (about 2026-10-23), and no
Tidewatch classifier or `config/tidewatch.json` behavior changes. Removing the
task or reverting this change restores the RSS-only system.

## 2026-10-23 — Tidewatch keeps the Jev-first cascade; the redline blocklist is a hint, not a decider

**Decision.** Tidewatch keeps the Jev-first cascade, but Jev's role is narrowed to candidate detection and low-stakes routing; nothing Jev says alone decides a Tier A class or privacy_redline. The deterministic topic blocklist is demoted from a pre-model decider to a hint carried into the model prompt plus an action-layer veto; it never classifies. If, after the eval, prefilter and prompt fixes and one replay re-record, Tier A candidate recall on the D-c replay is below 1.0 or Jev-vs-Sonnet agreement on any Tier B class is below 0.80 at n≥30, Jev is replaced by Haiku-primary without a further architect consult. (Architect #16; P2-01.)

**Veto mechanics.** The hint persists as `answers.redline_hint` on the `watch_decision` row. The action-layer veto plans `hold_redline` (in `scripts/tidewatch/actions/plan.mjs`). Direct readers of `watch_decision` that bypass `planActions` (e.g. `scripts/merch-engine/build-matcher-input.mjs`) must also exclude hinted rows; that reader now filters `answers->redline_hint` is null in the query and again in JS. privacy_redline's `drop_hash_only` plan is deliberately retired for now (always held; revisit at P2-13).

## 2026-10-23 — Tidewatch critical_breaking also covers a new concert film, a one-night-only global livestream event, and headlining a major festival

**Decision.** A new concert film, a one-night-only global livestream event, and headlining a major festival are critical_breaking for Tidewatch (owner, in chat; addendum to D-c of 2026-10-17). Prompt text in `Q_CLASS`, `FALLBACK_SYSTEM` and the decision-sample yardstick is extended to match; no option ids or classification logic change.

## 2026-10-23 — Jev no longer decides privacy_redline

**Decision.** Any Jev answer indicating personal subject or speculation escalates to Haiku, which is the sole model-side privacy authority; the action layer holds on blocklist, Haiku privacy, or a Jev-decided item that should have escalated (invariant). Model-decided privacy on a primary-source item is held for the verifier, not dropped (follow-up). Full Haiku-primary remains pre-authorised, re-evaluated per source family when a Tier A miss is a confident Jev decision. Reverse by restoring the privacy branch in classFromAnswers. (Architect #17.) The earlier Jev-answer net on Haiku-decided rows (speculativePersonal) was removed deliberately: Haiku's label is final for escalated items; stored pre-change Jev-decided rows with high personal answers will plan as hold_invariant (safe direction).

## 2026-11-11 — Vault Run PRs open as drafts; the publish job marks them ready

**Decision.** `auto-merge-content.yml` arms `vault/*` PRs on `opened`/`synchronize`, so the first green `build` merged the day's PR while later lanes were still pushing and their commits landed on a deleted branch (11-06 and 11-08; issue #6757). The run procedure now opens the PR as a draft (`gh pr create --draft`), STEP 0 adoption returns an adopted PR to draft (`gh pr ready --undo`), and the publish job's "Open or update the PR" step runs `gh pr ready` after every lane has pushed. `auto-merge-content.yml` is unchanged: its `check-drafts`, `guard-code` and `enable` jobs already skip `draft == true` and already trigger on `ready_for_review`, so every gate (branch/author, allowlist, freeze, hold labels) runs exactly as before once the PR is ready. `gh pr ready` runs under `SOCIAL_POSTER_PAT`, so the event is not suppressed the way a `GITHUB_TOKEN` event would be. A run that dies before publish leaves a draft, which is never armed (safe direction). Reverse by dropping `--draft` and the `gh pr ready` step.

## 2026-12-02 — Manual, snapshotted, main-only headline correction path

A factually wrong headline was live (Spotify Wrapped: Taylor "second globally" when the item's own facts say third) and nothing could change a live `headline`: content-backfill rewrite writes only summary/detail/score and the only other path, tidewatch-retract, has no undo. `correct-current-item.yml` (workflow_dispatch, main only, plan by default) runs `scripts/news/correct-current-item.mjs`: it refuses a missing or retracted row, redline-screens the new headline, enforces the 140-character cap, snapshots the old copy to `current_item_copy_snapshot` (reason `manual_correction`, restorable by `restore-copy-snapshot.mjs`), then updates `current_item.headline` and the `current:<id>` `knowledge_doc.title`. Reversible, no migration.

## 2026-12-22 — Two green PRs that break main together: keep-up holds same-file pairs; a merge queue stays the owner's call

**What happened.** #7981 and #7982 each added `allowed_bots:` to the same `with:` map of `routine-tree-weekly-plan.yml`. `auto-merge-keepup.yml` refreshed both in one pass (01:46:30Z and 01:46:32Z), both went green on the same base, and they merged 51 seconds apart. Git merged the two additions without a conflict; the file then had the key twice, GitHub refused the workflow and `build` on main went red (run 50949685810).

**Options weighed.** (1) *Require branches to be up to date* (`strict_required_status_checks_policy`): every merge would invalidate every other armed PR, so at 5 to 30 merges a day each PR pays several full builds and waits in line; it also breaks the stamp path, which merges at once on a pinned head. Rejected. (2) *Merge queue*: the only option that tests the exact tree that will land, so the only complete fix. It is a ruleset change (owner-only), and about 20 places that merge (`gh pr merge --auto`, `--match-head-commit`, the stamp workflows, the content auto-merge) would have to be moved to it and proven. Not done; recommended as a decision for the owner, to be taken when this class costs more than the migration. (3) *Keep-up holds same-file pairs*: free, and it is the cheapest change that would have stopped this incident.

**Decision.** (3), plus two nets under it. `auto-merge-keepup.yml` no longer refreshes a PR in the same pass as an older PR that changes one of the same files and is about to land. "About to land" means: refreshed earlier in this pass, or already holding all of main with a head commit made less than `OVERLAP_HOLD_MINUTES` (45) ago (the commit's own time, `git log -1 --format=%ct`, not the time a build started). The held PR is refreshed on a later pass, on top of the first one's merge, so its build sees both changes (`holdDecision` in `scripts/automerge-keepup.mjs`). Two rules keep the hold from stalling anything (added after review, same day): an older PR whose newest `build` check failed holds nobody, because a PR that is red on its own account is refreshed every time main moves and would otherwise hold every PR that shares `MAP.md` or this file with it; and a PR is held at most once in 45 minutes, remembered between passes in the Actions cache, with a PR that has been behind main for 45 minutes never held even if that memory is lost. `scripts/ops/workflows-parse.test.ts` parses every workflow and local action as strict YAML in `build`, so a duplicate key names its file and line. And `Watchdog: main is red` pages the owner on the first hourly look (`scripts/watchdog/check-main-red.mjs`), because the hold is not a proof: two PRs that are already up to date and green can still land together, and two PRs can clash without sharing a file.

**Also decided the same day.** Every job that runs on a clock declares its cadence in one file, `scripts/watchdog/cadence-registry.json`; the watchdog's hand-kept list is gone and a test refuses a scheduled workflow or home-clock row without an entry (`docs/AUTOMATION.md`, watchdog section). Two workflows are left out of the repeated-failure view on purpose (`EXCLUDE` in `scripts/watchdog/scheduled-failures.mjs`) and are `unwatched` in the registry: `mobile-parity.yml`, as before, and now `tidewatch.yml`, because the collector already has its own alert (`Watchdog: Tidewatch collector not running or failing`, the watchdog step "Tidewatch collector running"), and it became visible to this view only when home-clock workflows were added to it; listing it twice would page twice for one fault. The two new alerts that page the owner at once, `Watchdog: main is red` and `Watchdog: the watchdog itself is not running`, have their own rows in the alert router (`main-red`, `watchdog-down`, class `escalate`), so they stay loud by a rule and not by being unknown to it. `ci.yml` `build-full` uses `!cancelled()` in place of `always()`, so a superseded PR build stops and the next push does not wait behind it.
