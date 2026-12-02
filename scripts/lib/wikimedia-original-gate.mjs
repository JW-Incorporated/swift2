// Offline gate: seed content must not hot-link full-size Wikimedia Commons
// originals (HTTP 429 / ERR_BLOCKED_BY_ORB for visitors), nor thumbnail
// widths Wikimedia no longer serves (HTTP 400). No network here — the
// allowlist of originals that are genuinely <=1280px wide is committed at
// scripts/content/wikimedia-known-small.json and written by
// scripts/content/wikimedia-thumbs.mjs --apply.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { badThumbWidth, findCommonsUrls, THUMB_TARGET_WIDTH } from './wikimedia-thumbs.mjs';

const FIX =
  `use a /thumb/<x>/<xy>/<File>/${THUMB_TARGET_WIDTH}px-<File> URL taken from the Commons API ` +
  '(node scripts/content/wikimedia-thumbs.mjs --apply, or the imageinfo thumburl at iiurlwidth=1280) — never hand-build it';

/**
 * files: [{ file, text }]; knownSmall: Set<string> of allowed original URLs.
 * Returns [{ level: 'error', message }].
 */
export function wikimediaOriginalFindings(files, knownSmall) {
  const findings = [];
  for (const { file, text } of files) {
    for (const parsed of findCommonsUrls(text)) {
      if (parsed.kind === 'original' && !knownSmall.has(parsed.url)) {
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
  return new Set([...(json.urls ?? []), ...(json.missing ?? [])]);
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
