// TikTok source of the reply notifier (#7862): new comments on our TikTok
// videos, read through Zernio's Comments API (API v1, docs read 2026-12-18:
// https://docs.zernio.com/products/comments.md,
// /comments/list-inbox-comments.md, /comments/get-inbox-post-comments.md).
// READ ONLY: two GETs, never a reply, like, hide, pin or DM. Replies stay with
// a human (docs/social/guardrails.md row 6).
//
// Nothing runs before the first day a reel may reach TikTok
// (tiktok-rollout.mjs): no post of ours can exist before it, so no call is made.
// Every read runs the connector's account check first (findAccount), and only
// rows on that one account are read: the workspace holds another brand's TikTok.
//
// Zernio answers 403 INBOX_REQUIRED when the plan lacks its Inbox, and 400
// PLATFORM_LIMITATION when the account was connected through TikTok's developer
// app instead of the Business app. Both disable the source (logged once a day,
// retried hourly) and the other sources carry on.
import { SourceDisabledError } from './reply-dms.mjs';
import { findAccount, handleInUrl, TIKTOK_USERNAME } from './tiktok-account.mjs';
import { DAY_STARTS_UTC, TIKTOK_FIRST_DAY } from './tiktok-rollout.mjs';
import { createZernioClient } from './zernio-client.mjs';

export const TT_SOURCE = 'tt_comments';
/** Newest posts with comments read per run, and comment pages per post. */
export const TT_MAX_POSTS = 8;
export const TT_MAX_PAGES = 2;
/** The whole TikTok part of a run ends within this. */
export const TT_TIME_MS = 90_000;

export const tiktokStarted = (now) => now >= Date.parse(`${TIKTOK_FIRST_DAY}${DAY_STARTS_UTC}`);

const idOf = (value) => (value && typeof value === 'object' ? value._id : value);

function snippet(text, max = 60) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return 'a video';
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function disabledBy(answer) {
  const code = answer.json?.code;
  if (answer.status === 403 && code === 'INBOX_REQUIRED') return "Zernio's Inbox is not on the plan (403 INBOX_REQUIRED)";
  if (answer.status === 400 && code === 'PLATFORM_LIMITATION') {
    return "the account is connected through TikTok's developer app; Zernio reads comments only for a Business app connection (400 PLATFORM_LIMITATION)";
  }
  return null;
}

/** The comments on our recent TikTok videos as notifier items. Throws TikTokPostError or SourceDisabledError. */
/** `onNote` gets lines worth seeing that do not make the read unclean. */
export async function collectTikTokComments(deps, { onWarn = () => {}, onNote = () => {} } = {}) {
  const client = createZernioClient(deps);
  client.limit(TT_TIME_MS);
  const account = await findAccount(client);
  const query = new globalThis.URLSearchParams({ platform: 'tiktok', accountId: account._id, minComments: '1', limit: '20' });
  const list = await client.api('GET', `/inbox/comments?${query}`, { attempts: 2 });
  const off = disabledBy(list);
  if (off) throw new SourceDisabledError(off);
  if (list.status !== 200 || !Array.isArray(list.json?.data)) {
    throw client.fail('COMMENTS_FAILED', `Zernio's list of commented videos could not be read: ${client.describe(list)}.`);
  }
  const meta = list.json.meta ?? {};
  if ((meta.accountsSkipped ?? []).some((row) => idOf(row?.accountId) === account._id)) {
    throw new SourceDisabledError('Zernio skipped the account: its connection does not support reading comments');
  }
  const failed = (meta.failedAccounts ?? []).find((row) => idOf(row?.accountId) === account._id);
  if (failed) onWarn(`Zernio could not read the account (${client.quote(failed.code ?? failed.error ?? 'no reason', 80)})`);

  const rows = list.json.data
    .filter((row) => row?.platform === 'tiktok' && idOf(row.accountId) === account._id && row.id && !row.isAd)
    .slice(0, TT_MAX_POSTS);
  const items = [];
  for (const row of rows) {
    const permalink = handleInUrl(row.permalink) === TIKTOK_USERNAME ? row.permalink : '';
    const postSnippet = snippet(row.content);
    const add = (comment, parent) => {
      if (!comment?.id || comment.from?.isOwner === true) return;
      const username = comment.from?.username ?? comment.from?.name ?? '';
      if (String(username).toLowerCase() === TIKTOK_USERNAME) return;
      items.push({
        id: `tt-comment:${comment.id}`,
        source: TT_SOURCE,
        kind: parent ? 'tt_reply' : 'tt_comment',
        username,
        text: comment.message ?? '',
        permalink,
        postSnippet,
        timestamp: comment.createdTime ?? null,
      });
    };
    let cursor = null;
    for (let page = 1; page <= TT_MAX_PAGES; page += 1) {
      const params = new globalThis.URLSearchParams({ accountId: account._id, limit: '50', ...(cursor ? { cursor } : {}) });
      const answer = await client.api('GET', `/inbox/comments/${encodeURIComponent(row.id)}?${params}`, { attempts: 2 });
      const stop = disabledBy(answer);
      if (stop) throw new SourceDisabledError(stop);
      if (answer.status !== 200 || !Array.isArray(answer.json?.comments)) {
        onWarn(`the comments of one video could not be read: ${client.describe(answer)}`);
        break;
      }
      for (const comment of answer.json.comments) {
        add(comment, null);
        for (const reply of Array.isArray(comment?.replies) ? comment.replies : []) add(reply, comment);
      }
      cursor = answer.json.pagination?.hasMore ? answer.json.pagination.cursor : null;
      if (!cursor) break;
      if (page === TT_MAX_PAGES) onNote(`one video has more than ${TT_MAX_PAGES} pages of comments; only the first ${TT_MAX_PAGES} were read`);
    }
  }
  return items;
}

/**
 * Runs the TikTok source for one notifier run: `{ items, clean }`, `clean`
 * holding TT_SOURCE when it read without a warning. Never throws, so a TikTok
 * failure cannot stop the Instagram and Facebook sources.
 */
export async function runTikTokSource(env, { fetchImpl = fetch, now = Date.now(), log = console.warn, ledger = null, deps = {} } = {}) {
  const none = { items: [], clean: [] };
  if (!tiktokStarted(now)) return none;
  if (!env.ZERNIO_API_KEY) {
    log(`reply-notifier: ${TT_SOURCE} skipped — ZERNIO_API_KEY is not set`);
    return none;
  }
  const disabledAt = Date.parse(ledger?.disabledLogged?.[TT_SOURCE] ?? '');
  const last = Date.parse(ledger?.lastRun?.[TT_SOURCE] ?? '');
  if (!Number.isNaN(disabledAt) && !Number.isNaN(last) && now - last < 55 * 60_000) return none;
  if (ledger) ledger.lastRun[TT_SOURCE] = new Date(now).toISOString();
  let warned = false;
  const onWarn = (message) => {
    warned = true;
    log(`reply-notifier: ${TT_SOURCE}: ${message}`);
  };
  try {
    const onNote = (message) => log(`reply-notifier: ${TT_SOURCE}: ${message}`);
    const items = await collectTikTokComments({ fetch: fetchImpl, apiKey: env.ZERNIO_API_KEY, ...deps }, { onWarn, onNote });
    // planNotifications sends an item of unknown age; on the seeding run that could be every old comment at once.
    if (!ledger?.seeded?.[TT_SOURCE]) {
      for (const item of items) if (Number.isNaN(Date.parse(item.timestamp ?? ''))) item.timestamp = new Date(0).toISOString();
    }
    if (ledger) delete ledger.disabledLogged[TT_SOURCE];
    return { items, clean: warned ? [] : [TT_SOURCE] };
  } catch (err) {
    if (err instanceof SourceDisabledError) {
      if (Number.isNaN(disabledAt) || now - disabledAt >= 86_400_000) {
        log(`reply-notifier: ${TT_SOURCE} disabled: ${err.disabledReason}`);
        if (ledger) ledger.disabledLogged[TT_SOURCE] = new Date(now).toISOString();
      }
    } else {
      log(`reply-notifier: ${TT_SOURCE} failed: ${err?.name === 'TikTokPostError' ? err.message : `unexpected ${err?.name ?? 'error'}`}`);
    }
    return none;
  }
}
