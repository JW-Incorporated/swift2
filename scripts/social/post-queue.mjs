#!/usr/bin/env node
// Posts due items from social/queue/**.json to their platform, moving each
// to social/posted/ (success) or social/failed/ (after 3 failed attempts,
// after sitting due >48h for any reason, or after an ambiguous transport
// failure — see isStaleDue/failureReason notes below). Run as a scheduled
// GitHub Action (.github/workflows/social-poster.yml) — see
// docs/social/pipeline.md for the approval flow this sits downstream of.
//
// Per-item processing order (Codex review round 1 on PR #1900 fixed the
// original order, which let a stale item post once "unblocked" and let
// blocked items eat into the per-run cap):
//   1. Stale check FIRST, before anything else — any due item sitting
//      unposted >48h moves straight to social/failed/, whether or not it
//      would otherwise be postable right now. Never touches the per-run cap.
//   2. Idempotency check — is there already a social/posted/ record with
//      the same campaign+platform or the same body? Skip loudly, don't
//      repost (see the 2026-07-17 triple-post note below).
//   3. Era-art guard + same-run media dedupe (no network).
//   4. Deploy-lag preflight (network, so checked after the free checks) —
//      an item whose media isn't live yet WAITS: no publish, no attempt
//      spent, ships itself on the first run after the deploy lands.
//   5. ONLY items that pass 2-4 consume one of the MAX_POSTS_PER_RUN slots
//      and actually get posted — a run that selects 5 due items but 3 are
//      blocked no longer wastes its whole cap on items that never post.
//
// The 2026-07-17 triple-post incident: the state-commit step (queue/posted/
// failed changes -> a throwaway branch -> auto-merging PR, see
// social-poster.yml's header) can itself fail to land even after a real
// post genuinely succeeded, so a later run can see the item still sitting
// in social/queue/ and try again. Two mitigations here: the idempotency
// check above catches the common case (the state commit failed AFTER a
// clean success), and ambiguous transport failures (request sent, response
// never received — see lib/platforms.mjs's publishFetch) are never
// auto-retried at all, since retrying one is indistinguishable from
// manufacturing a duplicate.
//
// Crisis stop: if the repo variable SOCIAL_FREEZE is set to anything
// truthy, this exits immediately without posting or touching the queue —
// per Tree's charter hard rail. Any founder can set it.
//
// Failures are LOUD (2026-08-11). Any item that leaves the schedule without
// reaching a timeline — attempts exhausted, stale >48h, invalid scheduledAt,
// or an ambiguous transport failure, i.e. every path into social/failed/ —
// makes this process exit non-zero, emits a `::error::` Action annotation,
// and writes a markdown report that the workflow puts in the queue-state
// PR's title and body. A run that has due work but must abort (missing
// credentials) is loud the same way. Before this, twelve posts died into
// social/failed/ across 2026-07-21..08-04 — eleven X (403 every time) and
// one Instagram (#1897) — and every one of those runs finished GREEN. See
// scripts/social/lib/run-report.mjs's header for the receipts. The workflow's
// state-commit step runs with `if: always()`, so a red run still records what
// happened; without that the failed/ move would never land and the item would
// retry against the same wall forever.
//
// Two states deliberately spend NO attempt, so an item in either can never
// reach social/failed/ through the attempts counter:
//   - skipped  — idempotency/era-art/same-run-dedupe blocks (authoring or
//                state problems, not transient failures).
//   - waiting  — media not yet live on the site (lib/preflight.mjs); the
//                item is fine, its image PR just hasn't merged/deployed.
// Both are right, and both were invisible until 2026-08-11:
// social/queue/2026-08-09-august-augustine-ig.json was skipped every 30
// minutes for two days inside runs that exited 0. The escalation ladder now:
// run-report.mjs reddens either state past STUCK_AFTER_HOURS (24h — loud
// while the item is still recoverable), and isStaleDue (48h, step 1 above)
// retires it to social/failed/ a day later if nothing changed.
//
// Video (issue #7318). An item whose one media file is a library video is
// sent as a Reel / an X video (lib/platforms-video.mjs) only while the repo
// variable SOCIAL_VIDEO_ENABLED is exactly "true". Switch off, it posts its
// poster still as a photo. Switch on, a video that fails on the item's last
// attempt posts the poster in that same attempt; the posted record carries
// `fallback: "poster"` and `fallbackReason` either way. Retries, the attempts
// counter, social/failed/ and the `ambiguous` rule are otherwise unchanged.
//
// Reels are not handled here: an approved `mediaKind: "reel"` item goes to
// lib/reel-lane.mjs, which has its own slot, records and rules. Carousels go to
// lib/carousel-lane.mjs in the same way, after the reels, and daily stories to
// lib/story-lane.mjs, last.
//
// Environment overrides (all for tests only, never set in the workflow):
//   SOCIAL_ROOT             — repo root to read social/** from.
//   SOCIAL_POSTER_REPORT    — file to write the markdown report to.
//   SOCIAL_IG_POLL_TIMEOUT_MS / SOCIAL_IG_POLL_INTERVAL_MS
//                           — bounds for the Instagram container-readiness
//                             poll (lib/ig-container.mjs), so a test can
//                             exercise the timeout path in milliseconds
//                             instead of the real 90 seconds.

import { readdir, readFile, writeFile, appendFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  selectDuePosts,
  eraArtGuardReason,
  isStaleDue,
  isStaleApproved,
  isValidScheduledAt,
  hoursOverdue,
  MAX_POSTS_PER_RUN,
  recentInstagramPosts,
  countPostedToday,
  countNewsPostedToday,
  findPostedDuplicate,
  missingCredsFor,
  needsMediaPreflight,
  mediaUrlsFor,
  approvalStatus,
  MEDIA_BASE_URL,
  sanitizeLastError,
  withFailureMetadata,
} from './lib/queue.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { postToX, postToInstagram, postToFacebookPage } from './lib/platforms.mjs';
import { postVideoToX, postVideoToInstagram } from './lib/platforms-video.mjs';
import { makeGraph, scrub } from './lib/reply-sources.mjs';
import { asPosterItem, isVideoItem } from './lib/video-item.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { PEER_REVIEW_HOLD_MINUTES, peerReviewHeld, readRejectRows, vetoStatus } from './lib/peer-veto.mjs';
import { hasOwnLane, isReelItem, validateReelItem } from './lib/reel-item.mjs';
import { isCarouselItem, validateCarouselItem } from './lib/carousel-item.mjs';
import { isOver, isStoryItem, validateStoryItem } from './lib/story-item.mjs';
import { runReelLane } from './lib/reel-lane.mjs';
import { REEL_STATE_DIR } from './lib/reel-ledger.mjs';
import { reelAdapters } from './lib/platforms-reel.mjs';
import { liveFreeze } from './lib/live-freeze.mjs';
import { loadStrategyParams } from './lib/strategy-params.mjs';
import { mediaUrlsReachable } from './lib/preflight.mjs';
import {
  OUTCOME,
  blockingProblems,
  hasBlockingFailure,
  summarizeRun,
  formatReportMarkdown,
  formatAnnotations,
  formatPostedNotification,
} from './lib/run-report.mjs';
import { runMain } from '../lib/cli.mjs';

const MAX_ATTEMPTS = 3;

/** Every secret the post step holds (social-poster.yml). */
const SECRET_NAMES = ['X_API_KEY', 'X_API_KEY_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_TOKEN_SECRET', 'IG_ACCESS_TOKEN', 'IG_BUSINESS_ACCOUNT_ID', 'FB_PAGE_ID', 'ZERNIO_API_KEY', 'YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN', 'SOCIAL_APPROVAL_KEY'];

/** What a posted record says about the Page while the cross-post is still running. */
const FACEBOOK_INTERRUPTED = 'the run stopped before the Page answered; the photo may or may not be there';

function resolveRoot() {
  return process.env.SOCIAL_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
}

/**
 * Reads every *.json in `dir`.
 *
 * `required` (2026-08-12, issue #2031) is the fail-closed switch for the
 * posted ledger. This helper used to swallow EVERY readdir error and return
 * `[]` — for social/queue/ that is harmless (nothing to post), but for
 * social/posted/ it is the same class of bug as the strand that caused the
 * Instagram triple-post: an unreadable ledger became "nothing was ever
 * posted", the idempotency check found no duplicate, and the item shipped
 * AGAIN. A ledger we cannot read is not an empty ledger. With `required`,
 * an unreadable/absent directory throws, which (main() is invoked bare, so
 * the rejection is unhandled) exits the run non-zero and RED — the loud
 * failure #1888 asks for, and nothing posts.
 *
 * Note what is deliberately NOT an error: a directory that exists and holds
 * zero records. That is a legitimate cold-start state (and every unit test's
 * fixture root). The staleness case it cannot see — records that exist only
 * on an unmerged state PR — is covered upstream by social-poster.yml's
 * "refuse while a queue-state PR is open" step, not here.
 */
async function readJsonDir(dir, { required = false } = {}) {
  let files;
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.json'));
  } catch (err) {
    if (required) {
      throw new Error(
        `social-poster: REFUSING TO POST — the posted ledger at ${dir} could not be read (${err.code ?? err.message}). ` +
          'Every idempotency/dedupe check reads that directory, so an unreadable ledger would look identical to "nothing has ever been posted" and this run would repost live items (issue #2031). ' +
          'Failing closed instead. Fix the checkout/permissions and re-run.',
        { cause: err },
      );
    }
    return [];
  }
  const out = [];
  for (const file of files) {
    const full = path.join(dir, file);
    out.push({ file, full, data: JSON.parse(await readFile(full, 'utf-8')) });
  }
  return out;
}

async function moveToFailed(failedDir, entry, failed) {
  await writeFile(path.join(failedDir, entry.file), JSON.stringify(withFailureMetadata(failed), null, 2) + '\n');
  await rm(entry.full);
}

/** Container-poll bounds, defaulted in lib/ig-container.mjs and overridable
 * only so tests don't have to burn the real 90-second ceiling. */
function igPollOptions() {
  const options = {};
  const timeoutMs = Number(process.env.SOCIAL_IG_POLL_TIMEOUT_MS);
  const intervalMs = Number(process.env.SOCIAL_IG_POLL_INTERVAL_MS);
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) options.timeoutMs = timeoutMs;
  if (Number.isFinite(intervalMs) && intervalMs >= 0) options.intervalMs = intervalMs;
  return options;
}

/**
 * Video kill switch (#7318), a repo variable passed in by social-poster.yml.
 * Anything but exactly "true" means no video is sent: a video item posts its
 * poster still as a photo instead.
 */
function videoEnabled() {
  return process.env.SOCIAL_VIDEO_ENABLED === 'true';
}

/** `video: true` sends the item's library video; otherwise the image path, which refuses a video file. */
async function postOne(item, { video = false } = {}) {
  const creds = {
    apiKey: process.env.X_API_KEY,
    apiKeySecret: process.env.X_API_KEY_SECRET,
    accessToken: process.env.X_ACCESS_TOKEN,
    accessTokenSecret: process.env.X_ACCESS_TOKEN_SECRET,
    igUserId: process.env.IG_BUSINESS_ACCOUNT_ID,
  };
  const igAccessToken = process.env.IG_ACCESS_TOKEN;

  if (item.platform === 'x') return (video ? postVideoToX : postToX)(item, creds, MEDIA_BASE_URL);
  if (item.platform === 'instagram') {
    return (video ? postVideoToInstagram : postToInstagram)(item, { ...creds, accessToken: igAccessToken }, MEDIA_BASE_URL, igPollOptions());
  }
  throw new Error(`Unknown platform "${item.platform}"`);
}

/**
 * Best-effort Facebook Page cross-post, run only after an Instagram post
 * already succeeded. Deliberately never affects the item's own success/
 * retry state — the Instagram post is the thing the founder approved and
 * it already landed; a Facebook failure is logged loudly but doesn't undo
 * that or trigger a retry of the whole item (which would re-post to
 * Instagram too). Only runs when FB_PAGE_ID is configured.
 *
 * The Page only accepts a PAGE token, so IG_ACCESS_TOKEN is exchanged for one
 * first (#5820), with no fallback to the unexchanged token. The error names
 * what happened: "could not get a Page token" (nothing was sent), "the Page
 * rejected the post", or "no clear answer from the Page" (it may be live).
 *
 * It IS reported, though: the caller records a `facebookError` on the outcome
 * (run report) and on the posted record, where
 * scripts/watchdog/check-facebook-crosspost.mjs alarms when it repeats. It
 * still doesn't redden the run, and nothing re-attempts a past post's
 * cross-post: this runs only for an item published in this same run.
 */
async function crosspostToFacebook(item) {
  const facebookPageId = process.env.FB_PAGE_ID;
  if (!facebookPageId || item.platform !== 'instagram') return { result: null, error: null };
  const userToken = process.env.IG_ACCESS_TOKEN;
  let pageToken;
  try {
    pageToken = await makeGraph({ token: userToken })
      .exchangePageToken(facebookPageId)
      .catch((err) => {
        throw new Error(`could not get a Page token, nothing was sent to the Page: ${err.message ?? err}`, { cause: err });
      });
    const result = await postToFacebookPage(item, { accessToken: pageToken, facebookPageId }, MEDIA_BASE_URL);
    console.log(`social-poster: cross-posted to Facebook Page -> ${result.url}`);
    return { result, error: null };
  } catch (err) {
    const error = scrub(scrub(err.message ?? err, userToken), pageToken);
    console.error(`social-poster: Facebook Page cross-post failed (Instagram post itself still succeeded): ${error}`);
    return { result: null, error };
  }
}

/** Writes the run report everywhere a human might actually look at it. */
async function publishReport(outcomes, { abortReason } = {}) {
  const summary = abortReason ? `RUN ABORTED — ${abortReason}` : summarizeRun(outcomes);
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : undefined;
  const markdown = formatReportMarkdown(outcomes, { runUrl, abortReason });

  for (const annotation of formatAnnotations(outcomes, { abortReason })) console.log(annotation);
  console.log(`social-poster: run summary — ${summary}`);

  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown + '\n').catch((err) =>
      console.error(`social-poster: could not write job summary: ${err.message ?? err}`),
    );
  }
  if (process.env.SOCIAL_POSTER_REPORT) {
    await writeFile(process.env.SOCIAL_POSTER_REPORT, markdown).catch((err) =>
      console.error(`social-poster: could not write report file: ${err.message ?? err}`),
    );
  }

  // Read by scripts/watchdog/post-failure-alert.mjs. No file means: the run did not get this far.
  // It ends up in a public issue, and a platform's answer can repeat the key it was sent.
  if (process.env.SOCIAL_POSTER_PROBLEMS) {
    try {
      const clean = (text) => sanitizeLastError(SECRET_NAMES.reduce((t, name) => scrub(t, process.env[name]), text), 300);
      const problems = blockingProblems(outcomes, { abortReason }).map((p) => ({ ...p, reason: clean(p.reason) }));
      await writeFile(process.env.SOCIAL_POSTER_PROBLEMS, JSON.stringify(problems));
    } catch (err) {
      console.error(`social-poster: could not write the list of problems: ${err.message ?? err}`);
    }
  }

  // Founder success-email payload (2026-08-25, docs/decisions.md same date):
  // an email on every post that actually went out, separate from the
  // failure-surfacing this file already does. Written only when the
  // workflow asks for it (SOCIAL_POSTER_NOTIFY set) and only when something
  // actually posted — formatPostedNotification returns null on a run with
  // zero posted items, and no file means the workflow step sends no mail.
  if (process.env.SOCIAL_POSTER_NOTIFY) {
    const notification = formatPostedNotification(outcomes, { runUrl });
    if (notification) {
      await writeFile(
        process.env.SOCIAL_POSTER_NOTIFY,
        JSON.stringify({ ...notification, url: runUrl ?? '' }, null, 2),
      ).catch((err) => console.error(`social-poster: could not write notify payload: ${err.message ?? err}`));
    }
  }
  return { summary, markdown };
}

/**
 * The whole point (2026-08-11): a post that never made it to the timeline
 * must not leave a green check behind. Every return path of main() funnels
 * through here so no early exit can skip the report or the exit code.
 * `if: always()` on the workflow's state-commit step means the failed/ move
 * is still recorded despite the non-zero exit.
 */
async function finish(outcomes, { abortReason } = {}) {
  await publishReport(outcomes, { abortReason });
  if (abortReason || hasBlockingFailure(outcomes)) {
    process.exitCode = 1;
    console.error(
      abortReason
        ? 'social-poster: exiting non-zero — the run aborted with due work it could not attempt.'
        : 'social-poster: exiting non-zero — at least one post permanently failed and was NOT published, or has been stuck past schedule long enough that it will never post on its own.',
    );
  }
  return outcomes;
}

export async function main() {
  if (process.env.SOCIAL_FREEZE && process.env.SOCIAL_FREEZE !== 'false' && process.env.SOCIAL_FREEZE !== '0') {
    console.log(`social-poster: SOCIAL_FREEZE is set ("${process.env.SOCIAL_FREEZE}") — skipping this run entirely.`);
    return [];
  }

  const root = resolveRoot();
  const queueDir = path.join(root, 'social', 'queue');
  const postedDir = path.join(root, 'social', 'posted');
  const failedDir = path.join(root, 'social', 'failed');

  const now = new Date();
  const queued = await readJsonDir(queueDir);
  const outcomes = [];

  // Invalid/missing scheduledAt is quarantined immediately, before due-ness
  // is even asked about: isDue()/isStaleDue() both feed it into
  // `new Date(...).getTime()`, which is NaN for a bad value, and every
  // comparison against NaN is false — meaning such an item would otherwise
  // never be "due" AND never be "stale," making it permanently invisible to
  // everything below (see isValidScheduledAt's docstring in lib/queue.mjs).
  // A reply or ❌ on a peer-review heads-up, recorded by the poll after the merge (lib/peer-veto.mjs).
  const rejectRows = readRejectRows(root);
  const validQueued = [];
  const reels = [];
  const drawn = { carousel: [], story: [] };
  for (const entry of queued) {
    if (!isValidScheduledAt(entry.data)) {
      const failureReason = `Invalid or missing "scheduledAt" (${JSON.stringify(entry.data.scheduledAt)}) — this item could never become due or stale, so it would have sat unprocessed forever.`;
      await moveToFailed(failedDir, entry, {
        ...entry.data,
        failureReason,
        lastAttemptAt: now.toISOString(),
      });
      console.error(`social-poster: ${entry.file} has an invalid/missing scheduledAt — moved to social/failed/.`);
      outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: entry.data.platform ?? 'unknown', error: failureReason });
      continue;
    }

    // A2 (docs/social/RULINGS-SOCIAL.md): the poster is the SOLE enforcement point for
    // approval, reading only `approval` on the item itself — no GitHub API
    // call, no network dependence, fail-closed regardless of how a file
    // reached `main`. A pre-2026-09-11 draft has no `approval` key at all,
    // so grandfathering is impossible by construction: every item that
    // reaches this branch without a CURRENTLY-VALID stamp is unapproved,
    // full stop, whether it never had a key or its content changed since.
    // readMedia: a v4 tree-auto stamp signs a digest of the media BYTES, re-computed here.
    const readMedia = mediaReader(root);
    const veto = vetoStatus(entry.data, entry.file, rejectRows);
    if (veto) {
      // His decision, not a failure: no record and no alarm, the same as a story nobody wanted.
      await rm(entry.full);
      console.log(`social-poster: ${entry.file} was not sent and is removed from the queue — ${veto.reason}.`);
      continue;
    }
    if (peerReviewHeld(entry.data, now)) {
      // Its veto window: the owner can still stop it with a reply on the heads-up. Not due yet, no attempt spent.
      console.log(`social-poster: ${entry.file} passed peer review less than ${PEER_REVIEW_HOLD_MINUTES} minutes ago — held for the owner's veto window.`);
      continue;
    }
    const approval = approvalStatus(entry.data, { approvers: SOCIAL_APPROVERS, key: process.env.SOCIAL_APPROVAL_KEY ?? '', readMedia });
    if (!approval.ok) {
      const over = isStoryItem(entry.data) && isOver(entry.data, now);
      if (over && !entry.data.approval) {
        // Nobody wanted it and its day is gone: no failure, so no record and no alarm.
        await rm(entry.full);
        console.log(`social-poster: ${entry.file} was not approved and its day is over — removed from the queue, not sent.`);
        continue;
      }
      if (over || isStaleDue(entry.data, now)) {
        const failureReason = `Unapproved ${over ? 'when its day ended' : 'for >48h past scheduledAt'} — ${approval.reason}`;
        await moveToFailed(failedDir, entry, {
          ...entry.data,
          failureReason,
          lastAttemptAt: now.toISOString(),
        });
        console.error(`social-poster: ${entry.file} moved to social/failed/ — unapproved and stale: ${approval.reason}`);
        outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: entry.data.platform ?? 'unknown', error: failureReason });
      } else {
        console.error(`social-poster: UNAPPROVED ${entry.file} — ${approval.reason}. Nothing posted; no attempt spent; it cannot claim a daily-budget slot.`);
        outcomes.push({
          kind: OUTCOME.UNAPPROVED,
          file: entry.file,
          platform: entry.data.platform ?? 'unknown',
          error: approval.reason,
          overdueHours: hoursOverdue(entry.data, now),
        });
      }
      // Deliberately NOT pushed to validQueued — selectDuePosts only ever
      // sees items this loop has already let through, so an unapproved
      // item can never be selected, never claim a per-platform daily
      // budget slot (MAX_POSTS_PER_PLATFORM_PER_DAY is claimed at
      // selection time, lib/queue.mjs's selectDuePosts), and never reach
      // postOne() — there is no path to publish from here.
      continue;
    }

    if (isCarouselItem(entry.data) || isStoryItem(entry.data)) {
      const kind = entry.data.mediaKind;
      const findings = (kind === 'story' ? validateStoryItem : validateCarouselItem)(entry.data, { file: entry.file });
      if (!findings.length) drawn[kind].push(entry);
      else {
        const failureReason = `This ${kind} cannot be posted: ${findings.join(' ')}`;
        await moveToFailed(failedDir, entry, { ...entry.data, failureReason, lastAttemptAt: now.toISOString() });
        outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: DRAWN[kind].plural, error: failureReason });
      }
      continue;
    }
    if (!isReelItem(entry.data)) {
      validQueued.push(entry);
      continue;
    }
    // One bad item must not stop the reels behind it, so its shape is checked here, alone.
    const findings = validateReelItem(entry.data, { file: entry.file });
    if (!findings.length) reels.push(entry);
    else {
      const failureReason = `This reel cannot be posted: ${findings.join(' ')}`;
      await moveToFailed(failedDir, entry, { ...entry.data, failureReason, lastAttemptAt: now.toISOString() });
      outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: 'reels', error: failureReason });
    }
  }

  const { abortReason } = await postPhotos({ validQueued, outcomes, now, postedDir, failedDir });

  // Reels after the photos, in their own lane with their own slot (lib/reel-lane.mjs).
  // Nothing that goes wrong there may hide what the photo part did.
  const photoPosted = outcomes.some((o) => o.kind === OUTCOME.POSTED);
  let reelSent = true; // unless the lane says otherwise
  try {
    reelSent = await runReelLane({ root, queued: reels, now, params: loadStrategyParams(root), outcomes, adapters: reelAdapters(), isFrozen: liveFreeze(), photoPosted });
  } catch (err) {
    console.error(`social-poster: the reel lane stopped: ${sanitizeLastError(err)}`);
    outcomes.push({ kind: OUTCOME.FAILED, file: 'reel lane', platform: 'reels', error: `the reel lane stopped: ${sanitizeLastError(err)}` });
  }
  const carouselSent = await postDrawn('carousel', { root, queued: drawn.carousel, now, outcomes, busy: photoPosted || reelSent });
  await postDrawn('story', { root, queued: drawn.story, now, outcomes, busy: photoPosted || reelSent || carouselSent });
  return finish(outcomes, { abortReason });
}

/** The lanes of the drawn pieces, loaded only when there is work for them. */
const DRAWN = {
  carousel: { plural: 'carousels', load: async () => ({ format: (await import('./lib/carousel-lane.mjs')).carouselFormat(), adapters: (await import('./lib/platforms-carousel.mjs')).carouselAdapters() }) },
  story: { plural: 'stories', load: async () => ({ format: (await import('./lib/story-lane.mjs')).storyFormat(), adapters: (await import('./lib/platforms-story.mjs')).storyAdapters() }) },
};

/** After photos and reels. Without such a piece in the queue or left open by an earlier run it does nothing and loads nothing. Returns true when it sent one. */
async function postDrawn(kind, { root, queued, now, outcomes, busy }) {
  const left = await readdir(path.join(root, 'social', REEL_STATE_DIR)).catch(() => []);
  if (!queued.length && !left.some((f) => f.startsWith(`${kind}-`))) return false;
  try {
    return await runReelLane({ root, queued, now, params: loadStrategyParams(root), outcomes, isFrozen: liveFreeze(), photoPosted: busy, ...(await DRAWN[kind].load()) });
  } catch (err) {
    const error = `the ${kind} lane stopped: ${sanitizeLastError(err)}`;
    console.error(`social-poster: ${error}`);
    outcomes.push({ kind: OUTCOME.FAILED, file: `${kind} lane`, platform: DRAWN[kind].plural, error });
    return true;
  }
}

/** The photo part of a run. Returns `{ abortReason }` when due work could not be attempted at all. */
async function postPhotos({ validQueued, outcomes, now, postedDir, failedDir }) {

  // `required` — fail closed. See readJsonDir's docstring and issue #2031:
  // this read IS the dedupe source of truth, so it must never degrade to [].
  const allPosted = (await readJsonDir(postedDir, { required: true })).filter((p) => !hasOwnLane(p.data));
  const allPostedData = allPosted.map((p) => p.data);
  const postedToday = countPostedToday(allPostedData, now);
  const newsPostedToday = countNewsPostedToday(allPostedData, now);

  // maxPerRun: Infinity — get every due-and-within-daily-budget candidate,
  // not just the first MAX_POSTS_PER_RUN. The per-run cap is enforced below,
  // in the loop, counted only against items actually attempted — see the
  // header comment for why.
  const due = selectDuePosts(
    validQueued.map((q) => q.data),
    now,
    postedToday,
    Infinity,
    { newsPostedToday },
  );

  if (due.length === 0) {
    console.log('social-poster: nothing due this run.');
    return {};
  }

  // Abort the WHOLE run, before touching any item, if a platform with due
  // work this run is missing required credentials — a per-item failure here
  // would just burn 3 attempts (1.5h) on every single due item for a
  // problem no retry can fix. Aborting is still LOUD (non-zero exit, an
  // ::error:: annotation, the report): nothing will ever post until a human
  // fixes the configuration, so a green "nothing happened" run would be the
  // exact silent-failure mode this file exists to prevent.
  const neededPlatforms = [...new Set(due.map((item) => item.platform))];
  const credIssues = neededPlatforms.flatMap((platform) => {
    const missing = missingCredsFor(platform);
    return missing.length ? [`${platform}: missing ${missing.join(', ')}`] : [];
  });
  if (credIssues.length) {
    const abortReason = `required credentials are missing for a platform with due items (${credIssues.join('; ')}). No items were touched; nothing was attempted or retried — and nothing will post until the credentials are fixed.`;
    console.error(
      `social-poster: ABORTING this run — required credentials are missing for a platform with due items:\n${credIssues.map((c) => `  - ${c}`).join('\n')}\nNo items were touched; nothing was attempted or retried.`,
    );
    return { abortReason };
  }

  const recentIg = recentInstagramPosts(allPostedData);
  const mediaUsedThisRun = new Set();
  // A campaign whose BOTH siblings are due together in THIS run is one
  // posting unit (2026-09-10, kanban t_bac31b1a — codex review round 1/2):
  // checkSimultaneousPair's "schedule both siblings within 5 minutes" is
  // meaningless if the poster still can't actually PUBLISH both within one
  // run. Computed UPFRONT from `due` (order-independent — the original
  // "exempt only after the first sibling has already posted" version broke
  // the moment two siblings interleaved with an item from a DIFFERENT
  // campaign between them, since `due` is a single list sorted by
  // scheduledAt, not grouped by campaign). Each sibling is exempt from the
  // per-run cap (a pair scheduled together must not have one half deferred
  // to the next run, 30 minutes later) and the same-run media-reuse guard
  // (intentionally shares the same credited photo — that's not a
  // duplicate-content problem, it's the whole point of pairing).
  //
  // The pacing floor holds because a run posts at most ONE unit: with a
  // planned budget AND a news-extra budget per platform per day
  // (MAX_POSTS_PER_PLATFORM_PER_DAY, MAX_NEWS_POSTS_PER_PLATFORM_PER_DAY),
  // `selectDuePosts` can return a planned pair and a news pair together, so
  // the per-run check in step 5 admits only the siblings of the FIRST pair
  // (`runPairCampaign`); any other item is deferred, not failed.
  const duePlatformsByCampaign = new Map();
  for (const item of due) {
    const campaign = typeof item.campaign === 'string' ? item.campaign.trim() : '';
    if (!campaign) continue;
    if (!duePlatformsByCampaign.has(campaign)) duePlatformsByCampaign.set(campaign, new Set());
    duePlatformsByCampaign.get(campaign).add(item.platform);
  }
  // Campaigns whose FIRST sibling this run did not reach `posted` (codex
  // review round 2, kanban t_bac31b1a-followup): `isPairReady` alone is a
  // static, upfront flag — if the first sibling's actual publish attempt
  // fails, retries, gets skipped, or waits, the second sibling must NOT
  // still post alone through the pair exemption (that is exactly the
  // single-platform outcome this whole mechanism exists to prevent). Every
  // non-POSTED exit below for a pair sibling adds its campaign here BEFORE
  // moving on to the next item, so `isPairReady` sees the break immediately
  // — except a same-platform IDEMPOTENCY duplicate (`dup`, step 2 below):
  // that means the sibling is already live from a PRIOR run, so the
  // remaining sibling posting now is what COMPLETES the pair, not what
  // breaks it, and marking it broken would strand the remaining sibling
  // until the 48h stale rule kills it.
  const brokenPairs = new Set();
  const isPairReady = (campaign) => campaign !== '' && !brokenPairs.has(campaign) && (duePlatformsByCampaign.get(campaign)?.size ?? 0) >= 2;
  let attemptsThisRun = 0;
  let runPairCampaign = null;

  for (const item of due) {
    const entry = validQueued.find((q) => q.data === item);
    const campaign = typeof item.campaign === 'string' ? item.campaign.trim() : '';
    const pairReady = isPairReady(campaign);

    // A sibling of an already-broken pair is deferred whole this run —
    // its partner already failed to post, so this half must not ship
    // alone. No attempt spent, no outcome recorded; it's still due and
    // will be reconsidered (as a fresh pair, if its sibling is retried
    // successfully) on the next run.
    if (campaign && brokenPairs.has(campaign)) {
      console.log(`social-poster: deferring ${entry.file} — its campaign "${campaign}" sibling did not post this run, so this half is held rather than shipping alone.`);
      continue;
    }

    // 1. Stale check FIRST — regardless of what else is true about this
    // item, with ONE exception: a posted record with this exact file name
    // that is ALSO a duplicate of it means it already went live and only its
    // queue fold-back is stuck, so it is never stale and falls through to the
    // duplicate skip below. An unposted item that merely shares a
    // campaign/body with some other posted record is still stale, and so is
    // a same-named file edited and re-approved since it posted (no longer a
    // duplicate, so it would otherwise post). A 3-day-stale item must not quietly post just
    // because it happens to be unblocked on the run that finally checks it.
    // `due` only ever contains items that already passed the approval gate
    // above (validQueued), so every item reaching this point has a valid
    // stamp — staleness is measured from the founder's own approval
    // (`approval.at`), not `scheduledAt`/queue time (lib/queue.mjs's
    // isStaleApproved).
    const dup = findPostedDuplicate(item, allPostedData);
    const alreadyPostedHere = allPosted.some((p) => p.file === entry.file);
    if (!(alreadyPostedHere && dup) && isStaleApproved(item, now)) {
      const failureReason = 'Still unposted more than 48h after founder approval — moved to social/failed/ regardless of current guard/preflight state (see social/README.md\'s 48h rule).';
      await moveToFailed(failedDir, entry, {
        ...item,
        failureReason,
        lastAttemptAt: now.toISOString(),
      });
      console.error(`social-poster: ${entry.file} moved to social/failed/ — stuck >48h past founder approval.`);
      outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: item.platform, error: failureReason });
      if (pairReady) brokenPairs.add(campaign);
      continue;
    }

    // 2. Idempotency: does social/posted/ already have this exact post?
    let blockReason = dup
      ? `already posted: a social/posted/ record with the same platform and ${item.campaign && dup.campaign === item.campaign ? `campaign "${item.campaign}"` : 'an identical body'} already exists (${dup.url ?? 'no url recorded'}) — this looks like a duplicate, not a new post.`
      : null;

    // 3. Era-art guard (undeclared/repeated-vs-social/posted/) + same-run
    // media dedupe (repeated-vs-earlier-in-THIS-run — the era-art guard's
    // `recentIg` list only reflects social/posted/ as of the start of this
    // run, so without this a second IG item in the same run could reuse
    // media the FIRST item in this same run just posted). A campaign PAIR
    // sharing the same credited photo is deliberate (see
    // buildSocialDraftPair) — exempt only that specific case, not an
    // unrelated item that happens to reuse the same image.
    if (!blockReason) blockReason = eraArtGuardReason(item, recentIg);
    if (!blockReason && !pairReady) {
      const repeatedThisRun = item.media?.find((m) => mediaUsedThisRun.has(m));
      if (repeatedThisRun) blockReason = `media "${repeatedThisRun}" was already posted earlier in this same run — not reposting it again this run.`;
    }

    if (blockReason) {
      console.error(`social-poster: SKIPPING ${entry.file} — ${blockReason} Left in the queue, not counted as a failed attempt.`);
      outcomes.push({
        kind: OUTCOME.SKIPPED,
        file: entry.file,
        platform: item.platform,
        error: `${blockReason} Left in the queue, not counted as a failed attempt.`,
        overdueHours: hoursOverdue(item, now),
      });
      // Only a genuine block breaks the pair — a duplicate-idempotency skip
      // (dup !== null) means the sibling is ALREADY live from a prior run,
      // so it does not count as a failure here; every other block reason
      // (era-art, same-run media repeat) is a real reason this sibling
      // will not ship this run, and the partner must not ship alone.
      if (pairReady && !dup) brokenPairs.add(campaign);
      continue;
    }

    // 4. Deploy-lag preflight (network — checked last among the free/cheap
    // checks above, and only reached if none of them already blocked it).
    // A not-yet-deployed image is a WAITING outcome, not a skip: nothing is
    // wrong with the item, its image PR just hasn't merged/deployed, and it
    // ships itself on the first run after the deploy lands. No publish, no
    // Graph write, no attempt spent. See lib/preflight.mjs — and
    // lib/run-report.mjs's isStuck for the 24h bound that stops this state
    // from hiding forever.
    // A video item (#7318) is sent as its video only while the kill switch is
    // on; otherwise, and whenever the video cannot be published, `photoItem`
    // (the poster still, same caption) is what posts. The preflight covers
    // exactly the files this run may send.
    const isVideo = isVideoItem(item);
    const sendVideo = isVideo && videoEnabled();
    const photoItem = isVideo ? asPosterItem(item) : item;
    if (needsMediaPreflight(item)) {
      const preflight = await mediaUrlsReachable(mediaUrlsFor(sendVideo ? item : photoItem, MEDIA_BASE_URL));
      if (!preflight.ok) {
        const reason = `its media is not live at ${MEDIA_BASE_URL} yet — ${preflight.reason}. The platform fetches media by URL, so publishing now would fail. Waiting for the image PR to merge and deploy; no attempt spent, still queued.`;
        console.error(`social-poster: WAITING ${entry.file} — ${reason}`);
        outcomes.push({
          kind: OUTCOME.WAITING,
          file: entry.file,
          platform: item.platform,
          error: reason,
          overdueHours: hoursOverdue(item, now),
        });
        if (pairReady) brokenPairs.add(campaign);
        continue;
      }
    }

    // 5. Only an item that survived every check above consumes one of the
    // per-run slots — a blocked item never got this far, so it can't
    // monopolize the cap that's meant to bound REAL posting volume. A
    // deferral is routine scheduling (it happens whenever more than
    // MAX_POSTS_PER_RUN items are postable), so it's logged but NOT an
    // outcome — annotating every deferral would train readers to skim past
    // the warnings that matter.
    //
    // A due campaign PAIR is exempt from the per-item cap for its second
    // sibling (2026-09-10, kanban t_bac31b1a — codex review): checkSimul-
    // taneousPair requires both siblings' scheduledAt to land within 5
    // minutes of each other, but MAX_POSTS_PER_RUN=1 would otherwise always
    // defer one sibling to the next run (30 minutes later), silently
    // defeating "all at once" the moment a real due pair reached the
    // poster. Treating a due pair as ONE posting unit (both siblings post
    // in the same run, deliberately over the nominal per-run count) is what
    // makes the pairing promise the schema enforces actually true at
    // publish time — see MAX_POSTS_PER_PLATFORM_PER_DAY in lib/queue.mjs,
    // which still bounds each PLATFORM's daily volume regardless. Only the
    // FIRST pair of a run is exempt (`runPairCampaign`): a second due pair
    // (a planned pair and a news extra pair, #7433) waits for a later run.
    if (attemptsThisRun >= MAX_POSTS_PER_RUN && !(pairReady && campaign === runPairCampaign)) {
      console.log(`social-poster: per-run cap (${MAX_POSTS_PER_RUN}) reached — deferring ${entry.file} to the next run.`);
      continue;
    }
    attemptsThisRun++;
    if (pairReady && runPairCampaign === null) runPairCampaign = campaign;

    try {
      // Poster fallback (#7318). A video that fails on the item's LAST attempt
      // posts its poster still in this same attempt, so a video problem never
      // costs the day's post. Earlier attempts retry the video as any failure
      // retries. An `ambiguous` failure is rethrown untouched: the video may
      // be live, and a poster on top of it would be a double post.
      let result = null;
      let fallback = isVideo && !sendVideo ? { fallback: 'poster', fallbackReason: 'video-disabled' } : null;
      if (sendVideo) {
        try {
          result = await postOne(item, { video: true });
        } catch (err) {
          if (err.ambiguous || (item.attempts ?? 0) + 1 < MAX_ATTEMPTS) throw err;
          fallback = { fallback: 'poster', fallbackReason: sanitizeLastError(err) };
          console.error(`social-poster: ${entry.file} video failed on its last attempt — posting its poster still instead: ${err.message ?? err}`);
        }
      }
      if (!result) {
        try {
          result = await postOne(photoItem);
        } catch (err) {
          if (sendVideo) err.message = `poster fallback failed: ${err.message} — after the video failed: ${fallback.fallbackReason}`;
          throw err;
        }
      }
      // Approval provenance is now the `approval` object already on
      // `item` (docs/social/RULINGS-SOCIAL-2.md B1) — it rode in via the `...item`
      // spread below, written once by social-approval-poll.yml reacting to
      // the owner's own Discord ✅, never re-derived here. The old
      // git-provenance.mjs lookup (dead code — queried commits/{sha}/pulls,
      // whose response never carries merged_by) is deleted; nothing in
      // this file talks to GitHub's API any more, so posting has no
      // network dependency beyond the platforms themselves.
      const base = { ...item, postedAt: now.toISOString(), platformPostId: result.id, url: result.url, ...(fallback ?? {}) };
      const writePosted = (record) => writeFile(path.join(postedDir, entry.file), JSON.stringify(record, null, 2) + '\n');
      // The record goes to disk BEFORE the Facebook step: a run killed during
      // the cross-post used to lose the proof that Instagram succeeded, so the
      // next run would post it again.
      const willCrosspost = item.platform === 'instagram' && Boolean(process.env.FB_PAGE_ID);
      await writePosted(willCrosspost ? { ...base, facebookError: FACEBOOK_INTERRUPTED } : base);
      await rm(entry.full);
      const { result: facebook, error: facebookError } = await crosspostToFacebook(photoItem);
      const posted = {
        ...base,
        ...(facebook ? { facebookPostId: facebook.id, facebookUrl: facebook.url } : {}),
        ...(facebookError ? { facebookError: sanitizeLastError(facebookError) } : {}),
      };
      // Never thrown: the post is live, and the catch below would queue it again.
      if (willCrosspost) {
        await writePosted(posted).catch((err) => console.error(`social-poster: could not add the Facebook result to ${entry.file}: ${err.message ?? err}`));
      }
      console.log(`social-poster: posted ${entry.file} -> ${result.url}`);
      outcomes.push({
        kind: OUTCOME.POSTED,
        file: entry.file,
        platform: item.platform,
        url: result.url,
        ...(fallback ?? {}),
        ...(facebook ? { facebookUrl: facebook.url } : {}),
        ...(facebookError ? { facebookError } : {}),
      });

      // Keep every in-run dedupe/idempotency signal current for the REST of
      // this run's remaining items, not just for the next scheduled run.
      for (const m of item.media ?? []) mediaUsedThisRun.add(m);
      if (item.platform === 'instagram') recentIg.push(posted);
      allPostedData.push(posted);
    } catch (err) {
      const lastError = String(err.message ?? err);
      if (pairReady) brokenPairs.add(campaign); // every catch branch below is a non-POSTED outcome for a pair sibling

      // Ambiguous (transport-level, response never received) failures are
      // never auto-retried — see lib/platforms.mjs's publishFetch and this
      // file's header. Fails immediately, same MAX_ATTEMPTS-exhausted shape
      // (so downstream tooling doesn't need a third state to handle) but
      // with attempts left at 1 and a distinct, explicit lastError so a
      // human doesn't mistake it for an ordinary rejected-by-the-platform
      // failure that's safe to just re-queue.
      if (err.ambiguous) {
        const failureReason = `Transport-level failure while publishing — request may have already succeeded server-side, so this was NOT auto-retried (retrying an ambiguous publish is exactly the mechanism behind the 2026-07-17 triple-post incident). A human should check social/posted/ and the live account before deciding what to do next. Raw error: ${lastError}`;
        await moveToFailed(failedDir, entry, {
          ...item,
          attempts: (item.attempts ?? 0) + 1,
          lastError: 'ambiguous',
          lastAttemptAt: now.toISOString(),
          failureReason,
        });
        console.error(`social-poster: ${entry.file} hit an AMBIGUOUS transport failure — moved to social/failed/ WITHOUT retrying: ${lastError}`);
        outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: item.platform, attempts: (item.attempts ?? 0) + 1, error: failureReason });
        continue;
      }

      const attempts = (item.attempts ?? 0) + 1;
      const failed = { ...item, attempts, lastError: sanitizeLastError(lastError), lastAttemptAt: now.toISOString() };
      if (attempts >= MAX_ATTEMPTS) {
        failed.failureReason = `Failed ${attempts} time(s): ${lastError}`;
        await moveToFailed(failedDir, entry, failed);
        console.error(`social-poster: ${entry.file} failed ${attempts} time(s), moved to social/failed/: ${lastError}`);
        outcomes.push({ kind: OUTCOME.FAILED, file: entry.file, platform: item.platform, attempts, error: lastError });
      } else {
        await writeFile(entry.full, JSON.stringify(failed, null, 2) + '\n');
        console.error(`social-poster: ${entry.file} attempt ${attempts} failed, will retry: ${lastError}`);
        outcomes.push({ kind: OUTCOME.RETRYING, file: entry.file, platform: item.platform, attempts, error: lastError });
      }
    }
  }
  return {};
}

// Only auto-run as a CLI; tests import `main` and drive it directly.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(main, { name: 'post-queue' });
}
