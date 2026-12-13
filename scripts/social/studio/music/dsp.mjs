// Signal building blocks for the studio's own music. Everything is computed
// here from oscillators and noise: no samples, no recordings, no model.
export const SR = 48_000;

/** Seeded noise source, so a track renders to the same bytes every time. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const stereo = (seconds) => ({
  l: new Float64Array(Math.ceil(seconds * SR)),
  r: new Float64Array(Math.ceil(seconds * SR)),
});

/** Adds a mono voice `fn(t, i)` to a bus at `at` seconds. `pan` runs -1 to 1, equal power. */
export function play(bus, at, seconds, fn, { gain = 1, pan = 0 } = {}) {
  const start = Math.round(at * SR);
  const count = Math.min(Math.round(seconds * SR), bus.l.length - start);
  const angle = ((pan + 1) * Math.PI) / 4;
  const [gl, gr] = [Math.cos(angle) * gain * Math.SQRT2, Math.sin(angle) * gain * Math.SQRT2];
  for (let i = Math.max(0, -start); i < count; i++) {
    const v = fn(i / SR, i);
    bus.l[start + i] += v * gl;
    bus.r[start + i] += v * gr;
  }
}

/** Band-limited sawtooth step; keep one `phase` per voice. */
export function saw(phase, step) {
  let v = 2 * phase - 1;
  if (phase < step) {
    const x = phase / step;
    v -= x + x - x * x - 1;
  } else if (phase > 1 - step) {
    const x = (phase - 1) / step;
    v -= x * x + x + x + 1;
  }
  return v;
}

/** State-variable filter whose cutoff may move every sample. */
export function filter(type = 'low', q = 0.7) {
  let a = 0;
  let b = 0;
  return (x, cutoff) => {
    const g = Math.tan((Math.PI * Math.min(cutoff, SR * 0.45)) / SR);
    const k = 1 / q;
    const a1 = 1 / (1 + g * (g + k));
    const v3 = x - b;
    const v1 = a1 * a + g * a1 * v3;
    const v2 = b + g * v1;
    a = 2 * v1 - a;
    b = 2 * v2 - b;
    return type === 'low' ? v2 : type === 'band' ? v1 : x - k * v1 - v2;
  };
}

/** Attack, then exponential fall to nothing: the shape of anything struck. */
export const struck = (t, attack, decay) =>
  t < attack ? t / attack : Math.exp(-(t - attack) / decay);
/** Attack, sustain, release: the shape of anything held. */
export const held = (t, length, attack, release) =>
  Math.min(1, t / attack) * (t > length ? Math.max(0, 1 - (t - length) / release) : 1);

export function mix(into, from, gain = 1) {
  for (const side of ['l', 'r'])
    for (let i = 0; i < into[side].length; i++) into[side][i] += from[side][i] * gain;
  return into;
}

export function eachSide(bus, makeFn) {
  for (const side of ['l', 'r']) {
    const fn = makeFn();
    for (let i = 0; i < bus[side].length; i++) bus[side][i] = fn(bus[side][i], i);
  }
  return bus;
}

/** Ducks a bus under each kick, the way dance mixes breathe. */
export function duck(bus, hits, { depth = 0.7, release = 0.22 } = {}) {
  const curve = new Float64Array(bus.l.length).fill(1);
  for (const at of hits) {
    const start = Math.round(at * SR);
    for (let i = 0; i < release * SR && start + i < curve.length; i++) {
      const u = i / (release * SR);
      curve[start + i] = Math.min(curve[start + i], 1 - depth * (1 - u) ** 2);
    }
  }
  return eachSide(bus, () => (x, i) => x * curve[i]);
}

/** Stereo ping-pong echo, darker with every repeat. */
export function echo(bus, seconds, { feedback = 0.42, tone = 2800 } = {}) {
  const n = Math.round(seconds * SR);
  const out = { l: new Float64Array(bus.l.length), r: new Float64Array(bus.r.length) };
  const [fl, fr] = [filter('low'), filter('low')];
  for (let i = n; i < bus.l.length; i++) {
    out.l[i] = fl((bus.l[i - n] + bus.r[i - n]) * 0.5 + out.r[i - n] * feedback, tone);
    out.r[i] = fr(out.l[i - n], tone);
  }
  return out;
}

/** Feedback-delay reverb: eight crossed lines with damping and a slow drift that keeps tails from ringing. */
export function reverb(bus, { seconds = 2, damp = 5200, predelay = 0.018 } = {}) {
  const lengths = [1423, 1637, 1861, 2053, 2251, 2473, 2689, 2903].map((n) => Math.round(n * 1.25));
  const lines = lengths.map((n) => new Float64Array(n + 64));
  const gains = lengths.map((n) => 10 ** ((-3 * n) / (seconds * SR)));
  const damping = lengths.map(() => filter('low', 0.6));
  const cut = [filter('high'), filter('high')];
  const pre = Math.round(predelay * SR);
  const out = { l: new Float64Array(bus.l.length), r: new Float64Array(bus.r.length) };
  const taps = new Float64Array(8);
  for (let i = 0; i < bus.l.length; i++) {
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const size = lines[k].length;
      const drift = 8 * (1 + Math.sin((i / SR) * (0.5 + k * 0.11) * 2 * Math.PI + k));
      const read = i - lengths[k] - drift + size * 1000;
      const whole = Math.floor(read);
      const frac = read - whole;
      taps[k] = lines[k][whole % size] * (1 - frac) + lines[k][(whole + 1) % size] * frac;
      sum += taps[k];
    }
    const [inL, inR] = i >= pre ? [bus.l[i - pre], bus.r[i - pre]] : [0, 0];
    for (let k = 0; k < 8; k++) {
      const back = damping[k]((taps[k] - sum / 4) * gains[k], damp);
      lines[k][i % lines[k].length] = (k % 2 ? inR : inL) + back;
    }
    out.l[i] = cut[0]((taps[0] + taps[2] + taps[4] - taps[6]) * 0.35, 180);
    out.r[i] = cut[1]((taps[1] + taps[3] + taps[5] - taps[7]) * 0.35, 180);
  }
  return out;
}

/** Two-stage K-weighting (BS.1770) at 48 kHz. */
function kWeighted(x) {
  const stages = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  return stages.reduce((input, [b0, b1, b2, a1, a2]) => {
    const out = new Float64Array(input.length);
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < input.length; i++) {
      const y = b0 * input[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, input[i], y1, y];
      out[i] = y;
    }
    return out;
  }, x);
}

/** Integrated loudness in LUFS, with the standard's two gates. */
export function loudness(bus) {
  const [l, r] = [kWeighted(bus.l), kWeighted(bus.r)];
  const size = 0.4 * SR;
  const blocks = [];
  for (let at = 0; at + size <= l.length; at += size / 4) {
    let power = 0;
    for (let i = at; i < at + size; i++) power += l[i] ** 2 + r[i] ** 2;
    blocks.push(power / size);
  }
  const level = (power) => -0.691 + 10 * Math.log10(power || 1e-12);
  const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
  const audible = blocks.filter((p) => level(p) > -70);
  const gate = level(mean(audible)) - 10;
  return level(mean(audible.filter((p) => level(p) > gate)));
}

/** Lookahead limiter: the gain is down before the peak arrives, so nothing clips and nothing crackles. */
export function limit(bus, ceiling) {
  const ahead = Math.round(0.004 * SR);
  const fall = Math.exp(-1 / (0.09 * SR));
  const n = bus.l.length;
  const want = new Float64Array(n);
  for (let i = 0; i < n; i++)
    want[i] = Math.min(1, ceiling / Math.max(1e-9, Math.abs(bus.l[i]), Math.abs(bus.r[i])));
  const queue = [];
  const least = new Float64Array(n);
  for (let i = 0, head = 0; i < n + ahead; i++) {
    if (i < n) {
      while (queue.length > head && want[queue.at(-1)] >= want[i]) queue.pop();
      queue.push(i);
    }
    const at = i - ahead;
    if (at < 0) continue;
    while (queue[head] < at) head++;
    least[at] = want[queue[head]];
  }
  let sum = ahead;
  let gain = 1;
  const window = new Float64Array(ahead).fill(1);
  for (let i = 0; i < n; i++) {
    gain = Math.min(least[i], 1 - (1 - gain) * fall);
    sum += gain - window[i % ahead];
    window[i % ahead] = gain;
    bus.l[i] *= sum / ahead;
    bus.r[i] *= sum / ahead;
  }
  return bus;
}

/** Final polish: rumble out, light glue, then to `lufs` under `ceiling` (sample peak, with headroom for the codec). */
export function master(bus, { lufs = -14, ceiling = 0.82, drive = 1.2 } = {}) {
  eachSide(bus, () => {
    const cut = filter('high');
    return (x) => cut(x, 28);
  });
  for (let pass = 0; pass < 4; pass++) {
    const gain = 10 ** ((lufs - loudness(bus)) / 20);
    eachSide(bus, () => (x) => (pass === 0 ? Math.tanh(x * gain * drive) / drive : x * gain));
    limit(bus, ceiling);
  }
  return bus;
}

export function toWav(bus) {
  const n = bus.l.length;
  const out = Buffer.alloc(44 + n * 4);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + n * 4, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(n * 4, 40);
  const pcm = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(pcm(bus.l[i]), 44 + i * 4);
    out.writeInt16LE(pcm(bus.r[i]), 46 + i * 4);
  }
  return out;
}
