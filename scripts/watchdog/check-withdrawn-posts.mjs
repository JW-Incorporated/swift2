// A story was withdrawn or corrected after we posted about it (docs/social/carousels.md).
// Deterministic, read-only, no token: it compares social/posted/ with the seed and lists
// every piece that used the story, so that a person or an agent can take each one down.
//
// Which stories a piece used: `sources` on a reel or a carousel, the link in the caption of
// a photo post. A carousel also keeps its words, so for it a correction shows as well: a
// date, number, name or claim its story no longer has. A typo put right does not count. A reel or a photo post does not say what the story read
// like on that day, so only a withdrawal shows there. Live news (a uuid) is not in the seed
// and cannot be checked here; the number of such posts is printed.
//
// Posted records are never edited, so "handled" is written down in social/withdrawn-handled.json:
// { "<record file name>": "<date: what was done>" }.
//
// Usage: node scripts/watchdog/check-withdrawn-posts.mjs --alert-body <file>
// Exit: 0 = nothing open (caller closes the alert), 1 = open pieces (caller opens it),
//       2 = the check itself broke (caller changes nothing).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLUE_PAIRS } from '../../supabase/seed/lenses/clue-pairs.mjs';
import { runMain } from '../lib/cli.mjs';
import { loadTree, resolver } from '../lib/seed-moments.mjs';
import { vaultStory } from '../social/links/stories.mjs';
import { outdatedFact } from '../social/lib/carousel-facts.mjs';
import { isCarouselItem } from '../social/lib/carousel-item.mjs';
import { isStoryItem } from '../social/lib/story-item.mjs';
import { itemIdFromBody } from '../social/lib/site-item-reference.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const HANDLED_FILE = 'social/withdrawn-handled.json';
const LIVE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const idsOf = (record) => (Array.isArray(record.sources) ? record.sources : [itemIdFromBody(record.body)]).filter(Boolean);
const linksOf = (record) => [record.url ?? `no address recorded, ${record.platform}`, ...(record.facebookPostId ? [`https://www.facebook.com/${record.facebookPostId}`] : [])];

/** `records` = [{ file, data }]. `names` = seed-moments `resolver`. `stories` = every story, held ones too.
 *  `clues` = ids of the clue pairs on the site (a clue reel names its clue in `sources`). */
export function evaluate({ records, names, ledger, stories, clues = new Set(), handled = {}, now = Date.now() }) {
  const open = new Map();
  let live = 0;
  const add = (story, what, file, data) => {
    const entry = open.get(story) ?? { what, pieces: [] };
    if (entry.pieces.some((p) => p.file === file)) return; // a slide can be wrong in two ways
    entry.pieces.push({ file, kind: data.mediaKind ?? 'post', platform: data.platform, links: linksOf(data) });
    open.set(story, entry);
  };
  for (const { file, data } of records) {
    if (Object.hasOwn(handled, file)) continue;
    if (isStoryItem(data) && now - Date.parse(data.postedAt) > 24 * 3_600_000) continue; // gone by itself
    const ids = idsOf(data);
    if (ids.some((id) => LIVE_ID.test(id))) live += 1;
    const lost = ids.filter((id) => !LIVE_ID.test(id) && !clues.has(id) && !names.resolve(id));
    for (const id of lost) {
      const gone = ledger.gone[ledger.aliases[id] ?? id] ?? ledger.gone[id];
      add(id, gone ? `withdrawn on ${gone.on}: ${gone.reason}` : 'no longer on the site', file, data);
    }
    if (lost.length || !isCarouselItem(data)) continue;
    for (const slide of data.slides.filter((s) => s.kind === 'fact')) {
      const story = stories.find((s) => s.id === names.resolve(slide.story).id);
      const issue = story && outdatedFact(slide, story);
      if (issue) add(slide.story, `corrected since: ${issue}`, file, data);
    }
  }
  const pieces = [...open.values()].flatMap((s) => s.pieces);
  const line = `withdrawn-posts: ${pieces.length ? `OPEN, ${pieces.length} live piece(s) tell ${open.size} withdrawn or corrected stories` : 'OK'}. ${live} post(s) about live news could not be checked.`;
  if (!pieces.length) return { exitCode: 0, line, body: `${line}\n` };
  const body = [...open].map(([id, { what, pieces: list }]) => `### \`${id}\`\n${what}\n\n${list.map((p) => `- ${p.kind} on ${p.platform} (\`${p.file}\`): ${p.links.join(' and ')}`).join('\n')}`).join('\n\n');
  return {
    exitCode: 1,
    line,
    body: `We posted about stories that the site has since withdrawn or corrected. Every piece that is still open:\n\n${body}\n\nTake each piece down, or correct it in its caption. Then add its file name to \`${HANDLED_FILE}\` with the date and what was done. Never edit or delete the record itself. This alert closes itself when every piece is listed there.\n`,
  };
}

async function main() {
  const index = process.argv.indexOf('--alert-body');
  try {
    const dir = path.join(ROOT, 'social', 'posted');
    const records = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((file) => ({ file, data: JSON.parse(readFileSync(path.join(dir, file), 'utf8')) }));
    const handledFile = path.join(ROOT, HANDLED_FILE);
    const handled = existsSync(handledFile) ? JSON.parse(readFileSync(handledFile, 'utf8')) : {};
    const { moments, ledger } = await loadTree();
    const result = evaluate({ records, names: resolver(moments, ledger), ledger, stories: moments.map((m) => vaultStory(m)), clues: new Set(CLUE_PAIRS.map(({ id }) => id)), handled });
    console.log(result.line);
    if (index !== -1) writeFileSync(process.argv[index + 1], result.body);
    return result.exitCode;
  } catch (error) {
    console.error(`✗ withdrawn-posts check could not run: ${error.message}`);
    return 2;
  }
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'check-withdrawn-posts.mjs') runMain(main, { name: 'check-withdrawn-posts' });
