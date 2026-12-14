// Asks Instagram which songs of its own music library our account may put on a reel. Read only:
// one GET per search word, nothing is uploaded or published.
// https://developers.facebook.com/docs/instagram-platform/content-publishing/audio-api
//
// Usage: node scripts/social/search-ig-audio.mjs "Taylor Swift" "Cruel Summer"
import { GRAPH_VERSION } from './lib/platforms.mjs';

const FIELDS = 'audio_id,title,display_artist,duration_in_ms,is_ads_eligible';
/** Workflow logs are public and lines that start with :: are commands there. */
const plain = (value) => String(value ?? '?').replace(/\s+/g, ' ').replaceAll('::', ': :').slice(0, 120);

export async function searchAudio(query, { token, user, fetchImpl = fetch }) {
  const params = new globalThis.URLSearchParams({ audio_type: 'music', user_id: user, search_query: query, fields: FIELDS });
  const res = await fetchImpl(`https://graph.facebook.com/${GRAPH_VERSION}/ig_audio?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: globalThis.AbortSignal.timeout(30_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(`Instagram answered ${res.status}: ${plain(body.error?.message)} (code ${plain(body.error?.code)})`);
  if (!Array.isArray(body.data)) throw new Error('Instagram answered without a list');
  return body.data;
}

export async function main(words, { env = process.env, fetchImpl = fetch, log = console.log } = {}) {
  const { IG_ACCESS_TOKEN: token, IG_BUSINESS_ACCOUNT_ID: user } = env;
  if (!token || !user) throw new Error('IG_ACCESS_TOKEN and IG_BUSINESS_ACCOUNT_ID are needed');
  const queries = words.map((w) => w.trim()).filter(Boolean);
  if (!queries.length) throw new Error('say what to search for');
  let failed = 0;
  for (const query of queries) {
    try {
      const songs = await searchAudio(query, { token, user, fetchImpl });
      log(`"${plain(query)}": ${songs.length} result(s)`);
      for (const s of songs) log(`  ${plain(s.title)} | ${plain(s.display_artist)} | ${Math.round((s.duration_in_ms ?? 0) / 1000)} s | id ${plain(s.audio_id)} | ads ${plain(s.is_ads_eligible)}`);
    } catch (err) {
      failed += 1;
      log(`"${plain(query)}": ${plain(err.message.replaceAll(token, '***').replaceAll(user, '***'))}`);
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'search-ig-audio.mjs') process.exitCode = await main(process.argv.slice(2));
