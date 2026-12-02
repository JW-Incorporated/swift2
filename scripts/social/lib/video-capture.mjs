// I/O half of the site-video renderer (issue #7318 slice 2): step the item's
// sheet through the scroll timeline one screenshot per frame, then ffmpeg and
// ffprobe. Frame-stepping (not a live screen recording) makes every render
// exactly 30 fps with no dropped or half-painted frames, whatever the runner's
// speed. Nothing here clicks: a YouTube facade on the sheet is never played.
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { VIDEO_BOUNDS } from './video-library.mjs';
import { OUTPUT_SIZE, POSTER_SIZE, scrollPlan } from './video-render.mjs';

const run = promisify(execFile);
const tool = (name, args, options = {}) => run(name, args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...options });
export const frameFile = (dir, i) => path.join(dir, `f-${String(i).padStart(5, '0')}.png`);

/**
 * Captures the open item sheet into `framesDir`. Returns `{ title, frames, plan }`.
 * `page` comes from capture-screens.mjs's openSitePage with the item target,
 * so the sheet (`role="dialog"`, its own scroll container) is already visible.
 */
export async function captureItemFrames(page, framesDir) {
  const sheet = page.getByRole('dialog').first();
  const title = (await sheet.locator('h1').first().innerText()).trim();
  // The lead image must have painted real pixels; a sheet with none is not a video worth posting.
  await sheet.locator('img').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {
    throw new Error('the item sheet has no lead image');
  });
  const loaded = () => sheet.evaluate((el) => {
    const imgs = [...el.querySelectorAll('img')];
    return imgs[0].naturalWidth > 0 && imgs.every((img) => img.complete);
  });
  const settle = async () => {
    for (let waited = 0; !(await loaded()); waited += 250) {
      if (waited >= 20_000) throw new Error('images on the item sheet were still loading after 20 s');
      await page.waitForTimeout(250);
    }
  };
  const scrollTo = (top) => sheet.evaluate((el, y) => el.scrollTo({ top: y, behavior: 'instant' }), top);

  const { maxScroll, viewportHeight } = await sheet.evaluate((el) => ({ maxScroll: el.scrollHeight - el.clientHeight, viewportHeight: el.clientHeight }));
  // Walk two screens once first so lazy images are in, and their final sizes known, before the plan is made.
  for (let y = 0; y <= Math.min(maxScroll, viewportHeight * 2); y += viewportHeight / 2) {
    await scrollTo(y);
    await page.waitForTimeout(150);
  }
  await settle();
  await scrollTo(0);
  await page.waitForTimeout(500);
  // Pictures the plan may count: at least half the sheet wide and 80px tall (no avatars or icons), top to bottom.
  const pictures = await sheet.evaluate((el) => {
    const box = el.getBoundingClientRect();
    return [...el.querySelectorAll('img')]
      .map((img) => img.getBoundingClientRect())
      .filter((r) => r.width >= box.width / 2 && r.height >= 80)
      .map((r) => ({ top: r.top - box.top + el.scrollTop, bottom: r.bottom - box.top + el.scrollTop }))
      .sort((a, b) => a.top - b.top);
  });
  const plan = scrollPlan({ maxScroll, viewportHeight, pictures });
  // Content only: at a grid of points the topmost thing must belong to the sheet, and no control may show.
  const chrome = () => sheet.evaluate((el) => {
    const doc = el.ownerDocument;
    const view = doc.defaultView;
    const over = [];
    for (let x = 0.1; x < 1; x += 0.2) {
      for (let y = 0.05; y < 1; y += 0.1) {
        const hit = doc.elementFromPoint(view.innerWidth * x, view.innerHeight * y);
        if (hit && !el.contains(hit)) over.push(`${hit.tagName.toLowerCase()}.${String(hit.className).split(' ')[0]}`);
      }
    }
    const visible = (node) => node.getClientRects().length > 0 && view.getComputedStyle(node).visibility !== 'hidden';
    const controls = [...el.querySelectorAll('button[aria-label="Close"], button[aria-label="Go to home"]')].filter(visible).map((b) => b.getAttribute('aria-label'));
    const pinned = [...el.querySelectorAll('*')].filter((node) => ['fixed', 'sticky'].includes(view.getComputedStyle(node).position) && visible(node)).map((node) => node.tagName.toLowerCase());
    return [...new Set([...over, ...controls, ...pinned])];
  });
  const assertContentOnly = async (where) => {
    const found = await chrome();
    if (found.length) throw new Error(`site chrome is still in the ${where} frame: ${found.join(', ')}`);
  };

  let last = null;
  for (const [i, top] of plan.positions.entries()) {
    if (last === null || top !== plan.positions[i - 1]) {
      await scrollTo(top);
      if (i === 0) await assertContentOnly('opening');
      last = await page.screenshot({ type: 'png', fullPage: false });
    }
    await writeFile(frameFile(framesDir, i), last);
  }
  await assertContentOnly('final');
  return { title, frames: plan.positions.length, plan };
}

/** Encodes the frame sequence to a silent H.264 mp4 at `crf`. */
export async function encodeFrames(framesDir, outFile, crf) {
  const { width, height } = OUTPUT_SIZE;
  await tool('ffmpeg', [
    '-y', '-loglevel', 'error', '-framerate', String(VIDEO_BOUNDS.fps), '-i', path.join(framesDir, 'f-%05d.png'),
    '-vf', `scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709,setsar=1,format=${VIDEO_BOUNDS.pixelFormat}`,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', String(crf),
    // Instagram wants no edit list: without B-frames there is no start offset to
    // describe, so the muxer can be told to write none. Closed 2 s GOPs.
    '-bf', '0', '-g', String(VIDEO_BOUNDS.fps * 2), '-r', String(VIDEO_BOUNDS.fps),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-an', '-map_metadata', '-1', '-movflags', '+faststart', '-use_editlist', '0', outFile,
  ]);
}

export async function probeFile(file) {
  const { stdout } = await tool('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
  return JSON.parse(stdout);
}

/** The poster: the settled first frame, cropped from the top to 4:5 and written as a JPEG. */
export async function writePoster(frame, outFile) {
  const { width, height } = POSTER_SIZE;
  await tool('ffmpeg', ['-y', '-loglevel', 'error', '-i', frame, '-vf', `crop=iw:iw*${height}/${width}:0:0,scale=${width}:${height}:flags=lanczos`, '-frames:v', '1', '-q:v', '3', outFile]);
}

/** A 36x64 grey thumbnail of an image, for the blank-frame check. */
export async function graySample(file) {
  const { stdout } = await tool('ffmpeg', ['-loglevel', 'error', '-i', file, '-vf', 'scale=36:64,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer' });
  return stdout;
}
