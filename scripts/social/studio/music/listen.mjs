// Listening by numbers: what an ear would complain about, measured. Loudness,
// clipping, spectral balance, energy per bar, stereo width, and whether the
// loud moments land on the grid the editor cuts to.
import { SR, filter, loudness } from './dsp.mjs';

const BANDS = {
  sub: [20, 60],
  bass: [60, 200],
  lowMid: [200, 600],
  mid: [600, 2500],
  presence: [2500, 7000],
  air: [7000, 18000],
};
const db = (power) => 10 * Math.log10(power || 1e-12);
const meanSquare = (x, from = 0, to = x.length) => {
  let sum = 0;
  for (let i = from; i < to; i++) sum += x[i] ** 2;
  return sum / Math.max(1, to - from);
};

const between = (x, [low, high]) => {
  const stages = [filter('high'), filter('high'), filter('low'), filter('low')];
  return Float64Array.from(x, (v) =>
    stages[3](stages[2](stages[1](stages[0](v, low), low), high), high),
  );
};

/** Report for a rendered track. `beat` is seconds per beat. */
export function listen({ bus, seconds, beat }) {
  const mid = Float64Array.from(bus.l, (v, i) => (v + bus.r[i]) / 2);
  const side = Float64Array.from(bus.l, (v, i) => (v - bus.r[i]) / 2);
  const total = meanSquare(mid);
  let peak = 0;
  let clipped = 0;
  for (const x of [bus.l, bus.r])
    for (const v of x) {
      peak = Math.max(peak, Math.abs(v));
      if (Math.abs(v) >= 0.999) clipped += 1;
    }
  const bars = Array.from({ length: Math.round(seconds / beat / 4) }, (_, b) =>
    Math.round(
      db(meanSquare(mid, Math.round(b * 4 * beat * SR), Math.round((b + 1) * 4 * beat * SR))),
    ),
  );
  const hop = Math.round(0.01 * SR);
  const envelope = Array.from({ length: Math.floor(mid.length / hop) }, (_, i) =>
    Math.sqrt(meanSquare(mid, i * hop, (i + 1) * hop)),
  );
  const rise = envelope.map((v, i) => Math.max(0, v - (envelope[i - 1] ?? 0)));
  const floor = [...rise].sort((a, b) => a - b)[Math.floor(rise.length * 0.97)];
  const onsets = rise.flatMap((v, i) =>
    v > floor && v >= (rise[i - 1] ?? 0) && v >= (rise[i + 1] ?? 0) ? [(i * hop) / SR] : [],
  );
  const offGrid = onsets.map((t) => {
    const s = (t / beat) * 4;
    return (Math.abs(s - Math.round(s)) / 4) * beat;
  });
  return {
    lufs: Number(loudness(bus).toFixed(1)),
    peakDb: Number((20 * Math.log10(peak)).toFixed(1)),
    clipped,
    crestDb: Number((20 * Math.log10(peak) - db(total)).toFixed(1)),
    balance: Object.fromEntries(
      Object.entries(BANDS).map(([name, range]) => [
        name,
        Math.round(db(meanSquare(between(mid, range))) - db(total)),
      ]),
    ),
    bars,
    width: Number(Math.sqrt(meanSquare(side) / total).toFixed(2)),
    onsets: onsets.length,
    medianOffGridMs: Math.round(
      (offGrid.sort((a, b) => a - b)[Math.floor(offGrid.length / 2)] ?? 0) * 1000,
    ),
  };
}

/** What is wrong with a track, in words; `[]` when it is fit to publish. */
export function faults(report) {
  const found = [];
  if (report.clipped) found.push(`${report.clipped} clipped samples`);
  if (report.lufs < -16 || report.lufs > -12.5)
    found.push(`loudness ${report.lufs} LUFS, wanted about -14`);
  if (report.peakDb > -1) found.push(`peak ${report.peakDb} dB leaves no headroom for AAC`);
  if (report.crestDb < 7) found.push(`crest ${report.crestDb} dB: crushed flat`);
  if (report.balance.mid < -22)
    found.push('hollow: hardly any midrange, it will vanish on a phone speaker');
  if (report.balance.presence < -32) found.push('dull: nothing above 2.5 kHz');
  if (report.balance.air > -10) found.push('harsh: too much hiss');
  if (Math.max(...report.bars) - Math.min(...report.bars) < 2)
    found.push('no shape: every bar is equally loud');
  if (report.medianOffGridMs > 25) found.push(`hits sit ${report.medianOffGridMs} ms off the grid`);
  return found;
}
