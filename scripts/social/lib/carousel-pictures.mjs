// The pictures of a carousel, read from the store and proven to be the approved ones.
import { mediaUrlFor } from './queue.mjs';
import { sha256 } from './reel-store.mjs';

export const changed = (message) => Object.assign(new Error(message), { code: 'CHANGED' });

/** Throws CHANGED when `pictures` are not the approved ones. */
export function assertApproved(item, pictures) {
  for (const [i, { sha256: hash, bytes }] of item.slides.entries()) {
    if (pictures[i]?.length !== bytes || sha256(pictures[i]) !== hash) throw changed(`slide ${i + 1} is not the approved picture`);
  }
  return pictures;
}

/** Every slide from the very address Meta will read, proven to be the approved one. `ref`: a draft's pictures are not on main yet. */
export async function downloadSlides(item, { ref = 'main' } = {}) {
  const read = () => Promise.all(item.media.map(async (media) => {
    const res = await fetch(mediaUrlFor(media).replace('/main/', `/${ref}/`), { signal: globalThis.AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`${media} could not be downloaded (HTTP ${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }));
  // A cut-off answer also looks like another file, and CHANGED is final: look twice.
  return assertApproved(item, await read().then((p) => assertApproved(item, p)).catch((err) => (err.code === 'CHANGED' ? read() : Promise.reject(err))));
}
