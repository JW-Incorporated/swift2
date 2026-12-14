// The scene book: every move the studio can film on the site. A reel names a
// scene and its options; nothing here knows about cuts, music or text.
//
// A scene is { path, scale?, css?, photo?, ends?, prepare?(page), play(director) }. `prepare` runs off
// camera in normal time, `play` on film time only. `photo` is where a loaded picture must be before the
// film starts; `dateOnly` takes the era word off the page's dates, for a story told under another era. `ends` is the era or story a film that moves must finish on.
import { CHAPTER_SCENES } from './scenes/chapter.mjs';
import { CLUE_SCENES } from './scenes/clues.mjs';
import { ERA_SCENES } from './scenes/eras.mjs';
import { STORY_SCENES } from './scenes/stories.mjs';

export const SCENES = { ...ERA_SCENES, ...STORY_SCENES, ...CLUE_SCENES, ...CHAPTER_SCENES };

/** The scene a reel asked for, or an error that names the choices. */
export function sceneFor({ scene, ...options }) {
  if (!Object.hasOwn(SCENES, scene))
    throw new Error(
      `unknown scene ${JSON.stringify(scene)}; the scene book has ${Object.keys(SCENES).join(', ')}`,
    );
  return { item: options.item, ...SCENES[scene](options) };
}
