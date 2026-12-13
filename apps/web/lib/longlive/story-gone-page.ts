import type { EraFont } from '@swift2/experience';
import { CURRENT_ERA_ID, ERAS, getEra } from '@swift2/experience/eras';
import { formatFullDate } from '@swift2/experience/format';
import fontManifest from '@swift2/ui/fonts/fonts.manifest.json';
import { LEGAL_LINKS } from '@swift2/ui/reader/legal/lib/legal-links';
import { eraPath, eraPhrase } from './findable-paths';

// What a withdrawn story's address answers with (docs/specs/2026-12-12-findable-pages.md
// §4.3): one complete HTML document, built here as a string and sent by the request proxy
// itself with a 410. It is not a route: when the proxy rewrote to the story route with a
// 410, Vercel answered with its own error page ("GONE") and never rendered ours
// (docs/decisions.md 2026-12-13). So nothing here depends on the router, React or a
// stylesheet the build produced. No script.
// Every value that is not a literal in this file goes through `escapeHtml` or `cssColour`.

/** A ledger `gone` entry, as `story-ledger.generated.ts` carries it. */
export interface WithdrawnStory {
  on: string;
  reason: string;
  era?: string;
}

/** What the response carries besides the page; the proxy adds the security headers every page gets. */
export const STORY_GONE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Robots-Tag': 'noindex',
  // The page holds this request's style nonce: never one to keep.
  'Cache-Control': 'private, no-cache, no-store, max-age=0, must-revalidate',
} as const;

/** The site footer's own sentence (packages/ui SiteFooter.tsx); `story-gone-page.test.ts` holds the two together. */
export const SITE_DISCLAIMER =
  'An independent, fan-made journey through the eras. Not affiliated with, endorsed by, or connected to Taylor Swift or her representatives. All narratives are widely-discussed fan interpretations, not confirmed fact.';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text or an attribute value, safe between tags and inside a quoted attribute. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char]!);
}

/** A theme colour, written inside `<style>`: anything but a plain colour value is refused. */
export function cssColour(value: string, fallback: string): string {
  return /^[#\w(),.%\s-]+$/.test(value) ? value : fallback;
}

type FontFile = keyof typeof fontManifest.files;
const FONTS: Record<EraFont, { family: string; file: FontFile; weight: string; stack: string }> = {
  serif: {
    family: 'Playfair Display',
    file: 'playfair-display',
    weight: '400 900',
    stack: 'ui-serif, Georgia, serif',
  },
  sans: {
    family: 'Inter',
    file: 'inter',
    weight: '100 900',
    stack: 'ui-sans-serif, system-ui, sans-serif',
  },
  mono: {
    family: 'Special Elite',
    file: 'special-elite',
    weight: '400',
    stack: 'ui-monospace, monospace',
  },
  script: {
    family: 'Dancing Script',
    file: 'dancing-script',
    weight: '400 700',
    stack: 'cursive',
  },
};

/** The site's own font file (packages/ui/fonts), by the hash the font build gave it. */
function fontFace({ family, file, weight }: (typeof FONTS)[EraFont]): string {
  const url = `/fonts/${file}.${fontManifest.files[file].hash}.woff2`;
  return `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url('${url}') format('woff2')}`;
}

/** The same measures as the findable pages (components/findable): header bar, one column, footer. */
function styles(eraId: string | undefined): string {
  const theme = (ERAS.find((era) => era.id === eraId) ?? getEra(CURRENT_ERA_ID)).theme;
  const heading = FONTS[theme.font];
  const faces = theme.font === 'sans' ? [FONTS.sans] : [FONTS.sans, heading];
  return `${faces.map(fontFace).join('')}
:root{--bg:${cssColour(theme.bg, '#0b0b0f')};--ink:${cssColour(theme.ink, '#f3efe6')};--soft:${cssColour(theme.inkSoft, '#a3a1ad')};--line:${cssColour(theme.line, '#2c2c38')};--accent:${cssColour(theme.accent, '#cba24d')};--accent-text:${cssColour(theme.accentText ?? theme.accent, '#cba24d')}}
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font-family:'Inter',ui-sans-serif,system-ui,sans-serif;line-height:1.5;-webkit-font-smoothing:antialiased}
a{color:inherit}
a:focus-visible{outline:2px solid var(--ink);outline-offset:2px;border-radius:2px}
.era{font-family:'${heading.family}',${heading.stack};font-weight:600;letter-spacing:-.025em}
.skip{position:absolute;left:-999rem}
.skip:focus{left:.75rem;top:.75rem;z-index:1;padding:.5rem 1rem;border-radius:.375rem;background:var(--ink);color:var(--bg);font-size:.875rem;font-weight:500}
header{border-bottom:1px solid var(--line)}
.bar{max-width:64rem;margin:0 auto;padding:.75rem 1rem;display:flex;align-items:center;justify-content:space-between;gap:1rem}
.brand{font-size:1.125rem;text-decoration:none}
.bar nav a{display:inline-block;padding:.5rem 0;font-size:.875rem;color:var(--soft);text-decoration:none}
.bar nav a:hover,footer nav a:hover{color:var(--ink)}
main{flex:1;width:100%;max-width:42rem;margin:0 auto;padding:4rem 1.25rem}
main:focus{outline:none}
.eyebrow{margin:0;font-size:.75rem;font-weight:600;letter-spacing:.2em;text-transform:uppercase;color:var(--accent-text)}
h1{margin:.75rem 0 0;font-size:2.25rem;line-height:1.25;text-wrap:balance}
.lede{margin:1.5rem 0 0;font-size:1.125rem;line-height:1.625}
.next{margin:2rem 0 0}
.next a{display:inline-block;padding:.25rem 0;text-decoration-color:var(--line);text-underline-offset:4px}
.next a:hover{text-decoration-color:var(--accent)}
footer{border-top:1px solid var(--line);padding:2.5rem 1.25rem;text-align:center}
footer .era{margin:0;font-size:1.125rem}
footer .note{max-width:28rem;margin:.5rem auto 0;font-size:.75rem;line-height:1.625;color:var(--soft)}
footer nav{margin-top:1.25rem;display:flex;flex-wrap:wrap;justify-content:center;gap:.5rem 1.25rem;font-size:.75rem}
footer nav a{color:var(--soft);text-underline-offset:4px}
@media (min-width:640px){main{padding-top:6rem;padding-bottom:6rem}h1{font-size:3rem}}
@media (min-width:768px){.brand{font-size:1.25rem}}`;
}

/** The whole page. `nonce` is this response's style nonce, the one its Content-Security-Policy names. */
export function storyGonePage(story: WithdrawnStory, nonce: string): string {
  const era = ERAS.find((candidate) => candidate.id === story.era);
  const bg = cssColour((era ?? getEra(CURRENT_ERA_ID)).theme.bg, '#0b0b0f');
  const next = era
    ? `<a href="${escapeHtml(eraPath(era.id))}">Every story of the ${escapeHtml(eraPhrase(era))}</a>`
    : '<a href="/">Back to Long Live</a>';
  const legal = LEGAL_LINKS.map(
    (link) => `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, follow">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="${escapeHtml(bg)}">
<title>Story withdrawn — Long Live</title>
<style nonce="${escapeHtml(nonce)}">${styles(story.era)}</style>
</head>
<body>
<a class="skip" href="#main-content">Skip to content</a>
<header><div class="bar"><a class="brand era" href="/">Long Live</a><nav aria-label="Site"><a href="/">The time machine</a></nav></div></header>
<main id="main-content" tabindex="-1">
<p class="eyebrow">Withdrawn</p>
<h1 class="era">This story is no longer on Long Live</h1>
<p class="lede">We took it down on <time datetime="${escapeHtml(story.on)}">${escapeHtml(formatFullDate(story.on))}</time>. ${escapeHtml(story.reason)}</p>
<p class="next">${next}</p>
</main>
<footer>
<p class="era">Long Live</p>
<p class="note">${escapeHtml(SITE_DISCLAIMER)}</p>
<nav aria-label="Legal">${legal}</nav>
</footer>
</body>
</html>
`;
}
