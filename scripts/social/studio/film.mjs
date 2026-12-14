/* global document, window */
// Films one scripted scene to numbered frames plus a scene.json: frame rate,
// size, named moments ("marks") the editor can land on a beat, and what was on
// screen, so the content audit can check exactly the part a reel uses.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LIMITS, within } from './limits.mjs';
import { LoadError, settled } from './loads.mjs';
import { arrivalFault, deadPhoto, photoFault } from './page-check.mjs';
import { STAGE, openStage } from './stage.mjs';
import { ERA_LABELS } from './vocabulary.mjs';

export const frameName = (i) => `f-${String(i).padStart(5, '0')}.png`;
const AUDIT_EVERY = 12;

export const EASE = {
  linear: (u) => u,
  in: (u) => u ** 3,
  out: (u) => 1 - (1 - u) ** 3,
  inOut: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
  sine: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
};

/** The moves a scene script is written with. Each one takes exactly its own seconds of film. */
function createDirector(stage, recorder) {
  const { page } = stage;
  const finger = { x: STAGE.width * 0.7, y: STAGE.height * 0.8, opacity: 0, press: 0 };
  const showFinger = () =>
    page.evaluate((f) => window.studio.finger(f.x, f.y, f.opacity, f.press), finger);
  const over = async (seconds, each) => {
    const frames = Math.max(1, Math.round(seconds * STAGE.fps));
    for (let i = 1; i <= frames; i++) {
      await each(i / frames);
      await recorder.frame();
    }
  };
  const centre = async (target) => {
    const box = Array.isArray(target)
      ? { x: target[0], y: target[1], width: 0, height: 0 }
      : await target.boundingBox();
    if (!box) throw new Error(`nothing on screen to point at: ${target}`);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const director = {
    page,
    mark: (name) => recorder.mark(name),
    /** Notes where something is (fractions of the frame), so a camera move can frame exactly that. */
    spot: async (name, locator) => {
      const box = await locator.boundingBox();
      recorder.spots[name] = {
        x: box.x / STAGE.width,
        y: box.y / STAGE.height,
        w: box.width / STAGE.width,
        h: box.height / STAGE.height,
      };
    },
    hold: (seconds) => over(seconds, () => {}),
    over,
    scroll: (distance, seconds, ease = 'inOut', scroller = null) => {
      let from;
      return over(seconds, async (u) => {
        const read = (el) => (el ?? document.scrollingElement).scrollTop;
        const write = ([top, el]) =>
          (el ?? document.scrollingElement).scrollTo({ top, behavior: 'instant' });
        const handle = scroller ? await scroller.elementHandle() : null;
        from ??= await page.evaluate(read, handle);
        await page.evaluate(write, [from + distance * EASE[ease](u), handle]);
      });
    },
    moveTo: async (target, seconds = 0.3, ease = 'inOut') => {
      const [x, y] = await centre(target);
      const start = { ...finger };
      await over(seconds, async (u) => {
        const k = EASE[ease](u);
        Object.assign(finger, {
          x: start.x + (x - start.x) * k,
          y: start.y + (y - start.y) * k,
          opacity: Math.max(start.opacity, Math.min(1, u * 3)),
        });
        await page.mouse.move(finger.x, finger.y);
        await showFinger();
      });
    },
    press: async (down, seconds = 0.08) => {
      await over(seconds, async (u) => {
        finger.press = down ? u : 1 - u;
        await showFinger();
      });
      await (down ? page.mouse.down() : page.mouse.up());
    },
    tap: async (target, name, seconds = 0.3) => {
      await director.moveTo(target, seconds);
      await director.press(true);
      await director.press(false, 0.05);
      if (name) recorder.mark(name);
    },
    lift: (seconds = 0.2) => {
      const from = finger.opacity;
      return over(seconds, async (u) => {
        finger.opacity = from * (1 - u);
        await showFinger();
      });
    },
    type: async (text, perKey = 0.07) => {
      for (const key of text) {
        await page.keyboard.type(key);
        await director.hold(perKey);
      }
    },
  };
  return director;
}

/** The error for a dead photo. One whose host says it is not there, or not for us, will not come at a second try either. */
export function deadPhotoError(src, { lost, item }) {
  const message = deadPhoto(src, { lost, item });
  return /^it answered 4(?!08|29)/.test(lost.get(src) ?? '')
    ? new Error(message)
    : new LoadError(message);
}

/** Films `scene` into `dir`, or returns the film already there. */
export async function filmScene(
  browser,
  scene,
  { dir, baseUrl, cacheDir, archive, refilm = false, limit = LIMITS.scene },
) {
  const metaFile = path.join(dir, 'scene.json');
  if (!refilm && existsSync(metaFile)) return JSON.parse(await readFile(metaFile, 'utf8'));
  await mkdir(dir, { recursive: true });
  const scale = scene.scale ?? STAGE.scale;
  let stage;
  const marks = {};
  const audit = [];
  let count = 0;
  let clock = 0;
  const recorder = {
    spots: {},
    mark: (name) => {
      marks[name] = count / STAGE.fps;
    },
    async frame() {
      count += 1;
      const next = Math.round((count * 1000) / STAGE.fps);
      const broken = await stage.step(next - clock);
      clock = next;
      if (broken.length) throw deadPhotoError(broken[0], { lost: stage.lost, item: scene.item });
      await stage.shoot(path.join(dir, frameName(count - 1)));
      if (count % AUDIT_EVERY === 1)
        audit.push({
          at: (count - 1) / STAGE.fps,
          ...(await stage.page.evaluate(() => window.studio.onScreen())),
        });
    },
  };
  const shootScene = async () => {
    stage = await openStage(browser, {
      baseUrl,
      cacheDir,
      scale,
      archive,
      sitePath: scene.path,
      css: scene.css,
    });
    if (scene.dateOnly)
      await stage.page.evaluate((names) => window.studio.dateOnly(names), ERA_LABELS);
    await scene.prepare?.(stage.page, stage);
    await settled(stage.page);
    const photo = scene.photo ? await stage.page.evaluate(photoFault, scene.photo) : null;
    if (photo)
      throw photo.src
        ? deadPhotoError(photo.src, { lost: stage.lost, item: scene.item })
        : new Error(photo);
    await stage.freeze();
    await scene.play(createDirector(stage, recorder));
    if (scene.ends) {
      const { era, item } = scene.ends;
      const wanted = item ? { heading: archive.stories.get(item)?.title } : { era };
      const fault = await stage.page.evaluate(arrivalFault, wanted);
      if (fault) throw new Error(fault);
      if (item && scene.dateOnly && !(await stage.page.evaluate(() => window.studio.redated)))
        throw new Error('the era word beside the date was not found, so it may still show');
    }
  };
  try {
    await within(limit, 'filming', shootScene(), () => stage?.close());
  } finally {
    await stage?.close();
  }
  const meta = {
    fps: STAGE.fps,
    frames: count,
    width: STAGE.width * scale,
    height: STAGE.height * scale,
    marks,
    spots: recorder.spots,
    audit,
  };
  await writeFile(metaFile, JSON.stringify(meta));
  return meta;
}
