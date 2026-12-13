// Nothing here may hang: every wait has an end, and every outside program is
// killed when its time, or the render's, is up.
import { execFile } from '../lib/video-frames-modea.mjs';

/** Limits in ms. A whole render has run in 4 to 6 minutes; the cap is for a stuck one. */
export const LIMITS = Object.freeze({
  render: 25 * 60_000,
  scene: 5 * 60_000,
  browser: 60_000,
  page: 45_000,
  photo: 12_000,
  /** Every photo on a page: two tries of `photo`, and the pause a host may ask for in between. */
  photos: 50_000,
  font: 30_000,
  ffmpeg: 6 * 60_000,
  probe: 60_000,
});

/** `work`, or an error (`late`, when given) once `ms` have passed. `onLate` should stop the work, since a promise cannot be. */
export async function within(ms, what, work, onLate = () => {}, late = null) {
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(late ?? new Error(`${what} took longer than ${Math.round(ms / 1000)} s`));
      Promise.resolve()
        .then(onLate)
        .catch(() => {});
    }, ms);
  });
  work.catch(() => {});
  try {
    return await Promise.race([work, tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

const pause = (ms) =>
  new Promise((done) => {
    setTimeout(done, ms);
  });

/**
 * `ask()` again after a dropped connection, a 429 or a 5xx, waiting 1, 2, 4 and 8 s, or as long as the
 * server says up to 20 s. Gives back the last answer, or throws the last error, after `tries`.
 */
export async function patiently(ask, wait = pause, tries = 5) {
  for (let [ms, tried] = [1000, 1]; ; ms *= 2, tried++) {
    const last = tried >= tries;
    let asked = 0;
    try {
      const response = await ask();
      if (last || (response.status() !== 429 && response.status() < 500)) return response;
      asked = Number(response.headers()['retry-after']) * 1000 || 0;
    } catch (err) {
      if (last) throw err;
    }
    await wait(Math.min(20_000, Math.max(ms, asked)));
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
