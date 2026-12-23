# Switching on reels, carousels and daily stories

**The one list.** What each part does is in its own file: [`reels.md`](reels.md), [`carousels.md`](carousels.md), [`stories.md`](stories.md), [`reel-planner.md`](reel-planner.md), [`format-planner.md`](format-planner.md). Steps 1 to 4 were done on 2026-12-14; `docs/ops/switch-ledger.md` shows when each switch of 5 to 7 was set. Photo posts run as before.

Go from top to bottom. Nothing is posted before step 5, and then only what the owner approved. Each planner comes after whatever takes its pieces; switched on too early it makes nothing and the watchdog says so.

## The order

| # | Step | Needs | How to check |
|---|---|---|---|
| 1 | **Rehearse both planners.** `gh workflow run social-reel-planner.yml -f mode=rehearse` and `gh workflow run social-format-planner.yml -f mode=rehearse` | Nothing. No switch, no draft, no post | The run is green and its artifact (`reel-rehearsal`, `formats-rehearsal`) holds the pieces. Watch the reel with sound, look at each picture at phone size. This repo is public: anyone with a GitHub login can download them |
| 2 | **The poster can see the emergency stop.** The key behind `SOCIAL_POSTER_PAT` gets "Variables: read-only" | The owner, `HUMAN-ACTIONS.md` #187 | The upload rehearsal below ends green. Without this step every reel, carousel and story is held back. Photo posts are not affected: they do not ask live |
| 3 | **The owner says yes.** Once to the first reels, then row 5 of [`guardrails.md`](guardrails.md) changes, which is his. Once to the approval plan ([`reels.md`](reels.md), "Who approves a reel"; **done 2026-12-14**): one PR sets `REEL_PLAN_ACCEPTED` to `true` in `scripts/social/lib/reel-policy.mjs` and adds an entry with a new `approval-values:` line to `docs/decisions.md` | The owner, after 1 | `node scripts/watchdog/approval-policy-check.mjs` says the values are the decided ones |
| 4 | **Allow the kinds.** `"reel"`, `"carousel"`, `"story"` in `media.allowedKinds` of `social/strategy-params.json`, with the reason in `why`. One at a time is fine | 3 | The PR is on `main` and its checks were green |
| 5 | **Open the lanes of the poster.** `SOCIAL_VIDEO_ENABLED` for reels, `SOCIAL_CAROUSEL_ENABLED`, `SOCIAL_STORIES_ENABLED` | 2, 3 and the kind from 4 | The next `social-poster` run is green. With nothing in the queue nothing else happens |
| 6 | **Let stories and carousels choose themselves, and open the drafts of reels.** `SOCIAL_FORMAT_PLANNER_ENABLED` | At least one lane from 5. A kind whose lane is off is not made | After the runs at 09:17 and 11:47 UTC: a `tree/draft/*` PR with the label `social-draft`, then the owner's message. Many days have no story; that is meant so |
| 6a | **Optional: Day Math.** `SOCIAL_DAY_MATH_ENABLED` ([`day-math.md`](day-math.md)) | 6 and the carousel lane from 5. For one a week also `carousels.maxPerPlatformPerWeek` at 2, which is the owner's call | A `tree/draft/carousel-daymath-<day>` PR the day before a milestone day. Most days have none |
| 7 | **Let reels make themselves.** `SOCIAL_REEL_PLANNER_ENABLED` | 6 and the reel lane from 5. Otherwise it makes none | The run after 08:52 UTC says "One may be due", and its reel becomes a draft PR when it is over |

The switches of 5 to 7 (6a too) are repo variables, on only when exactly `true`. Set them with `node scripts/ops/set-switch.mjs <NAME> true --reason "..."` and put the line it writes into `docs/ops/switch-ledger.md` on `main`: the watchdog counts silence from there.

### Step 2: the upload rehearsal

It sends one reel to every platform up to the last call and publishes nothing. Before the planners run there is no draft with a reel, so take the film of step 1:

1. Fetch it: `gh run download <run id> -n reel-rehearsal -D <folder>`, from a green `rehearse` run with `-f kind=site-cut`. A site cut has no end date; a round-up or a date that is over fails. It holds `<id>.mp4`, `<id>.jpg` and `<id>.json`.
2. Make a worktree on a new branch from `main`: `git worktree add -b tree/draft/rehearsal-<id> <path> origin/main`, then `npm ci` in it.
3. There, store the video (needs ffprobe; the file is public from then on): `node scripts/social/store-reel.mjs add --id <id> --video <folder>/<id>.mp4 --poster <folder>/<id>.jpg`. It also puts the poster in its place.
4. Copy `<id>.json` to `social/queue/<id>.json` and add the line `"madeBy": "planner"`.
5. Commit the JSON and `apps/web/public/social/library/reels/<id>.jpg`, and push the branch. **Open no PR:** then nobody is asked to approve it and no planner remembers it.
6. `gh workflow run social-reel-rehearsal.yml -f ref=tree/draft/rehearsal-<id> -f reel_id=<id> -f upload=true`.

Every line has to say `ok`, and one way for Instagram has to work. How to read a `FAIL`:

- `SOCIAL_FREEZE can be read live: GitHub answered 403`: #187 is not done.
- `draft gates: critique: required`: `madeBy` from 4 is missing. It says nothing about the upload, but it makes the run red, and #187 closes only on a green one. Add the line and run again. With `madeBy` no critique is asked for here; the judge's record is asked for later, on the way to a real approval.
- Anything else is a real problem.

Run 49170178023 of 2026-12-13, with a neutral clip, had exactly these two, and all three platforms took the upload.

Afterwards delete the branch (`git push origin --delete tree/draft/rehearsal-<id>`), the worktree, and the video: `gh release delete-asset social-reels <id>-<first 12 characters of its hash>.mp4`. Forgotten videos go after 30 days. What was sent to Meta and Zernio is described in [`reels.md`](reels.md), "Rehearsal".

**The first pieces are the owner's:** five reels, three carousels, five stories, each with a ✅ on the message that shows it. After that Tree's workflow may approve them.

**Not in the list, on purpose**

- TikTok: a reel goes there only when `targets` names it. The planner names it from 2026-12-22, and the lane sends one reel that week and every reel from 2026-12-28 (`lib/tiktok-rollout.mjs`). It needs `ZERNIO_API_KEY` in the `social` environment and the sender, [`tiktok.md`](tiktok.md).
- Stories on Facebook: decided after the first live story, [`stories.md`](stories.md), "Facebook: off until the first live story".
- Group posts: they have their own switch, [`group-posts.md`](group-posts.md).

## Going back

Backwards, 7 to 5. The switch off is enough; nothing has to be reverted.

| To stop | Do | What is left |
|---|---|---|
| Everything at once, photos too | `SOCIAL_FREEZE` to `true`. Agents may set it, only the owner lifts it, with `false` and not by deleting it | Nothing is lost for photos, reels and carousels until their time is over; a story is lost at the end of its day. A TikTok post that Zernio holds is stopped in Zernio's dashboard |
| New reels | `SOCIAL_REEL_PLANNER_ENABLED` to `false` | Drafts and approved reels go on |
| New stories and carousels | First `SOCIAL_REEL_PLANNER_ENABLED`, then `SOCIAL_FORMAT_PLANNER_ENABLED` to `false` | The same |
| One kind of post | First its planner, then its lane (`SOCIAL_VIDEO_ENABLED`, `SOCIAL_CAROUSEL_ENABLED`, `SOCIAL_STORIES_ENABLED`) to `false` | What is approved waits in the queue and is given up, with an alert, when its time is over. Take it out of the queue with a PR if that is not wanted |
| The owner's yes | `REEL_PLAN_ACCEPTED` back to `false`, with a new `approval-values:` line | Nothing of the three kinds is approved, merged or posted any more, also not what already had a ✅ |

Never change `STORY_HOURS` while stories are queued: their end is signed, and another value is refused.

## Who notices when something is off

`watchdog.yml` looks once a day and opens one alert per problem, which closes itself: the two planners ("needs a look", and "check itself fails" when it could not look at all), the approval values, silence and reach ([`results.md`](results.md)), and withdrawn stories. A planner that is on while nothing takes its pieces is named there too.
