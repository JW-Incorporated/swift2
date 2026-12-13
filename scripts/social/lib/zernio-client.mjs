// HTTP for the TikTok connector (platforms-tiktok.mjs): every call to Zernio
// and the one upload to its storage host. Three rules live here, once:
//  - the key goes to https://zernio.com and nowhere else, so the API host is a
//    constant and a redirect is refused, never followed;
//  - nothing that leaves this file as text (log line, error) carries the key, a
//    signed upload address or the account id: the repo's Actions logs are public;
//  - every call has a timeout that also covers reading the body.
// A failed call is returned as a value, not thrown: the caller alone knows
// whether the call it made can have published something.

export const ZERNIO_API = 'https://zernio.com/api/v1';
const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);
const MAX_RETRY_WAIT_MS = 60_000;

/**
 * Why a video was not posted, or not known to be posted. `uncertain` is true
 * whenever it may already be public: never post it again without looking.
 * `postId` is Zernio's id, when there is one.
 */
export class TikTokPostError extends Error {
  constructor(code, message, { uncertain = false, postId = null } = {}) {
    super(message);
    this.name = 'TikTokPostError';
    this.code = code;
    this.uncertain = uncertain;
    this.postId = postId;
  }
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function parseObject(text) {
  try {
    const value = JSON.parse(text);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** True for an https address with no credentials in it. */
export function isPlainHttps(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** @param {{ fetch?: Function, apiKey?: string, sleep?: Function, log?: Function }} deps */
export function createZernioClient({ fetch = globalThis.fetch, apiKey, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), log = () => {} } = {}) {
  // No prefix check: limited keys start with `zrk_`, not the documented `sk_`.
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]{8,}$/.test(apiKey)) {
    throw new TikTokPostError('NO_API_KEY', 'The Zernio key is missing or malformed.');
  }
  const secrets = new Set([apiKey, encodeURIComponent(apiKey), JSON.stringify(apiKey).slice(1, -1)]);
  const redact = (value) => {
    let text = String(value);
    for (const secret of secrets) text = text.replaceAll(secret, '[hidden]');
    return text.replace(/Bearer\s+\S+/gi, 'Bearer [hidden]').replace(/(https?:\/\/[^\s"'?]+)\?[^\s"']+/g, '$1?[hidden]');
  };
  const fail = (code, message, options) => new TikTokPostError(code, redact(message), options);

  /** One call. Resolves to `{ status, json, text, retryAfterMs }`, or `{ none: reason }` when no usable answer came. */
  async function once(url, init, timeoutMs) {
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve({ none: `no answer within ${timeoutMs / 1000} s` });
        controller.abort();
      }, timeoutMs);
    });
    const work = (async () => {
      try {
        const res = await fetch(url, { ...init, redirect: 'manual', signal: controller.signal });
        if (res.type === 'opaqueredirect' || res.redirected || (res.status >= 300 && res.status < 400)) {
          return { none: 'it answered with a redirect, which is refused', redirect: true };
        }
        const text = await res.text();
        const seconds = Number(res.headers?.get?.('retry-after'));
        return { status: res.status, json: parseObject(text), text, retryAfterMs: seconds > 0 ? seconds * 1000 : 0 };
      } catch (err) {
        return { none: `the connection failed (${err?.cause?.code ?? err?.name ?? 'unknown'})` };
      }
    })();
    try {
      return await Promise.race([work, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** `attempts` above 1 is only for a call that is safe to repeat. */
  async function repeat(url, init, timeoutMs, attempts) {
    for (let attempt = 1; ; attempt += 1) {
      const answer = await once(url, init, timeoutMs);
      const worthRepeating = answer.none ? !answer.redirect : RETRY_STATUSES.has(answer.status);
      if (!worthRepeating || attempt >= attempts) return answer;
      await sleep(Math.min(Math.max(answer.retryAfterMs ?? 0, 2000 * attempt), MAX_RETRY_WAIT_MS));
    }
  }

  return {
    sleep,
    redact,
    fail,
    log: (line) => log(redact(line)),
    /** Keeps `value` out of every later log line and error. */
    hide: (value) => secrets.add(value),
    /** A short, safe description of an answer for an error message. */
    describe: (answer) => (answer.none ? answer.none : `it answered ${answer.status}: ${redact(answer.json?.error ?? answer.text ?? '').slice(0, 300)}`),
    /** Calls Zernio. `path` starts with "/"; its values must already be encoded. */
    api(method, path, { body, headers = {}, timeoutMs = 30_000, attempts = 1 } = {}) {
      const init = {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
        ...(body ? { body: JSON.stringify(body) } : {}),
      };
      return repeat(`${ZERNIO_API}${path}`, init, timeoutMs, attempts);
    },
    /** PUTs the file to the storage address Zernio signed. No key is sent. */
    upload(uploadUrl, bytes) {
      return repeat(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes }, 300_000, 3);
    },
  };
}
