// Facebook cross-post watchdog (issue #5820). Deterministic, zero-AI, read-only.
//
// The poster copies each Instagram post to the Facebook Page. A failed copy must
// never fail the poster run (the Instagram post is live, and a retry would post
// it twice), so from 2026-10-01 every copy failed inside a green run. This
// reads the outcome the poster leaves on each social/posted/ record instead:
// `facebookPostId` on success, `facebookError` on failure, neither when
// cross-posting is off (no FB_PAGE_ID) or the record predates the field.
//
// Usage: node scripts/watchdog/check-facebook-crosspost.mjs --alert-body <file>
// Exit: 0 = not failing repeatedly (caller closes the alert), 1 = the newest
//       FAILURE_STREAK Instagram posts all failed (caller opens it), 2 = the
//       check itself broke (caller changes nothing).
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';

export const POSTED_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'social', 'posted');
/** One failure can be a blip on Meta's side; two posts running is a fault. */
export const FAILURE_STREAK = 2;

/** Instagram records, newest first. An unreadable record is skipped. Throws if
 * the directory cannot be read. */
export function readInstagramRecords(dir = POSTED_DIR) {
  const records = [];
  for (const name of readdirSync(dir).filter((file) => file.endsWith('.json'))) {
    let data;
    try {
      data = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    } catch {
      continue;
    }
    const ms = Date.parse(data?.postedAt ?? '');
    // A reel, a carousel or a story goes to the Page as its own post, so it says nothing about the photo copy.
    if (data?.platform === 'instagram' && !['reel', 'carousel', 'story'].includes(data.mediaKind) && !Number.isNaN(ms)) records.push({ ...data, name, ms });
  }
  return records.sort((a, b) => b.ms - a.ms);
}

/** Pure verdict over newest-first records. */
export function evaluateCrossposts(records) {
  const firstOther = records.findIndex((r) => !r.facebookError);
  const failures = firstOther === -1 ? records : records.slice(0, firstOther);
  if (failures.length >= FAILURE_STREAK) {
    const [newest] = failures;
    return {
      exitCode: 1,
      line: `facebook-crosspost: FAILING — the newest ${failures.length} Instagram posts have no confirmed Facebook Page copy.`,
      body:
        `The newest **${failures.length}** Instagram posts have no confirmed copy on the Facebook Page. The Instagram posts themselves are live; do not re-send them.\n\n` +
        `Latest: \`${newest.name}\` at ${newest.postedAt}\n\n> ${newest.facebookError}\n\n` +
        '"could not get a Page token" = the token exchange failed, so start with the latest `ig-token-scopes.yml` run. "the Page rejected the post" = the token was fine and Facebook refused this content or permission. "no clear answer from the Page" = the copy may be live, so look at the Page before posting anything by hand. See docs/social/pipeline.md, Facebook Page cross-posting.\n\n' +
        'This alert closes itself once the newest Instagram post no longer records a failure.\n',
    };
  }
  const line = `facebook-crosspost: OK — ${failures.length} failed in a row (alarm at ${FAILURE_STREAK}).`;
  return { exitCode: 0, line, body: `${line}\n` };
}

function main() {
  const index = process.argv.indexOf('--alert-body');
  try {
    const result = evaluateCrossposts(readInstagramRecords());
    console.log(result.line);
    if (index !== -1) writeFileSync(process.argv[index + 1], result.body);
    return result.exitCode;
  } catch (error) {
    console.error(`✗ facebook-crosspost check could not run: ${error.message}`);
    return 2;
  }
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'check-facebook-crosspost.mjs') {
  runMain(main, { name: 'check-facebook-crosspost' });
}
