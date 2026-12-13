import { describe, expect, it, vi } from 'vitest';
import {
  CURRENT_ITEM_QUALITY_THRESHOLDS,
  IMAGE_HOST_ALLOWLIST,
  QUALITY_HOLD_REASONS,
  SCOPED_IMAGE_HOST_ALLOWLIST,
  evaluateCurrentItemQuality,
  evaluateImageUrl,
  isAllowlistedImageHost,
  isQualityHoldReason,
  liveTheoryHasValidImage,
  passesCurrentItemQualityGate,
  sentenceCount,
  wordCount,
  type CurrentItemQualityInput,
} from './current-item-quality';

const GOOD_SUMMARY =
  'Taylor Swift announced a surprise new single today during a livestream event watched by fans worldwide. Fans immediately began speculating about which album the surprise single might come from.';
const GOOD_DETAIL = Array(62).fill('word').join(' '); // 62 words, clears the 60-word floor

function baseItem(overrides: Partial<CurrentItemQualityInput> = {}): CurrentItemQualityInput {
  return {
    headline: 'New single announced',
    summary: GOOD_SUMMARY,
    detail: GOOD_DETAIL,
    imageUrl: 'https://www.people.com/photo.jpg',
    redlineOk: true,
    ...overrides,
  };
}

describe('sentenceCount', () => {
  it('is linear on adversarial input (CodeQL polynomial-redos regression)', () => {
    const evil = 'a' + '!'.repeat(50_000) + 'b';
    const t0 = Date.now();
    expect(sentenceCount(evil)).toBe(1);
    expect(Date.now() - t0).toBeLessThan(200);
  });

  it('counts a run of terminators as one sentence end', () => {
    expect(sentenceCount('Wow!!! Really?! Yes.')).toBe(3);
  });
  it('counts simple sentences', () => {
    expect(sentenceCount('One. Two. Three.')).toBe(3);
  });
  it('is 0 for an empty string', () => {
    expect(sentenceCount('')).toBe(0);
    expect(sentenceCount('   ')).toBe(0);
  });
  it('counts a single unterminated sentence', () => {
    expect(sentenceCount('Just one fragment with no period')).toBe(1);
  });
});

describe('wordCount', () => {
  it('counts whitespace-separated words', () => {
    expect(wordCount('a b  c   d')).toBe(4);
  });
  it('is 0 for an empty string', () => {
    expect(wordCount('')).toBe(0);
  });
});

describe('isAllowlistedImageHost', () => {
  it('passes a bare-host allowlisted URL', () => {
    expect(isAllowlistedImageHost('https://www.people.com/photo.jpg')).toBe(true);
  });

  it.each([
    'https://www.taylorswift.com/wp-content/photo.jpg',
    'https://cdn.shopify.com/s/files/1/0011/4651/9637/files/photo.jpg',
    'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg',
    'https://static01.nyt.com/images/photo.jpg',
    'https://media.pitchfork.com/photos/photo.jpg',
  ])('passes official and established image host %s', (url) => {
    expect(isAllowlistedImageHost(url)).toBe(true);
  });

  it('rejects a non-allowlisted host', () => {
    expect(isAllowlistedImageHost('https://random-blog.example.com/x.jpg')).toBe(false);
  });

  it("rejects another store's Shopify image", () => {
    expect(isAllowlistedImageHost('https://cdn.shopify.com/s/files/1/9999/9999/9999/files/photo.jpg')).toBe(false);
  });

  it('rejects an unparseable URL instead of throwing', () => {
    expect(isAllowlistedImageHost('not a url')).toBe(false);
  });

  it('passes a scoped host only under its required path prefix', () => {
    const scoped = SCOPED_IMAGE_HOST_ALLOWLIST[0]!;
    expect(isAllowlistedImageHost(`https://${scoped.host}${scoped.pathPrefix}img.jpg`)).toBe(true);
    expect(isAllowlistedImageHost(`https://${scoped.host}/other-path/img.jpg`)).toBe(false);
  });

  it("takes Awful Announcing's uploads and not a sister site's on the same host", () => {
    expect(isAllowlistedImageHost('https://cdn1.thecomeback.com/wp-content/uploads/sites/94/2023/09/a.png')).toBe(true);
    expect(isAllowlistedImageHost('https://cdn1.thecomeback.com/wp-content/uploads/sites/12/2023/09/a.png')).toBe(false);
  });

  it("rejects AOL's article images, which do not say who supplied them", () => {
    expect(isAllowlistedImageHost('https://hermes.media.static.aol.com/media/2026/07/14/a/b.jpg')).toBe(false);
  });

  it("rejects a refused outlet's picture on Yahoo's servers and takes another supplier's", () => {
    expect(isAllowlistedImageHost('https://media.zenfs.com/en/us_magazine_896/a4a28013')).toBe(false);
    expect(isAllowlistedImageHost('https://s.yimg.com/lo/mysterio/api/5cd0/lightyear_networkapi/resizefill_w976%3Bquality_80/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg')).toBe(false);
    expect(isAllowlistedImageHost('https://media.zenfs.com/en/people_218/c537ab3e')).toBe(true);
  });

  it('rejects an address over 4,096 characters without parsing it', () => {
    const parse = vi.spyOn(globalThis, 'URL');
    expect(isAllowlistedImageHost('https://www.people.com/'.padEnd(4097, 'a'))).toBe(false);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(isAllowlistedImageHost('https://www.people.com/'.padEnd(4096, 'a'))).toBe(true);
  });

  it('every bare allowlist entry is actually checked by the function', () => {
    for (const host of IMAGE_HOST_ALLOWLIST) {
      expect(isAllowlistedImageHost(`https://${host}/x.jpg`)).toBe(true);
    }
  });
});

describe('evaluateCurrentItemQuality', () => {
  it('passes a fully-qualifying item', () => {
    expect(evaluateCurrentItemQuality(baseItem())).toEqual({ ok: true });
    expect(passesCurrentItemQualityGate(baseItem())).toBe(true);
  });

  it('holds for a missing headline', () => {
    expect(evaluateCurrentItemQuality(baseItem({ headline: '' }))).toEqual({
      ok: false,
      reason: 'missing_headline',
    });
  });

  it('holds for a missing image', () => {
    expect(evaluateCurrentItemQuality(baseItem({ imageUrl: undefined }))).toEqual({
      ok: false,
      reason: 'missing_image',
    });
  });

  it('holds for an image on a non-allowlisted host', () => {
    expect(
      evaluateCurrentItemQuality(baseItem({ imageUrl: 'https://random-blog.example.com/x.jpg' })),
    ).toEqual({ ok: false, reason: 'image_host_not_allowlisted' });
  });

  it('holds for a summary under the sentence floor, even if long enough in chars', () => {
    const longOneSentence = `This is one very long single sentence that easily clears one hundred sixty characters in length but never once ends with a period question mark or exclamation mark so it stays one sentence`;
    expect(evaluateCurrentItemQuality(baseItem({ summary: longOneSentence }))).toEqual({
      ok: false,
      reason: 'summary_too_short',
    });
  });

  it('holds for a summary under the char floor, even with 2+ sentences', () => {
    expect(evaluateCurrentItemQuality(baseItem({ summary: 'Short one. Short two.' }))).toEqual({
      ok: false,
      reason: 'summary_too_short',
    });
  });

  it('holds for a detail under the word floor', () => {
    expect(evaluateCurrentItemQuality(baseItem({ detail: 'Too short.' }))).toEqual({
      ok: false,
      reason: 'detail_too_short',
    });
  });

  it('holds when the redline screen failed', () => {
    expect(evaluateCurrentItemQuality(baseItem({ redlineOk: false }))).toEqual({
      ok: false,
      reason: 'redline_failed',
    });
  });

  it('reports exactly one reason, checked in a fixed order (headline first)', () => {
    const everythingFails = baseItem({
      headline: '',
      imageUrl: undefined,
      summary: 'Too short.',
      detail: 'Too short.',
      redlineOk: false,
    });
    expect(evaluateCurrentItemQuality(everythingFails)).toEqual({
      ok: false,
      reason: 'missing_headline',
    });
  });

  it('honors a custom thresholds override', () => {
    const strict = { ...CURRENT_ITEM_QUALITY_THRESHOLDS, detailMinWords: 1000 };
    expect(evaluateCurrentItemQuality(baseItem(), strict)).toEqual({
      ok: false,
      reason: 'detail_too_short',
    });
  });
});

describe('evaluateImageUrl / liveTheoryHasValidImage (live_theory media gate)', () => {
  it('reports the same reasons the current_item gate does', () => {
    expect(evaluateImageUrl(undefined)).toEqual({ ok: false, reason: 'missing_image' });
    expect(evaluateImageUrl(null)).toEqual({ ok: false, reason: 'missing_image' });
    expect(evaluateImageUrl('https://evil.example.com/a.jpg')).toEqual({
      ok: false,
      reason: 'image_host_not_allowlisted',
    });
    expect(evaluateImageUrl('https://www.people.com/photo.jpg')).toEqual({ ok: true });
  });

  it('drops theories without a valid image and keeps ones with an allowlisted image', () => {
    expect(liveTheoryHasValidImage({})).toBe(false);
    expect(liveTheoryHasValidImage({ imageUrl: 'https://evil.example.com/a.jpg' })).toBe(false);
    expect(liveTheoryHasValidImage({ imageUrl: 'https://www.people.com/photo.jpg' })).toBe(true);
  });
});

describe('two-pass (v2) rows: writing checks apply only when facts are present', () => {
  const LEAD =
    'Taylor stepped into a quiet Nashville recording room this week, and the photos that followed have fans wondering what the next chapter of The Life of a Showgirl might sound like. The visit was brief, but the timing lands in a stretch of careful silence.';
  const BODY =
    'The photos show Taylor outside Blackbird Studio in Nashville on Tuesday afternoon. She arrived with a small group and left roughly three hours later. Neither her team nor the studio has said what the session was for. Blackbird has hosted sessions for artists across country and pop for decades. Fans noticed the visit within hours and began comparing it with earlier studio sightings. Last autumn the album rollout began with a similarly quiet stretch of studio rumors. That history is why one afternoon outside a recording room now draws such attention. For now the only detail anyone can confirm is the location and the day. Everything about the purpose stays open until Taylor or her representatives say otherwise. Watch her official channels over the coming days, since announcements for this era have usually landed with very little warning, often on a weekday morning.';
  const facts = [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'People', confidence: 'reported' }];
  const hedged = BODY.replace('Tuesday afternoon.', 'Tuesday afternoon, reportedly, according to one account, allegedly.');

  it('passes a clean v2 row', () => {
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: BODY, facts }))).toEqual({ ok: true });
  });

  it('holds a v2 row whose copy fails a writing check', () => {
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: hedged, facts }))).toEqual({
      ok: false,
      reason: 'writing_quality',
    });
  });

  it('keeps the same text on a legacy row (facts null or absent) servable', () => {
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: hedged, facts: null })).ok).toBe(true);
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: hedged })).ok).toBe(true);
  });

  it('serves a v2 row crediting an outlet only through a fact attribution', () => {
    const credited = BODY.replace('Neither her team', 'According to Variety, the session ran long. Neither her team');
    const withVariety = [...facts, { id: 'f2', claim: 'The session ran long.', attribution: 'Variety', confidence: 'reported' }];
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: credited, facts: withVariety }))).toEqual({ ok: true });
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: credited, facts }))).toEqual({
      ok: false,
      reason: 'writing_quality',
    });
  });

  it('does not throw on a malformed facts array', () => {
    const malformed = [null, 7, 'x', { id: 'f1' }, { claim: 3, attribution: {} }, ...facts];
    expect(evaluateCurrentItemQuality(baseItem({ summary: LEAD, detail: BODY, facts: malformed }))).toEqual({ ok: true });
  });

  it('raises the detail floor to 120 words for v2 rows only', () => {
    const mid = Array(90).fill('word').join(' ');
    expect(evaluateCurrentItemQuality(baseItem({ detail: mid })).ok).toBe(true);
    expect(evaluateCurrentItemQuality(baseItem({ detail: mid, facts }))).toEqual({ ok: false, reason: 'detail_too_short' });
  });

  it('isQualityHoldReason accepts every reason the gate returns and nothing it does not', () => {
    const failing = [
      baseItem({ headline: '' }),
      baseItem({ imageUrl: undefined }),
      baseItem({ imageUrl: 'https://random-blog.example.com/x.jpg' }),
      baseItem({ summary: 'Short one. Short two.' }),
      baseItem({ detail: 'Too short.' }),
      baseItem({ summary: LEAD, detail: hedged, facts }),
      baseItem({ redlineOk: false }),
    ];
    const produced = new Set(failing.map((item) => evaluateCurrentItemQuality(item).reason));
    for (const reason of produced) expect(isQualityHoldReason(reason)).toBe(true);
    expect([...produced].sort()).toEqual([...QUALITY_HOLD_REASONS].sort());
    for (const other of ['sighting_no_event', 'daily_tier2_cap', 'retired_below_floor', 'writing_quality:grounding', '', null, undefined]) {
      expect(isQualityHoldReason(other)).toBe(false);
    }
  });
});
