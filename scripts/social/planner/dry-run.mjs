// Prints the next days' plan for a person to read; makes nothing, writes nothing but a photo cache.
//   node scripts/social/planner/dry-run.mjs [--from 2026-12-14] [--days 14] [--memory file.json|none] [--feed file.json] [--cache dir] [--why]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { beatSeconds } from '../studio/music/tracks.mjs';
import { addTrack, moodFeel } from './music.mjs';
import { limits } from './due.mjs';
import { earlierFrom } from './make.mjs';
import { readMix } from './mix.mjs';
import { makePlan } from './plan.mjs';
import { loadWorld, newsOrNone, readFeed } from './world.mjs';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function describe({ kind, piece, waiting }) {
  if (waiting) return `  ${kind.toUpperCase()}: made on the day, from that week's news`;
  const { reel, choice, caption, facts, opening } = piece;
  const track = addTrack(reel.track);
  return [
    `  ${kind.toUpperCase()} · ${reel.id} · ${(track.beats * beatSeconds(track)).toFixed(1)} s · told as "${[choice.structure, choice.order].filter(Boolean).join(': ')}", opens on ${opening} · music ${choice.mood} (${moodFeel(choice.mood)})`,
    `    stories: ${facts.stories.map(({ title, outlet }) => title + (outlet ? ` [${outlet}]` : '')).join(' | ')}`,
    `    on screen: ${reel.text.map(({ lines }) => lines.join(' ').replaceAll('*', '')).join(' / ')}`,
    `    caption: ${caption.body.replace(/\n+/g, ' // ')}`,
  ].join('\n');
}

async function main() {
  const { values } = parseArgs({ options: { from: { type: 'string' }, today: { type: 'string' }, days: { type: 'string', default: '14' }, memory: { type: 'string' }, feed: { type: 'string' }, cache: { type: 'string' }, why: { type: 'boolean', default: false } } });
  const now = new Date();
  const from = values.from ?? now.toISOString().slice(0, 10);
  const { live } = await newsOrNone(() => (values.feed ? JSON.parse(readFileSync(values.feed, 'utf8')).items : readFeed()));
  const world = await loadWorld({ live, now, cacheDir: values.cache });
  const { perDay, perWeek } = limits();
  const { week, reasons } = await readMix({ total: perWeek });
  console.log(`Most in a week: ${Object.entries(week).map(([kind, n]) => `${kind} ${n}`).join(', ')}. ${reasons.join(' ')}`);
  const today = values.today ?? now.toISOString().slice(0, 10);
  const { slots, skipped } = await makePlan({ from, today, days: Number(values.days), perDay, week, earlier: earlierFrom(values.memory, today), world });
  let last = '';
  for (const slot of slots) {
    if (slot.date !== last) console.log(`\n${DAYS[new Date(slot.date).getUTCDay()]} ${slot.date}`);
    last = slot.date;
    console.log(describe(slot));
  }
  console.log(`\n${slots.length} pieces in ${values.days} days`);
  if (values.why) for (const { date, key, why } of skipped) console.log(`left out ${date} ${key}: ${why}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
