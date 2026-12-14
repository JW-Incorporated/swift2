// Which era a song named in a headline belongs to, so a Red-era card never turns up in a 1989 reel.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ERA_OF_FILE = { 'the-life-of-a-showgirl': 'tloas', 'tortured-poets': 'ttpd' };
const folded = (text) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"');

/** `[{ name, era }]` for titles of three words or more; a shorter one is too often plain speech. */
export async function loadSongEras(seedRoot) {
  const dir = path.join(seedRoot, 'tracks');
  const rows = [];
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.mjs') && !name.startsWith('_'))) {
    const { tracks = [] } = (await import(pathToFileURL(path.join(dir, file)).href)).default ?? {};
    const name = path.basename(file, '.mjs');
    for (const { trackTitle } of tracks) rows.push({ name: folded(trackTitle).replace(/\s*[([].*$/, ''), era: ERA_OF_FILE[name] ?? name });
  }
  return rows.filter(({ name }) => name.split(' ').length >= 3);
}

export const erasOfSongsIn = (title, rows) => [...new Set(rows.filter(({ name }) => folded(title).includes(name)).map(({ era }) => era))];
