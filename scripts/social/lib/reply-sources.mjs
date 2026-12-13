// Read-only Graph API collectors for the reply notifier (scripts/social/
// reply-notifier.mjs): comments + replies on our recent Instagram media,
// Instagram mentions/tags, and comments on our Facebook Page posts. Nothing
// here writes to a platform. The posting path uses one thing from here: makeGraph's
// `exchangePageToken`, for the Facebook cross-post. GRAPH_VERSION comes from
// platforms.mjs so the API version stays one number.
//
// Every collector returns normalized items:
//   { id, source, kind, username, text, permalink, postSnippet, timestamp }
// `source` is the per-source ledger key (ig_comments | ig_mentions |
// fb_comments); `kind` is the message wording (ig_comment | ig_reply |
// ig_mention | fb_comment). A collector throws only when its whole source is
// unusable; one media/post failing is reported through `onWarn` and skipped.
// Tokens ride in the query string like the rest of the repo's Graph calls and
// never reach a log line: every error message is scrubbed.
import { URLSearchParams } from 'node:url';
import { GRAPH_VERSION } from './platforms.mjs';

// Rate budget. The IG token is shared with the live poster and Graph allows
// roughly 200 calls/hour/user, so this notifier stays at <= 60/hour: it runs
// every 30 minutes with a hard cap of MAX_CALLS_PER_RUN (30) Graph calls per
// run (typical run: ~27 — see docs/social/pipeline.md › Reply notifier).
export const MAX_CALLS_PER_RUN = 30;
export const MAX_IG_POSTS = 10;
export const IG_POST_DAYS = 14;
export const MAX_FB_POSTS = 10;
export const FB_POST_DAYS = 30;
const MAX_PAGES = 2;
const COMMENT_PAGE_LIMIT = 50;
const REQUEST_TIMEOUT_MS = 20_000;
const DAY_MS = 86_400_000;

/** Graph rate limiting or an exhausted call budget: the run stops making Graph calls. */
export class RateLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export function isRateLimitError(err) {
  return err?.status === 429 || [4, 17, 32, 613].includes(Number(err?.graphCode));
}

export function newBudget(max = MAX_CALLS_PER_RUN) {
  return { max, used: 0, aborted: false };
}

export function scrub(message, token) {
  let out = String(message ?? '');
  if (token) out = out.split(token).join('[token]').split(encodeURIComponent(token)).join('[token]');
  return out.replace(/access_token=[^&\s"']+/g, 'access_token=[token]');
}

/** Graph permission/scope failure: codes 3, 10, 200-299, or a message naming the scope. */
export function isPermissionError(err) {
  const code = Number(err?.graphCode);
  if (code === 3 || code === 10 || (code >= 200 && code < 300)) return true;
  return /instagram_manage_messages|requires .*permission|does not have permission/i.test(
    String(err?.graphDetail ?? ''),
  );
}

export function makeGraph({
  token,
  fetchImpl = fetch,
  version = GRAPH_VERSION,
  budget = newBudget(),
}) {
  const root = `https://graph.facebook.com/${version}`;
  const cache = new Map();

  async function request(url) {
    if (budget.aborted) throw new RateLimitError('Graph calls aborted earlier this run');
    if (budget.used >= budget.max) {
      budget.aborted = true;
      throw new RateLimitError(`per-run Graph call budget (${budget.max}) exhausted`);
    }
    budget.used += 1;
    let res;
    try {
      res = await fetchImpl(url, { signal: globalThis.AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch (err) {
      // eslint-disable-next-line preserve-caught-error -- the cause can carry the request URL (and so the token)
      throw new Error(`Graph request failed: ${scrub(err?.message ?? err, token)}`);
    }
    let body = null;
    try {
      body = await res.json();
    } catch {
      /* non-JSON error page */
    }
    if (!res.ok) {
      const detail = body?.error?.message ?? 'no error detail';
      const failure = Object.assign(new Error(`Graph HTTP ${res.status}: ${scrub(detail, token)}`), {
        status: res.status,
        graphCode: body?.error?.code ?? null,
        graphDetail: scrub(detail, token),
      });
      if (isRateLimitError(failure)) {
        budget.aborted = true;
        throw new RateLimitError(failure.message);
      }
      throw failure;
    }
    return body ?? {};
  }

  function urlFor(pathPart, params = {}) {
    const qs = new URLSearchParams({ ...params, access_token: token });
    return `${root}/${pathPart}?${qs.toString()}`;
  }

  /** One object (no paging). */
  const get = (pathPart, params) => request(urlFor(pathPart, params));

  /**
   * Follows `paging.next` up to `maxPages`, collecting `data`. `stop(items)`
   * is checked after each page so a caller can quit once it has enough.
   */
  async function list(pathPart, params, { maxPages = MAX_PAGES, stop = () => false } = {}) {
    let url = urlFor(pathPart, params);
    const out = [];
    for (let page = 0; page < maxPages && url; page += 1) {
      const body = await request(url);
      out.push(...(Array.isArray(body.data) ? body.data : []));
      url = body.paging?.next ?? null;
      if (stop(out)) break;
    }
    return out;
  }

  /**
   * The PAGE access token for `pageId`, from `/{page-id}?fields=access_token`.
   * Throws (scrubbed) when Graph refuses or returns none. The one exchange in
   * the repo: the poster's Facebook cross-post calls it directly because it
   * must know why it failed; the read-only collectors use `pageTokenFor`.
   */
  async function exchangePageToken(pageId) {
    const res = await get(pageId, { fields: 'access_token' });
    if (!res?.access_token) throw new Error('Graph returned no access_token for the Page');
    return res.access_token;
  }

  /**
   * `exchangePageToken` for callers with a fallback — Page-scoped reads (Page
   * posts/comments, IG DMs) are served with the Page token, and a user token
   * alone is rejected there ("Invalid OAuth 2.0 Access Token"). Costs one Graph
   * call, cached for the run; resolves null when the exchange fails or yields
   * nothing new (callers fall back to the user token). Only a rate limit rethrows.
   */
  function pageTokenFor(pageId) {
    if (!pageId) return Promise.resolve(null);
    const key = `page-token:${pageId}`;
    if (!cache.has(key)) {
      cache.set(
        key,
        exchangePageToken(pageId).then(
          (pageToken) => (pageToken !== token ? pageToken : null),
          (err) => {
            if (err instanceof RateLimitError) throw err;
            return null;
          },
        ),
      );
    }
    return cache.get(key);
  }

  /** A graph on another token that shares this one's fetch, version and call budget. */
  const withToken = (otherToken) => makeGraph({ token: otherToken, fetchImpl, version, budget });

  return { get, list, cache, budget, exchangePageToken, pageTokenFor, withToken };
}

/** Our own IG username, fetched at most once per run (shared by comments + tags). */
function ownUsernameOf(graph, igUserId, onWarn, label) {
  if (!graph.cache.has('ig-username')) {
    graph.cache.set(
      'ig-username',
      graph.get(igUserId, { fields: 'username' }).then(
        (own) => String(own?.username ?? '').toLowerCase(),
        (err) => {
          if (err instanceof RateLimitError) throw err;
          onWarn(`IG own username unavailable${label}: ${err.message}`);
          return '';
        },
      ),
    );
  }
  return graph.cache.get('ig-username');
}

function snippet(text, max = 60) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!flat) return 'a post';
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function inWindow(timestamp, now, days) {
  const t = Date.parse(timestamp ?? '');
  return Number.isNaN(t) || now - t <= days * DAY_MS;
}

/** The most recent posts: at most `max`, none older than `days`. */
async function recentPosts(graph, pathPart, params, { now, max, days, timeKey }) {
  const old = (items) => {
    const last = items[items.length - 1];
    return items.length >= max || !inWindow(last?.[timeKey], now, days);
  };
  const posts = await graph.list(pathPart, params, { stop: old, maxPages: 1 });
  return posts.filter((p) => inWindow(p[timeKey], now, days)).slice(0, max);
}

function igCommentLink(mediaPermalink, commentId, parentId) {
  if (!mediaPermalink) return '';
  const base = mediaPermalink.endsWith('/') ? mediaPermalink : `${mediaPermalink}/`;
  return parentId ? `${base}c/${parentId}/r/${commentId}/` : `${base}c/${commentId}/`;
}

export async function collectInstagramComments(
  graph,
  { igUserId, now = Date.now(), onWarn = () => {}, max = MAX_IG_POSTS, days = IG_POST_DAYS },
) {
  const ownUsername = await ownUsernameOf(graph, igUserId, onWarn, ' (our own replies may be reported)');
  const media = await recentPosts(
    graph,
    `${igUserId}/media`,
    { fields: 'id,caption,permalink,timestamp', limit: String(max) },
    { now, max, days, timeKey: 'timestamp' },
  );
  const items = [];
  for (const post of media) {
    try {
      const comments = await graph.list(
        `${post.id}/comments`,
        {
          fields: 'id,text,username,timestamp,replies{id,text,username,timestamp}',
          limit: String(COMMENT_PAGE_LIMIT),
        },
        { maxPages: 1 },
      );
      for (const comment of comments) {
        const push = (c, parentId) => {
          if (!c?.id || (ownUsername && String(c.username ?? '').toLowerCase() === ownUsername)) return;
          items.push({
            id: `ig-comment:${c.id}`,
            source: 'ig_comments',
            kind: parentId ? 'ig_reply' : 'ig_comment',
            username: c.username ?? 'someone',
            text: c.text ?? '',
            permalink: igCommentLink(post.permalink, c.id, parentId),
            postSnippet: snippet(post.caption),
            timestamp: c.timestamp ?? null,
          });
        };
        push(comment, null);
        // Only the replies Graph embeds with the comment (its first page): a
        // continuation call per busy thread would blow the per-run call budget.
        for (const reply of comment.replies?.data ?? []) push(reply, comment.id);
      }
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      onWarn(`IG comments for media ${post.id} failed: ${err.message}`);
    }
  }
  return items;
}

export async function collectInstagramMentions(
  graph,
  { igUserId, now = Date.now(), onWarn = () => {}, days = IG_POST_DAYS },
) {
  const ownUsername = await ownUsernameOf(graph, igUserId, onWarn, ' for mentions');
  const tagged = await graph.list(
    `${igUserId}/tags`,
    { fields: 'id,caption,username,permalink,timestamp', limit: '25' },
    { maxPages: 1 },
  );
  return tagged
    .filter((t) => t?.id && inWindow(t.timestamp, now, days))
    .filter((t) => !ownUsername || String(t.username ?? '').toLowerCase() !== ownUsername)
    .map((t) => ({
      id: `ig-mention:${t.id}`,
      source: 'ig_mentions',
      kind: 'ig_mention',
      username: t.username ?? 'someone',
      text: t.caption ?? '',
      permalink: t.permalink ?? '',
      postSnippet: '',
      timestamp: t.timestamp ?? null,
    }));
}

export async function collectFacebookComments(
  graph,
  { pageId, now = Date.now(), onWarn = () => {}, max = MAX_FB_POSTS, days = FB_POST_DAYS },
) {
  const pageToken = await graph.pageTokenFor(pageId);
  if (!pageToken) onWarn('Page access token unavailable — reading Page comments with the user token');
  const pageGraph = pageToken ? graph.withToken(pageToken) : graph;
  const posts = await recentPosts(
    pageGraph,
    `${pageId}/posts`,
    { fields: 'id,message,permalink_url,created_time', limit: String(max) },
    { now, max, days, timeKey: 'created_time' },
  );
  const items = [];
  for (const post of posts) {
    try {
      const comments = await pageGraph.list(
        `${post.id}/comments`,
        {
          filter: 'stream',
          order: 'reverse_chronological',
          fields: 'id,message,from{id,name},created_time,permalink_url',
          limit: String(COMMENT_PAGE_LIMIT),
        },
        { maxPages: 1 },
      );
      for (const c of comments) {
        if (!c?.id || (c.from?.id && String(c.from.id) === String(pageId))) continue;
        items.push({
          id: `fb-comment:${c.id}`,
          source: 'fb_comments',
          kind: 'fb_comment',
          username: c.from?.name ?? 'someone',
          text: c.message ?? '',
          permalink: c.permalink_url ?? post.permalink_url ?? '',
          postSnippet: snippet(post.message),
          timestamp: c.created_time ?? null,
        });
      }
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      onWarn(`FB comments for post ${post.id} failed: ${err.message}`);
    }
  }
  return items;
}
