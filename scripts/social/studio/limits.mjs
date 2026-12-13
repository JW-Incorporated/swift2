// Nothing here may hang: every wait has an end, and every outside program is
// killed when its time, or the render's, is up.
import { execFile } from '../lib/video-frames-modea.mjs';

/** Limits in ms. A whole render has run in 4 to 6 minutes; the cap is for a stuck one. */
export const LIMITS = Object.freeze({
  render: 25 * 60_000,
  scene: 5 * 60_000,
  browser: 60_000,
  page: 45_000,
  ffmpeg: 6 * 60_000,
  probe: 60_000,
});

/** `work`, or an error once `ms` have passed. `onLate` should stop the work, since a promise cannot be. */
export async function within(ms, what, work, onLate = () => {}) {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what} took longer than ${Math.round(ms / 1000)} s`));
      Promise.resolve()
        .then(onLate)
        .catch(() => {});
    }, ms);
  });
  work.catch(() => {});
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** A clock for the whole render: `left()` is the ms that remain, and throws once there are none. */
export function deadline(ms = LIMITS.render, now = Date.now) {
  const end = now() + ms;
  return {
    left() {
      const left = end - now();
      if (left <= 0) throw new Error(`the render took longer than ${Math.round(ms / 1000)} s`);
      return left;
    },
  };
}

/** Runs ffmpeg or ffprobe inside its own limit and the render's; returns stdout or throws. */
export const toolbox = (clock, exec = execFile) => {
  const run = async (name, args, limit) => {
    const { code, stdout, stderr } = await exec(name, args, {
      timeoutMs: Math.min(limit, clock.left()),
    });
    if (code === 127) throw new Error(`${name} is not installed, or not on PATH`);
    if (code !== 0)
      throw new Error(
        `${name} failed (${code}): ${String(stderr).trim().split('\n').slice(-3).join(' ')}`,
      );
    return stdout;
  };
  return {
    /** Both programs answer, or an error that names the missing one. */
    async ready() {
      for (const name of ['ffmpeg', 'ffprobe']) await run(name, ['-version'], LIMITS.probe);
    },
    ffmpeg: (args) =>
      run('ffmpeg', ['-y', '-nostdin', '-loglevel', 'error', ...args], LIMITS.ffmpeg),
    probe: async (file) =>
      JSON.parse(
        await run(
          'ffprobe',
          ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file],
          LIMITS.probe,
        ),
      ),
  };
};
