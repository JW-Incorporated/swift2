import { triggerImageShare, type ImageShareResult } from '@swift2/ui/reader/lib/share-action';
import { CANONICAL_ORIGIN } from '@/lib/canonical-origin';
import { SKY_PATH, dayName, dayReach, type SkyData, type SkyLayer } from '@/lib/longlive/sky-data';
import { drawScene, type Scene } from './sky-draw';
import { GOLD, INK, NIGHT, rgba } from './sky-paint';

// "Save this sky" (docs/specs/2026-12-23-the-sky.md): the view on the canvas as a 1080 by 1350
// picture a fan can post. Colour and type only: no photograph, no lyric, and it says fan-made.

const WIDTH = 540;
const HEIGHT = 675;
/** The picture is drawn at twice its layout size: 1080 by 1350. */
const DENSITY = 2;
export const SKY_WATERMARK = 'Fan-made · longlivets.com/sky';

export interface SkyCaption {
  title: string;
  line: string;
}

/** Said under a picture that draws fan theories, so a dashed line is never read as a fact. */
const THEORY_KEY = 'dashed = fan theory';

/**
 * What the saved picture says under the galaxy, for the layer that is on. `day` is what "your
 * day" found: how many stories, and how many days either side of the day it had to take in.
 */
export function skyCaption(
  data: SkyData,
  layer: SkyLayer,
  day: { stars: number; window: number } = { stars: 0, window: 0 },
): SkyCaption {
  const whole = `${data.stars.length} stories · ${data.eras.length} eras · one galaxy`;
  if (layer.kind === 'day') {
    const name = dayName(layer.month, layer.day);
    return {
      title: `The sky on ${name}`,
      line:
        day.window === 0
          ? `${day.stars} ${day.stars === 1 ? 'story' : 'stories'} from Taylor Swift’s career, across the years`
          : `${day.stars} ${day.stars === 1 ? 'story' : 'stories'} ${dayReach(day.window)} ${name}, across the years`,
    };
  }
  if (layer.kind === 'thread') {
    const thread = data.threads.find((t) => t.id === layer.id);
    if (thread)
      return {
        title: thread.title,
        line: `${thread.stars.length} stories, joined oldest to newest`,
      };
  }
  if (layer.kind === 'decode') {
    const line = `${data.clues.length} clues, each joined to its payoff`;
    const theories = data.clues.some((clue) => !clue.confirmed);
    return { title: 'The Decode', line: theories ? `${line} · ${THEORY_KEY}` : line };
  }
  if (layer.kind === 'eggs') {
    const line = `${data.eggs.length} Easter eggs, joined`;
    const theories = data.eggs.some((egg) => !egg.confirmed);
    return { title: 'The Clue Web', line: theories ? `${line} · ${THEORY_KEY}` : line };
  }
  if (layer.kind === 'strings')
    return {
      title: 'Invisible strings',
      line: `${data.links.length / 2} strings between ${data.stars.length} stories`,
    };
  return { title: 'Every story is a star', line: `Taylor Swift’s career: ${whole}` };
}

function paint(scene: Scene, caption: SkyCaption): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * DENSITY;
  canvas.height = HEIGHT * DENSITY;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(DENSITY, DENSITY);
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // The same middle and the same stretch of sky as on screen, in a square.
  const shown = Math.min(scene.size.w, scene.size.h);
  drawScene(ctx, {
    ...scene,
    size: { w: WIDTH, h: WIDTH },
    view: { ...scene.view, k: (scene.view.k * WIDTH) / shown },
    hover: -1,
    time: 0,
    grow: 1,
  });
  const fade = ctx.createLinearGradient(0, WIDTH - 70, 0, WIDTH);
  fade.addColorStop(0, rgba(NIGHT, 0));
  fade.addColorStop(1, NIGHT);
  ctx.fillStyle = fade;
  ctx.fillRect(0, WIDTH - 70, WIDTH, 70);
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, WIDTH, WIDTH, HEIGHT - WIDTH);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  let px = 34;
  do {
    ctx.font = `600 ${px}px ${scene.headingFont}`;
    px -= 2;
  } while (ctx.measureText(caption.title).width > WIDTH - 48 && px > 16);
  ctx.fillText(caption.title, WIDTH / 2, WIDTH + 46);
  ctx.font = `400 14px ${scene.bodyFont}`;
  ctx.fillStyle = rgba(INK, 0.72);
  ctx.fillText(caption.line, WIDTH / 2, WIDTH + 74);
  ctx.font = `600 12px ${scene.bodyFont}`;
  ctx.fillStyle = GOLD;
  ctx.fillText(SKY_WATERMARK.toUpperCase(), WIDTH / 2, HEIGHT - 20);
  return canvas;
}

/** Draws the picture and hands it to the share sheet, or saves it where there is none. */
export function saveSkyPicture(scene: Scene, caption: SkyCaption): Promise<ImageShareResult> {
  // Made without an `await`: iOS Safari only opens the share sheet while the tap is still fresh.
  const bytes = atob(paint(scene, caption).toDataURL('image/png').split(',')[1] ?? '');
  const buffer = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buffer[i] = bytes.charCodeAt(i);
  const file = new File([buffer], 'long-live-sky.png', { type: 'image/png' });
  return triggerImageShare(
    file,
    {
      title: caption.title,
      text: `${caption.title}. ${caption.line}. ${CANONICAL_ORIGIN}${SKY_PATH}`,
    },
    {
      // A desktop has a share sheet for files too, but a saved file is what is wanted there.
      canShareFiles: (data) =>
        matchMedia('(pointer: coarse)').matches && navigator.canShare?.(data) === true,
      share: navigator.share ? (data) => navigator.share(data) : undefined,
      download(saved) {
        const url = URL.createObjectURL(saved);
        const link = document.createElement('a');
        link.href = url;
        link.download = saved.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
    },
  );
}
