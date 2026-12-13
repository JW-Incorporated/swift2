// Rehearses the TikTok connector against the real service: key, account check,
// upload and Zernio's dry run. NEVER POSTS. It takes no arguments and no
// switch, `dryRun` is the literal `true` below, and every request passes
// rehearsalFetch, which refuses a create call that is not a dry run even if
// the connector were to send one. Run by .github/workflows/social-tiktok-rehearsal.yml.
import { isMain } from '../lib/is-main.mjs';
import { postTikTokVideo } from './lib/platforms-tiktok.mjs';
import { ZERNIO_API } from './lib/zernio-client.mjs';

/** Wraps `fetch` so that only reads, the upload and a create with `dryRun: true` can leave. */
export function rehearsalFetch(fetch) {
  return async (url, init = {}) => {
    const method = init.method ?? 'GET';
    const toZernio = /(^|\.)zernio\.com$/.test(new URL(url).hostname);
    const dryRun = url === `${ZERNIO_API}/posts` && method === 'POST' && JSON.parse(init.body).dryRun === true;
    const allowed = toZernio ? method === 'GET' || (method === 'POST' && url === `${ZERNIO_API}/media/presign`) || dryRun : method === 'PUT';
    if (!allowed) throw new Error('A rehearsal may not make this call.');
    return fetch(url, init);
  };
}

/** Throws TikTokPostError when the rehearsal fails. */
export async function rehearseTikTok({ videoPath }, { fetch = globalThis.fetch, ...deps }) {
  const result = await postTikTokVideo(
    { videoPath, caption: 'Connection rehearsal. Never published.', idempotencyKey: 'rehearsal', dryRun: true },
    { ...deps, fetch: rehearsalFetch(fetch) },
  );
  if (result.postId !== null) throw new Error('A post with the rehearsal key already exists, so the dry run was never reached.');
}

if (isMain(import.meta.url, process.argv[1])) {
  try {
    await rehearseTikTok({ videoPath: process.env.TIKTOK_REHEARSAL_VIDEO ?? '' }, { apiKey: process.env.ZERNIO_API_KEY, log: (line) => console.log(line) });
    console.log('tiktok rehearsal: passed. Account found and able to post, upload accepted, dry run cleared. Nothing was posted.');
  } catch (err) {
    console.error(`tiktok rehearsal: FAILED ${err.code ?? 'UNEXPECTED'}: ${err.code ? err.message : err.name}`);
    process.exitCode = 1;
  }
}
