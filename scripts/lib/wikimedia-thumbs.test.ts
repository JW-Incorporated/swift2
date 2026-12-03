import { describe, expect, it } from 'vitest';
import { wikimediaOriginalFindings } from './wikimedia-original-gate.mjs';
import {
  apiUrlForTitles,
  applyReplacements,
  batch,
  canonicalCommonsUrl,
  findCommonsUrls,
  indexApiResponse,
  normalizeTitle,
  parseCommonsUrl,
  pickThumbWidth,
  planUrl,
  THUMB_WIDTH_LADDER,
  titleFromSegment,
} from './wikimedia-thumbs.mjs';

const BASE = 'https://upload.wikimedia.org/wikipedia/commons';
const ORIG = `${BASE}/6/6d/Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg`;
const THUMB = `${BASE}/thumb/6/6d/Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg/1280px-Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg`;

describe('parseCommonsUrl / findCommonsUrls', () => {
  it('classifies originals, thumbs, page-prefixed thumbs and query-bearing originals', () => {
    expect(parseCommonsUrl(ORIG)).toMatchObject({ kind: 'original' });
    expect(parseCommonsUrl(THUMB)).toMatchObject({ kind: 'thumb', width: 1280 });
    expect(
      parseCommonsUrl(`${BASE}/thumb/f/ff/X.tif/lossy-page1-250px-X.tif.jpg`),
    ).toMatchObject({ kind: 'thumb', width: 250, fileSegment: 'X.tif' });
    expect(parseCommonsUrl(`${ORIG}?utm_source=commons.wikimedia.org`)).toMatchObject({ kind: 'original' });
    expect(parseCommonsUrl('https://example.com/a.jpg')).toBeNull();
  });

  it('finds every URL in single-quoted, double-quoted and template text', () => {
    const text = `a: '${ORIG}', b: "${THUMB}", c: \`${ORIG}\``;
    expect(findCommonsUrls(text).map((u) => u.kind)).toEqual(['original', 'thumb', 'original']);
  });
});

describe('titles', () => {
  it('round-trips awkward names', () => {
    const seg = 'Swift%2C_Taylor_%282007%29_%2B_caf%C3%A9_%26_Co.jpg';
    expect(titleFromSegment(seg)).toBe('Swift, Taylor (2007) + café & Co.jpg');
    const url = apiUrlForTitles([titleFromSegment(seg)]);
    const titles = new URL(url).searchParams.get('titles');
    expect(titles).toBe('File:Swift, Taylor (2007) + café & Co.jpg');
    expect(url).toContain('iiurlwidth=1280');
  });

  it('normalizes like the API and batches by 50', () => {
    expect(normalizeTitle('swift_taylor.jpg')).toBe('Swift taylor.jpg');
    expect(batch(Array.from({ length: 101 }, (_, i) => i), 50).map((b) => b.length)).toEqual([50, 50, 1]);
  });
});

describe('indexApiResponse / planUrl', () => {
  const json = {
    query: {
      normalized: [{ from: 'File:lower case.jpg', to: 'File:Lower case.jpg' }],
      pages: {
        1: { title: 'File:Lower case.jpg', imageinfo: [{ url: ORIG, thumburl: 'https://thumb.wikimedia.org/x/thumb/a.jpg/1280px-a.jpg?utm_source=x', width: 4000, height: 3000, mime: 'image/jpeg' }] },
        '-1': { title: 'File:Gone.jpg', missing: '' },
      },
    },
  };
  const idx = indexApiResponse(json, ['lower case.jpg', 'Gone.jpg']);

  it('maps normalized titles and missing files', () => {
    expect(idx.get('lower case.jpg')?.width).toBe(4000);
    expect(idx.get('Gone.jpg')).toBeNull();
  });

  it('replaces wide originals with a canonical upload-host thumb', () => {
    const plan = planUrl(parseCommonsUrl(ORIG), idx.get('lower case.jpg'));
    expect(plan).toEqual({ action: 'replace', to: 'https://upload.wikimedia.org/x/thumb/a.jpg/1280px-a.jpg' });
  });

  it('converts mid-size originals to a ladder thumb, keeps tiny ones, standard thumbs, and reports missing', () => {
    const mid = { url: ORIG, thumburl: ORIG, width: 800, height: 600, mime: 'image/jpeg' };
    expect(planUrl(parseCommonsUrl(ORIG), mid)).toEqual({
      action: 'replace',
      to: `${BASE}/thumb/6/6d/Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg/500px-Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg`,
    });
    expect(planUrl(parseCommonsUrl(ORIG), { ...mid, width: 200 })).toEqual({ action: 'known-small', to: ORIG });
    expect(planUrl(parseCommonsUrl(THUMB), { ...mid, width: 4000 })).toEqual({ action: 'keep' });
    expect(planUrl(parseCommonsUrl(ORIG), null)).toEqual({ action: 'missing' });
  });

  it('swaps a thumb wider than its source for a ladder thumb, and a non-standard width for 1280', () => {
    const t500 = parseCommonsUrl(`${BASE}/thumb/6/6d/F.jpg/500px-F.jpg`);
    expect(planUrl(t500, { url: `${BASE}/6/6d/F.jpg`, width: 300, mime: 'image/jpeg' })).toEqual({
      action: 'replace',
      to: `${BASE}/thumb/6/6d/F.jpg/250px-F.jpg`,
    });
    expect(planUrl(t500, { url: `${BASE}/6/6d/F.jpg`, width: 200, mime: 'image/jpeg' })).toEqual({
      action: 'known-small',
      to: `${BASE}/6/6d/F.jpg`,
    });
    const t777 = parseCommonsUrl(`${BASE}/thumb/6/6d/F.jpg/777px-F.jpg`);
    const wide = { url: `${BASE}/6/6d/F.jpg`, thumburl: `${BASE}/thumb/6/6d/F.jpg/1280px-F.jpg`, width: 3000, mime: 'image/jpeg' };
    expect(planUrl(t777, wide)).toEqual({ action: 'replace', to: `${BASE}/thumb/6/6d/F.jpg/1280px-F.jpg` });
  });

  it('canonicalCommonsUrl drops tracking params and the thumb host', () => {
    expect(canonicalCommonsUrl('https://thumb.wikimedia.org/a/b.jpg?utm_source=c')).toBe('https://upload.wikimedia.org/a/b.jpg');
  });
});

describe('pickThumbWidth', () => {
  it('walks the ladder at every boundary', () => {
    const jpg = 'image/jpeg';
    const cases: Array<[number, number | null]> = [
      [4000, 1280], [1281, 1280], [1280, 960], [961, 960], [960, 500], [501, 500], [500, 330],
      [331, 330], [330, 250], [251, 250], [250, null], [100, null],
    ];
    for (const [w, want] of cases) expect(pickThumbWidth(w, jpg)).toBe(want);
    expect(THUMB_WIDTH_LADDER).toEqual([1920, 1280, 960, 500, 330, 250]);
  });

  it('leaves non-photos alone at or under 1280px', () => {
    expect(pickThumbWidth(800, 'image/svg+xml')).toBeNull();
    expect(pickThumbWidth(800, 'image/tiff')).toBeNull();
    expect(pickThumbWidth(800, undefined)).toBeNull();
  });
});

describe('applyReplacements', () => {
  it('swaps whole URLs only and leaves everything else byte-identical', () => {
    const text = `x: '${ORIG}',\r\n  y: '${ORIG}-other',\n`;
    const out = applyReplacements(text, new Map([[ORIG, THUMB]]));
    expect(out).toBe(`x: '${THUMB}',\r\n  y: '${ORIG}-other',\n`);
  });
});

describe('wikimediaOriginalFindings gate', () => {
  const files = [{ file: 'content/a.mjs', text: `u: '${ORIG}'` }];

  it('fails a new original with an actionable message', () => {
    const f = wikimediaOriginalFindings(files, new Set());
    expect(f).toHaveLength(1);
    expect(f[0].level).toBe('error');
    expect(f[0].message).toContain('1280px-');
    expect(f[0].message).toContain('content/a.mjs');
  });

  it('reports an allowlisted 600px original with the thumbnail to use, passes a 200px one and an svg', () => {
    const sized = (width: number, mime = 'image/jpeg') => new Map([[ORIG, { width, mime }]]);
    const f = wikimediaOriginalFindings(files, sized(600));
    expect(f).toHaveLength(1);
    expect(f[0].message).toContain('/500px-Taylor_Swift_Fearless_-_New_Jersey%2C_2018.jpg');
    expect(wikimediaOriginalFindings(files, sized(200))).toEqual([]);
    expect(wikimediaOriginalFindings(files, sized(600, 'image/svg+xml'))).toEqual([]);
    expect(wikimediaOriginalFindings(files, new Map([[ORIG, null]]))).toEqual([]);
  });

  it('passes an allowlisted original and a standard thumb, fails a non-standard thumb width', () => {
    expect(wikimediaOriginalFindings(files, new Set([ORIG]))).toEqual([]);
    expect(wikimediaOriginalFindings([{ file: 'b.mjs', text: THUMB }], new Set())).toEqual([]);
    const bad = `${BASE}/thumb/6/6d/F.jpg/777px-F.jpg`;
    expect(wikimediaOriginalFindings([{ file: 'b.mjs', text: bad }], new Set())).toHaveLength(1);
  });
});
