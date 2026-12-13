// HTTP for the TikTok connector (platforms-tiktok.mjs): every call to Zernio
// and the one upload to its storage host. Three rules live here, once:
//  - the key goes to https://zernio.com and nowhere else, so the API host is a
//    constant and a redirect is refused, never followed;
//  - nothing that leaves this file as text (log line, error) carries the key, a
//    signed upload address or the account id: the repo's Actions logs are public;
//  - every call has a timeout that also covers reading the body, and is cut
//    off at the run's own deadline (`limit`), as is every pause.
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

/** Matches `secret` as it is, with backslash or \u00XX escapes, and percent-encoded once or more. */
function secretPattern(secret) {
  const anyCase = (hex) => hex.replace(/[a-f]/g, (digit) => `[${digit}${digit.toUpperCase()}]`);
  const each = [...secret].map((char) => {
    const hex = anyCase(char.charCodeAt(0).toString(16).padStart(2, '0'));
    return `(?:\\\\*${char.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&')}|%(?:25)*${hex}|\\\\+u00${hex})`;
  });
  return new RegExp(each.join(''), 'g');
}

/** The query of any web address, also one written with `\/`, %2F or %3F; and a signature standing alone. */
const ADDRESS_QUERY =
  /(https?(?::|%3A)(?:\\*\/|%(?:25)*2F){2}[^\s"'<>?]*?)(?:\?|%(?:25)*3F|\\+u003f)[^\s"'<>]+/gi;
const SIGNATURE =
  /(X-Amz-[\w-]+)(?:["'\\]*\s*(?:=|:|%(?:25)*3[AD]|\\+u003[ad])\s*["'\\]*)[^&\s"'<>\\]+/gi;

/** Longer text is cut before it is cleaned: cleaning a huge odd answer could block the run for minutes. */
const MAX_REDACT_CHARS = 20_000;
/** Dropped from the end after such a cut, so that no half secret is left there. */
const CUT_MARGIN = 2_000;

/** `work`, or `late` when it takes longer than `ms`. */
async function within(work, ms, late) {
  let timer;
  try {
    return await Promise.race([
      work,
      new Promise((resolve) => (timer = setTimeout(() => resolve(late), ms))),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** @param {{ fetch?: Function, apiKey?: string, sleep?: Function, log?: Function, now?: () => number }} deps */
export function createZernioClient({
  fetch = globalThis.fetch,
  apiKey,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  log = () => {},
  now = Date.now,
} = {}) {
  // No prefix check: limited keys start with `zrk_`, not the documented `sk_`.
  if (typeof apiKey !== 'string' || !/^[\x21-\x7e]{8,}$/.test(apiKey)) {
    throw new TikTokPostError('NO_API_KEY', 'The Zernio key is missing or malformed.');
  }
  const secrets = [secretPattern(apiKey)];
  let deadline = Infinity;
  const left = () => Math.max(deadline - now(), 0);
  const redact = (value) => {
    const whole = String(value);
    const long = whole.length > MAX_REDACT_CHARS;
    let text = long ? whole.slice(0, MAX_REDACT_CHARS) : whole;
    for (const secret of secrets) text = text.replace(secret, '[hidden]');
    const clean = text
      .replace(/Bearer\s+\S+/gi, 'Bearer [hidden]')
      .replace(ADDRESS_QUERY, '$1?[hidden]')
      .replace(SIGNATURE, '$1=[hidden]');
    return long ? clean.slice(0, -CUT_MARGIN) : clean;
  };
  /** Someone else's text, made safe first and only then cut, so a cut cannot leave half a secret. */
  const quote = (value, max = 300) => redact(value).slice(0, max);
  const fail = (code, message, options) => new TikTokPostError(code, redact(message), options);

  /** One call. Resolves to `{ status, json, text, retryAfterMs }`, or `{ none: reason }` when no usable answer came. */
  async function once(url, init, timeoutMs) {
    const ms = Math.min(timeoutMs, left());
    if (ms <= 0) return { none: 'the time for this run is used up', final: true };
    const controller = new AbortController();
    const work = (async () => {
      try {
        const res = await fetch(url, { ...init, redirect: 'manual', signal: controller.signal });
        if (
          res.type === 'opaqueredirect' ||
          res.redirected ||
          (res.status >= 300 && res.status < 400)
        ) {
          return { none: 'it answered with a redirect, which is refused', final: true };
        }
        const text = await res.text();
        const seconds = Number(res.headers?.get?.('retry-after'));
        return {
          status: res.status,
          json: parseObject(text),
          text,
          retryAfterMs: seconds > 0 ? seconds * 1000 : 0,
        };
      } catch (err) {
        return { none: `the connection failed (${err?.cause?.code ?? err?.name ?? 'unknown'})` };
      }
    })();
    const answer = await within(work, ms, { none: `no answer within ${Math.round(ms / 1000)} s` });
    controller.abort();
    return answer;
  }

  /** `attempts` above 1 is only for a call that is safe to repeat. */
  async function repeat(url, init, timeoutMs, attempts) {
    for (let attempt = 1; ; attempt += 1) {
      const answer = await once(url, init, timeoutMs);
      const worthRepeating = answer.none ? !answer.final : RETRY_STATUSES.has(answer.status);
      if (!worthRepeating || attempt >= attempts) return answer;
      await sleep(
        Math.min(Math.max(answer.retryAfterMs ?? 0, 2000 * attempt), MAX_RETRY_WAIT_MS, left()),
      );
    }
  }

  return {
    /** Every call and pause from here on ends within `ms`. */
    limit: (ms) => (deadline = now() + ms),
    left,
    now,
    within,
    sleep: (ms) => sleep(Math.min(ms, left())),
    quote,
    fail,
    log: (line) => log(redact(line)),
    /** Keeps `value` out of every later log line and error. */
    hide: (value) => secrets.push(secretPattern(value)),
    /** A short, safe description of an answer for an error message. */
    describe: (answer) =>
      answer.none
        ? answer.none
        : `it answered ${answer.status}: ${answer.json?.error ? quote(typeof answer.json.error === 'string' ? answer.json.error : JSON.stringify(answer.json.error)) : quote(answer.text ?? '', 80)}`,
    /** Calls Zernio. `path` starts with "/"; its values must already be encoded. */
    api(method, path, { body, headers = {}, timeoutMs = 30_000, attempts = 1 } = {}) {
      const init = {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      };
      return repeat(`${ZERNIO_API}${path}`, init, timeoutMs, attempts);
    },
    /** PUTs the file to the storage address Zernio signed. No key is sent. */
    upload(uploadUrl, bytes) {
      return repeat(
        uploadUrl,
        { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: bytes },
        300_000,
        3,
      );
    },
  };
}
