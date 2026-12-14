# Social growth engine

Status: owner asked for it 2026-12-13 ("develop a complete plan ... begin executing"). Owner of the plan: Claude. Decision entry: `docs/decisions.md` 2026-12-13.

## 1. The problem

In the 30 days to 2026-12-13 we published 33 pairs on Instagram and X. All 66 posts were one still photo. Followers: Instagram 4, Facebook 11, X 1. Recorded reach in December: 0. No video, carousel or story went out, and nothing was published where fans already gather.

The measurement is sound: the stored zeros are numbers Instagram returned, and posts are re-read for 30 days. The profile is public. No post has reached more accounts than we have followers. The likely cause, not yet confirmed, is that Instagram does not recommend the account: press reports from April 2026 (not checked against Instagram's own rules) say it stopped recommending accounts that mostly repost other people's photos, and our posts are credited photos by others. The owner can confirm it on the app's Account Status screen.

More stills will not fix that. Feed photos mostly reach people who already follow. Short video is the format that platforms show to strangers, and communities are where strangers already are. We have three assets that few fan accounts have: a site worth filming, an archive of 800+ sourced stories, and links between them.

## 2. Principles

1. **Video first, one master, many outlets.** Each piece is rendered once at 1080x1920 and published everywhere.
2. **The first two seconds decide.** Open on motion and a question or a surprising fact. Never open on a logo, a title card or a slow scroll.
3. **Code owns facts; models choose and phrase.** Every on-screen claim is a field of a vault story or live item. A gate compares each name, number and date with the source. An unconfirmed item is never used in a video.
4. **Official API where one exists.** A signed-in browser only where none does.
5. **No double posts.** A ledger key per piece, platform and slot. An unclear result is checked on the platform, never retried blindly.
6. **Every piece gives something.** It must be worth watching for someone who never visits the site.
7. **Original first.** The lead visual of every piece is something we made: the site in motion, our own graphics, our own edit. A photo by someone else may appear inside a piece, never as the whole piece, except for event news.
8. **Measure from the first post** and move the mix by results, within hard limits.

## 3. What we make

| Format | What it is | Source | Start | Target per week |
|---|---|---|---|---|
| **Site cut** | 12-20 s, fast cuts on the beat through real site features: era worlds, the timeline, Clue Web, the threads, runway | Scripted captures of the live site | 3 | 5 |
| **Then / Now** | 10-18 s. Today's story opens, the site rewinds to the older story it echoes, and the link is named | Link engine (section 4) | 1 | 1 |
| **This week in Taylor** | 20-30 s. The three to five biggest stories, newest first | Live feed, tiers 1 and 2 | 1 | 1 |
| **News flash** | 8-12 s, within hours of a tier 1 or 2 story | News worker | when it happens | when it happens, 1 a day at most |
| **On this day** | 8-12 s from the archive | Dated stories | 2 | 4 |
| **Clue file** | 12-18 s. One clue, its payoff, and a question for the viewer | Clue pairs, confirmed only. Fan theories never go in a video | 1 | 2 |
| **Carousel** | 5-8 slides: an era's looks, a timeline, a "did you know" | Vault | 1 | 2 |
| **Daily story** | "Which era?", polls by text, today's date in the past, the newest reel | All of the above | 5 | 14 |

Start: about 9 feed pieces a week. Target: 14 to 16, reached only while quality holds. Still photos continue for event news and drop to a minority.

## 4. The link engine (old story to new story)

For each new story, score every older vault story on typed links, each of which can be stated as a fact:

- same person, place, venue, song, album, designer or garment, award, brand, collaborator
- same calendar day, or a round number of years or days apart
- an existing hand-made link: `relatedIds`, a clue pair, a thread, a motif
- a first, a return or a repeat ("the last time she was here was ...")

The score favours rare links (a venue seen twice beats "both mention Travis"), distance in time, a good photo on both sides, and no use in the last 60 days. Output: the pair, the link type, the evidence fields on both sides, and one sentence filled from a template. A model may rank the top five and polish the sentence. A gate rejects any word of fact that is not in the evidence. No link above the bar means no post.

Measured on 2026-12-13, after two reviews made the rules strict: one fresh pair and four from the archive are ready, and new stories would give about one pair every two weeks. Eleven more good links lack only a usable photo. So Then / Now is an occasional special, at most one a week. Its visuals are filmed from our own story pages or drawn by us, which removes most of the need for a photo. Before a pair is posted, its text is checked as well as its pictures (#7701).

The same engine can later fill "Echoes" on the site's story pages.

## 5. Where it goes

| Outlet | How | State |
|---|---|---|
| Instagram reels, carousels, stories | Official API, existing poster | Reel sending is built and switched off. Carousels and stories to build |
| Facebook Page | Official API | Photo cross-post fixed, live proof due 2026-12-13 22:00 UTC. Then reels |
| X | Official API | Video sending built and off. Lowest priority |
| TikTok | @long.live.taylor2, through the Zernio API, which posts through its own approved TikTok connection (details below) | Account connected 2026-12-13. Needs our own key and the poster step |
| YouTube Shorts | Same master. Account and API audit needed | After TikTok |
| Facebook groups | Section 6 | Cards are built and switched off; a person presses Post |

**TikTok through Zernio** (docs.zernio.com/platforms/tiktok). Presign and upload the video, send the post once as a dry run, then for real with an idempotency key fixed per piece, then read the post until it has a public address. Rules for the build:

- Before every post, look the account up and require the username `long.live.taylor2`. The same workspace holds another brand.
- Only our own key, limited to the Long Live profile if Zernio allows it. It lives in the `social` environment and is never shared with another project.
- Videos are public at once, there is no private test, so the judge and the signed approval come first. At most 15 in 24 hours.
- No trending sounds: our own music only, which is our rule anyway.
- The free plan holds two accounts and both are used. Do not connect Instagram, Facebook or X there: that starts charges, and they have their own routes.

## 6. Facebook groups

There is no API: Meta closed it in 2024. The only route is a signed-in browser on the owner's account, which the owner has asked for. The account has other uses too, so all posting from it shares one daily cap and only one job runs at a time.

The risk is real: if Facebook flags the profile, that can reach the linked Page and stop our Page posts as well. The browser runs on the owner's PC, where the poster workflow cannot reach, so the group tool itself must check `SOCIAL_FREEZE` and the approval of the piece right before each post, and refuse when it cannot read either.

- **A registry of groups with their exact rules in code**: links allowed or not, promotion days, topics, post approval, wording. A post that breaks a rule of that group cannot be built for it.
- **Value first.** The post stands on its own: a short, casual question, the way a fan types it (changed 2026-12-14, `docs/decisions.md`). The site is named rarely, and only where the rules allow it, as our own fan-made site.
- **Pacing to start**: one post per group per week, one group post a day in all, never the same piece in two groups on one day, fresh wording each time. For the first two weeks the owner presses Post.
- **Full stop** on any Facebook warning, for 72 hours and until a person has cleared it; a group that removes a post is paused until a person looks.
- **Answers matter.** Replies to our posts go to the owner's panel with a draft.
- The groups and their rules are in a local list outside this repo. How it works, and what is still missing: `docs/social/group-posts.md`.

## 7. Limits that stay

Guardrails on topics, photo credit, no AI images of Taylor, no fan edits, `SOCIAL_FREEZE`, the judge and signed approval all apply to every new format. Music is original and generated by our own code, with no samples, no songs of hers and no imitation of them. No downloaded official footage. Videos carry no claim from an item marked reported without saying who reported it.

## 7a. When nobody is watching

| What can go wrong | What the system does |
|---|---|
| The site is down, or a capture shows an error page, a blank frame or a half-loaded photo | The render checks its frames and refuses. The judge looks at frames as well. No reel that day |
| More pieces are ready than slots | News first, then dated pieces, then the rest. Dated pieces expire; the others wait. Nothing is posted late to catch up |
| A story is withdrawn after its video went out | The piece keeps its source stories, so a withdrawn story raises an alert with the links. Facebook: deleted through the API. TikTok and Instagram cannot be deleted that way, so the owner gets the link and deletes it in the app |
| Zernio is down, changes its price or loses the connection | TikTok alone stops and says so. Other outlets go on. The finished file is kept, so it can be posted by hand |
| A key leaks | It is replaced at the provider and in the `social` environment. Each key reaches one brand only |
| A music claim, although the music is ours | The piece is paused on that outlet and the owner told. The code that made the track is the proof |
| Video files fill the repo | Finished files are not kept in git history for good. The publishing build decides the store and the clean-up |
| A platform accepts a post but the answer is lost | The platform is checked first. Nothing is sent again blindly |
| Nothing goes out for two days | An alert, the same as for photos |

## 8. Measuring

Daily per piece: reach, views, average watch time, share of viewers past 3 seconds, saves, shares, comments, profile visits, follows, and site visits through a tagged link. Weekly: the mix moves by at most 20% towards formats that hold viewers and win follows; a format below half of the median for three weeks is dropped or redesigned. Facebook groups are judged by comments and site visits, and by removals.

First targets, for 30 days after the first reel: a median reel reach above 100 on Instagram, average watch time above 40% of the length, and at least one comment on half of the pieces. Follower count is tracked but is not the first target.

## 9. Phases

1. **Show it (now).** Reel studio: scripted site captures, beat-cut editing, generated music. Three site cuts for the owner to judge the look. Link engine with ten real pairs. Candidate groups.
2. **Switch on (after the owner likes the look).** Reels on Instagram and Facebook, daily stories, metrics per piece.
3. **Automate.** Weekly planner fills the slots, renders, judges, approves through Tree's signed workflow and posts. Then / Now and On this day run by themselves.
4. **Spread.** TikTok, then groups from the registry, then Shorts.
5. **Tune.** The weekly review moves the mix. Echoes on the site.

**What needs the owner**: judge the look and the music once, and create the Zernio key (in progress, 2026-12-13). Claude picks the first TikTok video, at the owner's request. He has agreed to group posts from his own profile (2026-12-13). Everything else runs without him.

## 10. Touch set

New code lives in `scripts/social/studio/**` (capture, edit, music, render), `scripts/social/links/**` (link engine) and `scripts/social/groups/**`. The existing poster, queue schema, approval and judge are extended, not duplicated. Renders run on a CPU, no GPU and no AI video.
