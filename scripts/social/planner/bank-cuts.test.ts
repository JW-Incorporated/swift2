// Every piece of the music bank, in every format and shape it may be cut to: no shot asks for more film than its
// scene is told to film. A slow piece makes each beat longer, and a scene filmed for a fixed number of seconds
// then runs out before its shot does (the studio refuses that: "shot n runs from a s to b s of a c s film").
import { describe, expect, it } from 'vitest';
import { FRAME } from '../studio/camera.mjs';
import { resolveReel } from '../studio/timeline.mjs';
import { FORMATS, composePiece } from './compose.mjs';
import { makeWorld, story } from './fixture';
import { chooseStories } from './formats/site-cut.mjs';
import { bankMoods } from './music.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const DAY = '2026-12-14';

function world() {
  const w: Loose = makeWorld();
  ['Taylor opens the show with a surprise song', 'Taylor plays the piano at a small theater', 'Gracie Abrams opens her tour with a surprise song'].forEach((title, n) => {
    const own = story(`vault-tloas-news-${n}`, title, '2026-12-13');
    w.material.vault.push(own);
    w.archive.stories.set(own.id, { ...w.archive.stories.values().next().value!, id: own.id, eraId: 'tloas', title, body: title, date: '2026-12-13' });
  });
  // Enough of one theme for a theme cut through the eras.
  for (const [n, era] of ['fearless', 'speak-now', 'red', '1989', 'reputation', 'lover'].entries()) {
    const own = story(`vault-${era}-version-${n}`, `A Taylor's Version night number ${n + 1}`, `20${21 + (n % 3)}-0${n + 1}-1${n}`, { interest: 60 });
    w.material.vault.push(own);
    w.archive.stories.set(own.id, { ...w.archive.stories.values().next().value!, id: own.id, eraId: era, title: own.title, body: own.title, date: `20${21 + (n % 3)}-0${n + 1}-1${n}` });
  }
  return w;
}

/**
 * Films exactly as long as each scene is told to run. A scene that names no length, and one a shot is synced on, is
 * given plenty: where a mark falls is the scene's to say, not the cut's.
 */
function filmsFor(reel: Loose) {
  const synced = new Set(reel.shots.filter((s: Loose) => s.sync).map((s: Loose) => s.scene));
  const spot = { x: 0.1, y: 0.1, w: 0.5, h: 0.5 };
  return Object.fromEntries(Object.entries(reel.scenes).map(([id, scene]: Loose) => [id, {
    fps: FRAME.fps, frames: Math.round((synced.has(id) ? 60 : (scene.seconds ?? 60)) * FRAME.fps), audit: [], spots: { card: spot, photo: spot, tile: spot },
    marks: new Proxy({}, { get: () => 30 }),
  }]));
}

describe('a piece of the bank', () => {
  it('never runs a shot past the film its scene asks for, at any tempo of the bank', async () => {
    const { material, archive } = world();
    const past: string[] = [];
    let tried = 0;
    let themes = 0;
    for (const kind of ['site-cut', 'clue', 'week'] as const) {
      for (const raw of FORMATS[kind].candidates(material, DAY) as Loose[]) {
        const c = kind === 'site-cut' ? { ...raw, stories: raw.structures[0] === 'web' ? raw.stories : chooseStories(raw, () => true) } : raw;
        if (kind === 'site-cut' && c.stories.length < c.needs) continue;
        const looksAt = Object.fromEntries(c.stories.flatMap((s: Loose) => s.photos.map(({ url }: Loose) => [url, { width: 1200, height: 900, ratio: 1.333, focus: [0.5, 0.3], close: true }])));
        for (const structure of c.structures) for (const order of c.orders ?? [undefined]) for (const mood of bankMoods(kind)) {
          const piece = await composePiece(c, { structure, order, mood, key: 0, loop: 0, seed: 5, question: 0, feeling: 0, ask: 0, sign: 0 }, { looksAt, archive }).catch(() => null);
          if (!piece) continue; // The planner takes the next way to tell it; that is not a fault.
          tried += 1;
          if (structure === 'theme') themes += 1;
          try {
            resolveReel(piece.reel, filmsFor(piece.reel));
          } catch (err) {
            past.push(`${c.key} ${structure} ${order ?? ''} ${mood}: ${(err as Error).message}`);
          }
        }
      }
    }
    expect(tried).toBeGreaterThan(20);
    expect(themes).toBeGreaterThan(0);
    expect(past).toEqual([]);
  }, 120_000);
});
