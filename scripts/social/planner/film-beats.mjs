// What a viewer sees in a reel, shot by shot: from when to when, what is on screen, the story and the picture it
// shows, and the words laid over it. Kept in the queue item as `film`, so that the caption is written about this
// film and not about the stories behind it (docs/social/captions.md). The judge does not read it.
import { beatSeconds } from '../studio/music/tracks.mjs';
import { addTrack } from './music.mjs';

/** A drawn film, by its kind. */
const DRAWN = { close: 'a photo, edge to edge', print: 'a photo as a print', card: 'a photo with its headline', deal: 'photos dealt out like cards' };
/** A page of the site, by its scene. */
const PAGES = {
  'story-card': 'the card of a story: its headline',
  'story-open': 'the page of a story, opening',
  'story-page': 'the page of a story',
  'era-tile': 'the tile of an era',
  'era-hero': 'the page of an era',
  'era-switch': 'the menu of eras, switching',
  'rail-drag': 'the time line of the eras',
  search: 'a search on the site',
  decode: 'a clue and what it meant',
  constellation: 'the web of clues',
  trail: 'a trail of clues',
};

const seconds = (beats, perBeat) => Math.round(beats * perBeat * 10) / 10;

/** What one scene shows: `{ shows, stories, picture? }`. `pictures` are the stories' photos by address. */
function sceneOf(scene, pictures) {
  if (!scene) return { shows: 'a picture', stories: [] };
  if (scene.scene !== 'drawn') return { shows: PAGES[scene.scene] ?? 'a page of the site', stories: scene.item ? [scene.item] : [] };
  const photos = (scene.photos ?? [scene.photo]).flatMap((url) => pictures.get(url) ?? []);
  const stories = [...new Set([scene.item, ...photos.map((p) => p.story)].filter(Boolean))];
  const captions = photos.flatMap((p) => p.caption ?? []);
  return { shows: DRAWN[scene.kind] ?? 'a drawn card', stories, ...(captions.length ? { picture: captions.join(' | ') } : {}) };
}

/**
 * `[{ at, until, shows, stories, picture?, words? }]`, in seconds, one for each shot. `stories` are the stories of the
 * piece with their photos. A shot of two strips shows each of them.
 */
export function filmBeats(reel, stories = []) {
  const perBeat = beatSeconds(addTrack(reel.track));
  const pictures = new Map(stories.flatMap((s) => (s.photos ?? []).map((p) => [p.url, { story: s.id, caption: p.caption }])));
  return reel.shots.map((shot) => {
    const words = reel.text.filter(({ at }) => at >= shot.at && at < shot.at + shot.len).map(({ lines }) => lines.join(' ').replaceAll('*', ''));
    const parts = shot.strips ? shot.strips.map((name) => sceneOf(reel.scenes[name], pictures)) : [sceneOf(reel.scenes[shot.scene], pictures)];
    const pictured = parts.flatMap((p) => p.picture ?? []);
    const seen = parts.length === 1 ? parts[0] : { shows: `side by side: ${parts.map((p) => p.shows).join(' | ')}`, stories: [...new Set(parts.flatMap((p) => p.stories))], ...(pictured.length ? { picture: pictured.join(' | ') } : {}) };
    return { at: seconds(shot.at, perBeat), until: seconds(shot.at + shot.len, perBeat), ...seen, ...(words.length ? { words } : {}) };
  });
}
