// Which account the TikTok connector may touch, and whether it can post now.
// The Zernio workspace also holds another brand's TikTok, so identity is
// checked on every call and every doubt refuses. The account's id is looked up
// each time, never stored, and kept out of logs (they are public).

export const TIKTOK_USERNAME = 'long.live.taylor2';
/** Zernio's own cap per account in a rolling 24 hours (docs, "Daily posting caps"). */
export const TIKTOK_DAILY_CAP = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

const MAX_PAGES = 5;

const idOf = (value) => (value && typeof value === 'object' ? value._id : value);

/** The `@name` in an https tiktok.com address, in lower case, or null when it carries none. TikTok names ignore case. */
export function handleInUrl(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== 'https:' || !/(^|\.)tiktok\.com$/.test(url.hostname)) return null;
    return decodeURIComponent(url.pathname).match(/^\/@([^/]+)/)?.[1].toLowerCase() ?? null;
  } catch {
    return null;
  }
}

/** A post's one TikTok entry on our account, or null when the post is anything else. */
export function ourEntry(post, accountId) {
  const entries = Array.isArray(post?.platforms) ? post.platforms : [];
  const [entry] = entries;
  return entries.length === 1 && entry?.platform === 'tiktok' && idOf(entry.accountId) === accountId ? entry : null;
}

/**
 * What else could vouch for the account, for the error when its address cannot.
 * Says whether a witness is there and agrees, never its value.
 */
async function otherWitnesses(client, account) {
  const answer = await client.api('GET', `/accounts/${account._id}/posts`, { attempts: 2 });
  const posts = answer.status === 200 && Array.isArray(answer.json?.posts) ? answer.json.posts : null;
  const ours = posts?.filter((post) => handleInUrl(post?.permalink) === TIKTOK_USERNAME).length;
  const videos = posts ? `${ours} of its ${posts.length} latest TikTok videos have an address on @${TIKTOK_USERNAME}` : `its TikTok videos could not be read (${client.describe(answer)})`;
  return `platformUserId (TikTok's fixed id for the account) is ${account.platformUserId ? 'supplied' : 'missing'}; ${videos}`;
}

/** Finds our account: exactly one TikTok account with exactly our username, or a refusal. */
export async function findAccount(client) {
  const answer = await client.api('GET', '/accounts?platform=tiktok', { attempts: 3 });
  if (answer.status !== 200 || !Array.isArray(answer.json?.accounts)) {
    throw client.fail('ACCOUNT_CHECK_FAILED', `Zernio's account list could not be read: ${client.describe(answer)}.`);
  }
  if (answer.json.warning || answer.json.pagination?.nextCursor) {
    throw client.fail('ACCOUNT_CHECK_FAILED', "Zernio's account list came back incomplete, so a second match could be missing from it.");
  }
  const matches = answer.json.accounts.filter((account) => account?.platform === 'tiktok' && account.username === TIKTOK_USERNAME);
  if (matches.length === 0) throw client.fail('ACCOUNT_NOT_FOUND', `No TikTok account named exactly @${TIKTOK_USERNAME} is connected in Zernio.`);
  if (matches.length > 1) throw client.fail('ACCOUNT_AMBIGUOUS', `${matches.length} accounts in Zernio are named @${TIKTOK_USERNAME}; refusing to choose.`);
  const [account] = matches;
  if (typeof account._id !== 'string' || !/^\w+$/.test(account._id)) throw client.fail('ACCOUNT_CHECK_FAILED', 'Zernio gave our account no usable id.');
  client.hide(account._id);
  // Zernio lets `username` be overridden by hand; the profile address is the second witness.
  // No address, or one that names nobody, is no witness at all and refuses too.
  const handle = handleInUrl(account.profileUrl);
  if (!handle) {
    const what = account.profileUrl ? 'an address that is not an https tiktok.com/@name one' : 'no profile address (profileUrl)';
    throw client.fail('ACCOUNT_MISMATCH', `Zernio supplies ${what} for @${TIKTOK_USERNAME}, so nothing confirms whose account it is. Other witnesses: ${await otherWitnesses(client, account)}.`);
  }
  if (handle !== TIKTOK_USERNAME) {
    throw client.fail('ACCOUNT_MISMATCH', `The account named @${TIKTOK_USERNAME} in Zernio has the TikTok address of another account.`);
  }
  return account;
}

/**
 * Refuses unless the account can post now. A health `warning` alone passes: it
 * is also raised by a late analytics sync, which has no bearing on posting. Every cause that
 * does stop a post (dead token, missing permission, restriction) is read itself.
 */
export async function requireHealthy(client, account) {
  const unhealthy = (why) => client.fail('ACCOUNT_UNHEALTHY', `@${TIKTOK_USERNAME} cannot post: ${why}.`);
  if (account.isActive !== true || account.needsReconnection === true || account.enabled === false) {
    throw unhealthy('its Zernio connection is off or needs reconnecting');
  }
  if (account.rateLimitedUntil && !(Date.parse(account.rateLimitedUntil) <= client.now())) {
    throw unhealthy(`it is in a posting cooldown until ${account.rateLimitedUntil}`);
  }
  const answer = await client.api('GET', `/accounts/${account._id}/health`, { attempts: 3 });
  const health = answer.json;
  if (answer.status !== 200 || !health) throw client.fail('ACCOUNT_CHECK_FAILED', `The account's health could not be read: ${client.describe(answer)}.`);
  if (health.platform !== 'tiktok' || health.username !== TIKTOK_USERNAME) {
    throw client.fail('ACCOUNT_MISMATCH', 'The health check answered for a different account.');
  }
  const issues = Array.isArray(health.issues) && health.issues.length ? ` (${client.quote(health.issues.join('; '))})` : '';
  if (!['healthy', 'warning'].includes(health.status)) throw unhealthy(`its health is "${health.status}"${issues}`);
  if (health.tokenStatus?.valid !== true || health.permissions?.canPost !== true) throw unhealthy(`its sign-in or posting permission is not valid${issues}`);
  if (health.publishingRestriction) throw unhealthy(`TikTok restricts it (${health.publishingRestriction.reason ?? 'no reason given'})`);
  if (health.status === 'warning') client.log(`tiktok: account health is "warning"${issues}; posting is not affected.`);
}

/**
 * What TikTok allows this creator right now; the docs ask for this before every
 * post. Returns `{ allow(name), maxSeconds }`: `allow` is false for an
 * interaction switched off in the TikTok app.
 */
export async function readCreatorLimits(client, account, disclosure) {
  const answer = await client.api('GET', `/accounts/${account._id}/tiktok/creator-info?mediaType=video`, { attempts: 3 });
  const info = answer.json;
  if (answer.status !== 200 || !Array.isArray(info?.privacyLevels)) {
    throw client.fail('ACCOUNT_CHECK_FAILED', `TikTok's limits for the account could not be read: ${client.describe(answer)}.`);
  }
  if (info.creator?.canPostMore === false) throw client.fail('DAILY_LIMIT', `TikTok says @${TIKTOK_USERNAME} cannot post more right now.`);
  if (!info.privacyLevels.some((level) => level?.value === 'PUBLIC_TO_EVERYONE')) {
    throw client.fail('ACCOUNT_UNHEALTHY', 'TikTok does not offer public videos for the account.');
  }
  if (Array.isArray(info.commercialContentTypes) && !info.commercialContentTypes.some((type) => type?.value === disclosure)) {
    throw client.fail('DISCLOSURE_UNAVAILABLE', `TikTok does not offer the disclosure "${disclosure}" for the account.`);
  }
  const switches = info.postingLimits?.interactionSettings ?? {};
  return { allow: (name) => switches[name]?.enabled !== false, maxSeconds: info.postingLimits?.maxVideoDurationSec };
}

/** Every post the filters match, over all pages: `{ posts }`, or `{ unread }` when the list is not complete. */
export async function listPosts(client, filters, attempts = 3) {
  const posts = [];
  let cursor = null;
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const query = new globalThis.URLSearchParams({ ...filters, sortBy: 'created-asc', limit: '100', ...(cursor ? { cursor } : {}) });
    const answer = await client.api('GET', `/posts?${query}`, { attempts });
    if (answer.status !== 200 || !Array.isArray(answer.json?.posts)) return { unread: client.describe(answer) };
    posts.push(...answer.json.posts);
    cursor = answer.json.pagination?.nextCursor;
    if (!cursor) return { posts };
  }
  return { unread: `the list is longer than ${MAX_PAGES} pages` };
}

/**
 * Refuses at 15 posts in 24 hours. The service does not refuse: it would keep
 * the extra video and publish it by itself later, and its dry run says yes. So we count:
 * what went public in the last 24 hours, plus everything still waiting, however
 * old. A held post is "pending" with no time limit, so it is found by the
 * post's status and not by its last change. The docs describe the `accountId`
 * filter for published posts only, so the account is matched here.
 */
export async function requireRoomToday(client, account) {
  const since = client.now() - DAY_MS;
  const found = new Map();
  for (const filter of [{ updatedSince: new Date(since).toISOString() }, { status: 'scheduled' }, { status: 'publishing' }]) {
    const { posts, unread } = await listPosts(client, { platform: 'tiktok', view: 'summary', ...filter });
    if (unread) throw client.fail('LIMIT_CHECK_FAILED', `The videos of the last 24 hours could not be counted: ${unread}.`);
    for (const post of posts) found.set(post?._id, post);
  }
  const used = [...found.values()].filter((post) => {
    const entry = ourEntry(post, account._id);
    if (!entry || ['failed', 'cancelled'].includes(entry.status) || post.status === 'draft') return false;
    return entry.status !== 'published' || !entry.publishedAt || Date.parse(entry.publishedAt) > since;
  }).length;
  if (used >= TIKTOK_DAILY_CAP) {
    throw client.fail('DAILY_LIMIT', `@${TIKTOK_USERNAME} already has ${used} videos from the last 24 hours or still waiting at Zernio; the limit is ${TIKTOK_DAILY_CAP}.`);
  }
}
