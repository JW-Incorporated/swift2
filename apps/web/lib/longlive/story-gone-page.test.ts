import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { ERAS } from '@swift2/experience';
import { LEGAL_LINKS } from '@swift2/ui/reader/legal/lib/legal-links';
import { SITE_DISCLAIMER, cssColour, escapeHtml, storyGonePage } from './story-gone-page';

// The page a withdrawn story's address answers with (spec §4.3): one self-contained HTML
// document the request proxy sends itself. `app/story/[slug]/gone.test.tsx` covers the response.

const web = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const page = (story: Parameters<typeof storyGonePage>[0], nonce = 'bm9uY2U=') =>
  storyGonePage(story, nonce);
const HOSTILE = `</style><script>alert(1)</script><img src=x onerror="x"> & 'q'`;

describe('the withdrawn-story page', () => {
  it('says so in the site’s own words, with the day, the reason and the way on', () => {
    const html = page({ on: '2026-12-13', reason: 'It repeated another story.', era: 'red' });
    expect(html.startsWith('<!doctype html>\n<html lang="en">')).toBe(true);
    expect(html).toContain('<title>Story withdrawn — Long Live</title>');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('This story is no longer on Long Live</h1>');
    expect(html).toContain('<time datetime="2026-12-13">December 13, 2026</time>');
    expect(html).toContain('It repeated another story.');
    expect(html).toContain('<a href="/era/red">Every story of the Red era</a>');
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html).toContain('<a class="brand era" href="/">Long Live</a>');
  });

  it('links home when the ledger names no era, or one that does not exist', () => {
    for (const era of [undefined, 'no-such-era', 'constructor']) {
      const html = page({ on: '2026-12-01', reason: 'It was published in error.', era });
      expect(html).toContain('<a href="/">Back to Long Live</a>');
      expect(html).not.toContain('href="/era/');
      expect(html).not.toContain('no-such-era');
    }
  });

  it('carries the footer every page has: the disclaimer and the legal pages', () => {
    const html = page({ on: '2026-12-13', reason: 'x', era: 'red' });
    expect(html).toContain(escapeHtml(SITE_DISCLAIMER));
    for (const link of LEGAL_LINKS)
      expect(html).toContain(`<a href="${link.href}">${link.label}</a>`);
    // The sentence is the shared footer's; this fails if that one is reworded and this is not.
    const footer = readFileSync(
      resolve(web, '../../packages/ui/src/reader/legal/SiteFooter.tsx'),
      'utf8',
    ).replace(/\s+/g, ' ');
    expect(footer).toContain(SITE_DISCLAIMER);
  });

  it('needs nothing but itself and the site’s own font files: no script, no other host', () => {
    for (const era of ERAS) {
      const html = page({ on: '2026-12-13', reason: 'x', era: era.id });
      expect(html, era.id).not.toMatch(/<script|<link|<img|<iframe|javascript:|\son\w+=/i);
      expect(html, era.id).not.toMatch(/https?:\/\//);
      expect(html.match(/<style[\s>]/g), era.id).toHaveLength(1);
      expect(html, era.id).toContain('<style nonce="bm9uY2U=">');
      const fonts = [...html.matchAll(/url\('([^']+)'\)/g)].map((match) => match[1]!);
      expect(fonts.length, era.id).toBeGreaterThan(0);
      for (const url of fonts) {
        expect(url, era.id).toMatch(/^\/fonts\/[a-z-]+\.[0-9a-f]{8}\.woff2$/);
        expect(existsSync(resolve(web, 'public', `.${url}`)), url).toBe(true);
      }
      // The era's own colours reach the page as written: none fell back.
      for (const colour of [era.theme.bg, era.theme.ink, era.theme.inkSoft, era.theme.line])
        expect(html, `${era.id} ${colour}`).toContain(colour);
    }
  });

  it('escapes everything the ledger supplies', () => {
    const html = page({ on: HOSTILE, reason: HOSTILE, era: HOSTILE }, HOSTILE);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('onerror="');
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(html).toContain(
      '&lt;/style&gt;&lt;script&gt;alert(1)&lt;/script&gt;&lt;img src=x onerror=&quot;x&quot;&gt; &amp; &#39;q&#39;',
    );
    // The nonce sits in a quoted attribute and cannot close it.
    expect(html).toMatch(/<style nonce="[^"<>]*">/);
    // A date that is not a date is printed as it came, escaped, never as "Invalid Date".
    expect(html).not.toContain('Invalid Date');
  });

  it('escapeHtml covers the five characters that end text or an attribute', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
    expect(escapeHtml('It rested on a gossip report.')).toBe('It rested on a gossip report.');
  });

  it('lets a plain colour into the stylesheet and nothing else', () => {
    for (const era of ERAS) {
      const { theme } = era;
      for (const colour of [theme.bg, theme.ink, theme.inkSoft, theme.line, theme.accent])
        expect(cssColour(colour, 'no'), `${era.id} ${colour}`).toBe(colour);
      if (theme.accentText) expect(cssColour(theme.accentText, 'no')).toBe(theme.accentText);
    }
    for (const bad of ['red;}</style>', 'url("x")', '#fff}body{', 'a/*', "'", ''])
      expect(cssColour(bad, '#000'), bad).toBe('#000');
  });
});
