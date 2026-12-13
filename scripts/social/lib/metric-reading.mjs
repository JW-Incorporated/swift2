// One number from a platform, and what it means when there is none. Every
// metric of a post carries one of four states, because a 0, a gap and an error
// look alike once they are stored as a bare number:
//
//   ok           the platform gave a number. 0 is a real 0.
//   not_offered  the platform does not give this number for this kind of post.
//   pending      we asked, the platform answered, and has no number (yet).
//   failed       the read itself went wrong. Says nothing about the post.
//
// Pure, apart from `readInsights`, which asks Graph through the caller's client.

export const OK = 'ok';
export const NOT_OFFERED = 'not_offered';
export const PENDING = 'pending';
export const FAILED = 'failed';

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** A cell from what a platform answered: a number, or anything else for "none there". */
export const cell = (value) => (isNumber(value) ? { state: OK, value } : { state: PENDING });
export const all = (metrics, state) => Object.fromEntries(metrics.map((m) => [m, { state }]));

/** These only ever grow, so a 0 after a higher number is a bad answer, not news. */
const ONLY_GROW = new Set(['reach', 'views']);

/**
 * Puts a new reading over the stored record. A number is replaced only by a
 * number: after a failed, pending or withdrawn read the last good one stays, with
 * `readAt` saying how old it is and `status` saying how the newest read went.
 */
export function mergeReading(previous, cells, at) {
  const out = { values: {}, status: {}, readAt: {} };
  for (const [metric, fresh] of Object.entries(cells)) {
    const old = previous?.[metric];
    const bad = fresh.state === OK && fresh.value === 0 && old > 0 && ONLY_GROW.has(metric);
    const state = bad ? FAILED : fresh.state;
    out.status[metric] = state;
    if (state === OK) {
      out.values[metric] = fresh.value;
      out.readAt[metric] = at;
    } else if (isNumber(old)) {
      out.values[metric] = old;
      out.readAt[metric] = previous.readAt?.[metric] ?? previous.fetchedAt ?? null;
    } else out.values[metric] = null;
  }
  return out;
}

/** Graph's way of saying "this post has no such metric". Any other error, a deleted post included, is a failed read. */
export const isUnknownMetric = (err) => Number(err?.graphCode) === 100 && /metric/i.test(err?.graphDetail ?? '');

const rowValue = (row) => row?.values?.[0]?.value ?? row?.total_value?.value;

/**
 * Reads `metrics` of one post from `/<id>/<edge>`. Graph refuses a whole request
 * for one unknown metric, so on that answer each is asked alone. `refused` is
 * shared between posts of one kind: what was refused once is not asked again in
 * this run. `pick` turns an object value (reactions by type) into a number.
 */
export async function readInsights(graph, id, metrics, { edge = 'insights', refused = new Set(), pick = {} } = {}) {
  const ask = async (names) => {
    const body = await graph.get(`${id}/${edge}`, { metric: names.join(',') });
    const rows = new Map((Array.isArray(body?.data) ? body.data : []).map((row) => [row?.name, rowValue(row)]));
    return Object.fromEntries(names.map((n) => [n, cell((pick[n] ?? ((v) => v))(rows.get(n)))]));
  };
  const cells = all(metrics.filter((m) => refused.has(m)), NOT_OFFERED);
  const open = metrics.filter((m) => !refused.has(m));
  if (!open.length) return cells;
  try {
    return { ...cells, ...(await ask(open)) };
  } catch (err) {
    if (!isUnknownMetric(err)) return { ...cells, ...all(open, FAILED) };
  }
  for (const metric of open) {
    try {
      Object.assign(cells, await ask([metric]));
    } catch (err) {
      if (isUnknownMetric(err)) refused.add(metric);
      cells[metric] = { state: isUnknownMetric(err) ? NOT_OFFERED : FAILED };
    }
  }
  return cells;
}
