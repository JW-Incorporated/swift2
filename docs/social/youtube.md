# YouTube Shorts, uploaded by us

Our reels also go to YouTube as Shorts (owner decisions 2026-12-20, `docs/decisions.md`): same video as on Instagram, Facebook and TikTok. Since the second decision that day there is **no Zernio slot for YouTube** (it would cost $6 a month): the poster uploads straight through the free YouTube Data API v3. As of 2026-12-20 nothing has been uploaded.

## What it does

- **The adapter**, `scripts/social/lib/platforms-youtube.mjs` (`youtubeAdapter` in `reelAdapters()`, `lib/platforms-reel.mjs`), has the five calls every reel outlet has (`missing`, `find`, `prepare`, `publish`, `settle`) and a sixth, `notConnected`.
- **Sign-in**: every run trades the refresh token for an access token (`POST https://oauth2.googleapis.com/token`, grant `refresh_token`) with the repo secrets `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`. Google refusing the refresh token (`invalid_grant`, e.g. access removed) fails with `AUTH_REVOKED` and says to run the helper again.
- **Upload**: one resumable session (`POST https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status`), then one `PUT` of the approved bytes to the session address, which must be on Google's own upload host. Plain `fetch`, no library.
  - **title**: the caption's first line, links, `<` `>` and any `#Shorts` taken out, cut at a word boundary, then ` #Shorts`; at most 100 characters, never empty.
  - **description**: the whole caption with its site links tagged `utm_source=youtube&utm_medium=social` (`lib/caption-links.mjs`), then a fan-made and unofficial line and `https://www.longlivets.com/?utm_source=youtube&utm_medium=social`. At most 5,000 characters.
  - `categoryId: "24"` (Entertainment); `privacyStatus: "public"`, `selfDeclaredMadeForKids: false`; `containsSyntheticMedia` is true only when the queue item says its media is AI-made (`containsSyntheticMedia`, `syntheticMedia` or `madeWith.aiMedia`). A reel is our own render of the site with music our own code made, so it is false for every reel we make today.
  - **tags**: `longlive-reel-<reelId>` (the piece's key), plus two plain ones.
- **One video per piece, never two.** The lane's record per piece and platform is the first guard, as for every outlet (`lib/reel-ledger.mjs`): `unclear` is written before the upload, and an unclear record is only settled, never sent again. Second guard: before any upload the adapter reads the channel's latest 50 uploads and looks for the piece's tag; one found is recorded instead of uploading. Uploads that cannot be read mean no upload this run.
  - A failure before the `PUT` is definite (nothing can exist), and the lane may try again (3 tries).
  - A `PUT` that gets no answer or a 5xx asks the session where it stands: finished gives the video; `308` short of the last byte means no video (definite); anything else is **unclear**, and a later run settles it by the tag (`settle`). A video the tag search does not find stays unclear and turns into a "check the channel by hand" failure after 48 h; it is never uploaded again.
  - An earlier upload YouTube rejected or failed is not uploaded again either: the lane fails it after its tries, and the owner looks at Studio.
- **The private lock.** Google keeps every video uploaded from an API project it has not audited **private**. After the upload the adapter reads the video's `status.privacyStatus` back. Private although public was asked for: the piece is recorded as **posted, with a note** ("uploaded but PRIVATE …"). That note shows once, in the run's "went live" heads-up and report (`lib/run-report.mjs`), because a posted piece is never tried again. It is not a failure, it is not retried and it is not uploaded again. Once the audit passes, the owner makes those videos public in YouTube Studio; new uploads are then public by themselves. The watchdog's "the last 5 reels reached nobody" alarm skips posts that carry this note (a private video reads 0 views for everybody), so a video the owner later makes public stays skipped; only new public uploads count.
- **Without the secrets**: `notConnected` names the three secrets in one line, and the lane goes on without YouTube for that piece, like TikTok before its first day: no record, and one skip line in the run report that never turns the run red. A piece that went out to its other outlets while the secrets were missing does not go to YouTube later.
- **The lane** (`lib/reel-lane.mjs`) gives YouTube a run of its own after Instagram and Facebook, like TikTok, and settles its unclear tries only in a run that sent nothing. The reel slot counts for it too. `SOCIAL_VIDEO_ENABLED`, `media.allowedKinds` and `SOCIAL_FREEZE` stop it like every reel; the freeze is read again right before the session opens.
- **Numbers**: `readYouTubeStats` (`videos.list?part=statistics`) gives views, likes and comments to the reel snapshot (`lib/piece-metrics.mjs`, `growth-snapshot.yml`); YouTube offers no share count, and reach and watch time need the Analytics API, so they are recorded as not offered.
- **Secrets never show**: every message is run through `redact` (the three secrets, the access token, the session address) before it reaches a log, a record or an issue; the poster also scrubs them (`SECRET_NAMES`).
- **Quota**: the project has 10,000 free units a day; an upload is the one expensive call (1,600 units in Google's quota table when this was written), each read 1. One reel a day is far inside it.

## When pieces go there: `YOUTUBE_ENABLED`

A repo variable, read like the other `*_ENABLED` switches: only the exact text `true` is on, and it is off when unset. `lib/youtube-rollout.mjs` reads it **when a piece is planned** (`planner/record.mjs`, in `social-reel-planner.yml`) and then adds `youtube` to the piece's `targets`. The approval signs `targets`, so:

- a planner piece planned before the switch is on never goes to YouTube, also once its draft opens;
- a Blank Spaces series reel (`social/scheduled/`, staged weeks ahead) is planned when its draft opens: `series-drafts.mjs` `openedItem` adds `youtube` then, while the switch is on (owner, 2026-12-22). A draft already open keeps its targets;
- a piece planned while it was on keeps YouTube even if the switch goes off later. To stop those, use `SOCIAL_FREEZE`, or delete the `YOUTUBE_REFRESH_TOKEN` secret (the lane then goes on without YouTube).

## The owner's one-time steps

1. **The channel**: "Long Live Fan Timeline" on Marjorie's Google account (`marjorieswift00@gmail.com`), verified by phone at <https://www.youtube.com/verify>.
2. **A Google Cloud project** (free) at <https://console.cloud.google.com/>: enable "YouTube Data API v3"; on the OAuth consent screen choose External, add the scopes `youtube.upload` and `youtube.readonly`, and **publish the app** ("In production"; while it is "Testing", Google ends the refresh token after 7 days). Then Credentials, Create credentials, OAuth client ID, type **Desktop app**, and download its JSON.
3. **Sign in once** on the owner's PC, from the repo folder, with the GitHub CLI signed in:

   ```
   node scripts/ops/youtube-auth.mjs --client-json "C:\path\to\client_secret.json"
   ```

   The browser opens Google's sign-in (the address is printed too). Pick the account or Brand Account that owns the channel and allow access; nothing is pasted. Google may first warn that the app is not verified: Advanced, then "Go to …" (it is our own app). The helper prints the channel title and, only when it is "Long Live Fan Timeline" (`--channel "<title>"` to expect another), `set YOUTUBE_CLIENT_ID`, `set YOUTUBE_CLIENT_SECRET`, `set YOUTUBE_REFRESH_TOKEN`. The values go to `gh secret set … --repo JW-Incorporated/swift2` on stdin: never printed, never written to disk.

   A brand-new channel can read back with an empty title, so match it by id instead: `--channel-id UCnARvC4kh0mFUnsTSbgIeLw` (Long Live Fan Timeline, @LongLiveFanTimeline, on **Marjorie's Google account** `marjorieswift00@gmail.com` since 2026-12-22; the owner wants Shorts posted from her account, not theirs. The 2026-12-20 channel `UCeqprVDTrta_k_ducvR6y1Q` on the owner's account was never used). `--no-open` stops the helper opening a second browser tab; open the printed address yourself. Done this way on 2026-12-20 (project `long-live-youtube`, client `longlive-shorts-uploader`, consent screen In production).
4. **The audit**: submit the YouTube API Services audit form, <https://support.google.com/youtube/contact/yt_api_form>, for the project. **Until it passes, every upload stays private** (above). Google can take weeks.

Then an agent sets the switch: `node scripts/ops/set-switch.mjs YOUTUBE_ENABLED true --reason "the owner signed the YouTube channel in"` (allowlisted, ledgered in `docs/ops/switch-ledger.md`). From the next planner run, new pieces go to YouTube too.

## Not proven

Built against Google's documentation and a fake Google in `platforms-youtube.test.ts` and `scripts/ops/youtube-auth.test.ts`; no real call has been made. The first real upload shows whether the answers match (the session `Location`, the readback, the uploads list right after an upload).
