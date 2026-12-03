// Offline gate: seed content must not hot-link full-size Wikimedia Commons
// originals (HTTP 429 / ERR_BLOCKED_BY_ORB for visitors), nor thumbnail
// widths Wikimedia no longer serves (HTTP 400). No network here — the
// allowlist of originals with no thumbnail width to convert to (250px or
// narrower, non-photos, missing files) is committed at
// scripts/content/wikimedia-known-small.json, with each original's pixel size
// under "sizes", and written by scripts/content/wikimedia-thumbs.mjs --apply.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { badThumbWidth, findCommonsUrls, pickThumbWidth, THUMB_TARGET_WIDTH, thumbUrlForWidth } from './wikimedia-thumbs.mjs';

const FIX =
  `use a /thumb/<x>/<xy>/<File>/${THUMB_TARGET_WIDTH}px-<File> URL taken from the Commons API ` +
  '(node scripts/content/wikimedia-thumbs.mjs --apply, or the imageinfo thumburl at iiurlwidth=1280) — never hand-build it';

/**
 * files: [{ file, text }]; knownSmall: Set<string> (or Map<string, {width, mime}|null>)
 * of allowed original URLs. A Map entry with a recorded size is allowed only
 * while the original has no ladder thumbnail width (250px or narrower, or a non-photo).
 * Returns [{ level: 'error', message }].
 */
export function wikimediaOriginalFindings(files, knownSmall) {
  const findings = [];
  for (const { file, text } of files) {
    for (const parsed of findCommonsUrls(text)) {
      const size = parsed.kind === 'original' ? knownSmall.get?.(parsed.url) : null;
      const target = size ? pickThumbWidth(size.width, size.mime) : null;
      if (target) {
        findings.push({
          level: 'error',
          message: `${file}: Wikimedia original hot-linked (${parsed.url}), ${size.width}px wide — Wikimedia throttles originals; use ${thumbUrlForWidth(parsed.url, target)}`,
        });
      } else if (parsed.kind === 'original' && !knownSmall.has(parsed.url)) {
        findings.push({
          level: 'error',
          message: `${file}: full-size Wikimedia original hot-linked (${parsed.url}) — Wikimedia throttles originals; ${FIX}`,
        });
      } else if (badThumbWidth(parsed)) {
        findings.push({
          level: 'error',
          message: `${file}: Wikimedia thumbnail width ${parsed.width}px is not served (${parsed.url}) — ${FIX}`,
        });
      }
    }
  }
  return findings;
}

export function loadKnownSmall(path) {
  const json = JSON.parse(readFileSync(path, 'utf8'));
  const known = new Map();
  for (const u of [...(json.urls ?? []), ...(json.missing ?? [])]) known.set(u, json.sizes?.[u] ?? null);
  return known;
}

/** Every .mjs/.json under dir, recursively, as { file, text } (file relative to root). */
export function loadSeedFiles(dir, root = dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...loadSeedFiles(p, root));
    else if (/\.(mjs|json)$/.test(entry.name))
      out.push({ file: relative(root, p).split('\\').join('/'), text: readFileSync(p, 'utf8') });
  }
  return out;
}
