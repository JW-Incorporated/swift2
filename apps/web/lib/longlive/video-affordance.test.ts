import { describe, expect, it } from 'vitest';
import {
  detailVideoFor,
  feedCardImageHidden,
  feedVideoFor,
  footnoteVideoSources,
  heroVideoFor,
  imageDuplicatesPageVideo,
  youtubeFrameId,
} from './video-affordance';
import { ERAS } from '@swift2/experience';
import { contentForEra } from './content';
import {
  feedCardStill,
  hasDisplayablePhoto,
  inlineVideoMomentIds,
  isSubConfirmed,
  needsPosterStill,
  youtubePosterUrl,
} from '@swift2/experience';
import { primaryImageRef } from '@swift2/experience';
import type { ContentItem, EggSource } from '@swift2/experience';

const source = (name: string, url: string): EggSource => ({ name, url }) as EggSource;

const moment = (over: Partial<ContentItem> = {}): ContentItem =>
  ({
    id: 'm1',
    eraId: 'lover',
    date: '2019-08-23',
    dateLabel: 'August 23, 2019',
    title: 'A Moment',
    summary: '',
    body: [],
    tags: ['Music'],
    images: [],
    ...over,
  }) as unknown as ContentItem;

const YT = 'https://www.youtube.com/watch?v=abcdefghijk';
const YT_ID = 'abcdefghijk';

describe('feedVideoFor', () => {
  it('is the moment’s own video, so the badge and the Videos filter agree', () => {
    const v = { youtubeId: 'abc', title: 'T' };
    expect(feedVideoFor(moment({ video: v }))).toEqual(v);
  });

  it('is null for a moment with no footage — no badge on that card', () => {
    expect(feedVideoFor(moment())).toBeNull();
  });

  it('does NOT promote a YouTube source into the feed (that would widen the filter)', () => {
    expect(feedVideoFor(moment({ sources: [source('Clip', YT)] }))).toBeNull();
  });
});

describe('detailVideoFor', () => {
  it('is the moment’s own video, with MomentVideo’s default caption', () => {
    const v = { youtubeId: 'abc', title: 'T' };
    expect(detailVideoFor(moment({ video: v }))).toEqual({ video: v });
  });

  // #2051 decision point 3 proposed promoting a lone YouTube CITATION into this
  // slot. Deliberately not implemented — six of the 29 citations it would fire
  // on are fan re-uploads, and presenting one as a page's lead media is a
  // rights/product call for Joey, not a refactor. See detailVideoFor's comment.
  it('does NOT promote a lone YouTube citation into the lead slot', () => {
    const item = moment({ sources: [source('YouTube — someone (fan archive)', YT)] });
    expect(detailVideoFor(item)).toBeNull();
  });

  it('does not promote even a single citation from an official-looking channel', () => {
    const item = moment({ sources: [source('YouTube — GRAMMYS', YT)] });
    expect(detailVideoFor(item)).toBeNull();
  });

  it('prefers the moment’s own video over any citation', () => {
    const own = { youtubeId: 'own-id', title: 'Own' };
    const item = moment({ video: own, sources: [source('Clip', YT)] });
    expect(detailVideoFor(item)).toEqual({ video: own });
  });

  it('is null when there is no footage at all', () => {
    expect(
      detailVideoFor(moment({ sources: [source('Billboard', 'https://b.com/x')] })),
    ).toBeNull();
  });
});

describe('footnoteVideoSources', () => {
  it('keeps a lone YouTube citation in the footnote (nothing is promoted out)', () => {
    expect(
      footnoteVideoSources(moment({ sources: [source('Clip', YT)] })).map((s) => s.youtubeId),
    ).toEqual([YT_ID]);
  });

  it('drops a citation duplicating the moment’s own video', () => {
    const item = moment({
      video: { youtubeId: YT_ID, title: 'Own' },
      sources: [source('Clip', YT)],
    });
    expect(footnoteVideoSources(item)).toEqual([]);
  });

  it('keeps multiple YouTube citations in the footnote, where references belong', () => {
    const item = moment({
      sources: [source('Clip A', YT), source('Clip B', 'https://youtu.be/zzzzzzzzzzz')],
    });
    expect(footnoteVideoSources(item).map((s) => s.youtubeId)).toEqual([YT_ID, 'zzzzzzzzzzz']);
  });

  it('ignores non-YouTube citations', () => {
    const item = moment({ sources: [source('Billboard', 'https://www.billboard.com/x')] });
    expect(footnoteVideoSources(item)).toEqual([]);
  });

  it('keeps the other YouTube citations when the moment has its own video', () => {
    const item = moment({
      video: { youtubeId: 'ownidownid1', title: 'Own' },
      sources: [source('Own', 'https://youtu.be/ownidownid1'), source('Clip', YT)],
    });
    expect(footnoteVideoSources(item).map((s) => s.youtubeId)).toEqual([YT_ID]);
  });
});

describe('youtubeFrameId', () => {
  it('reads the id out of every thumbnail shape the vault uses', () => {
    expect(youtubeFrameId(`https://i.ytimg.com/vi/${YT_ID}/maxres3.jpg`)).toBe(YT_ID);
    expect(youtubeFrameId(`https://i3.ytimg.com/vi/${YT_ID}/sd2.jpg`)).toBe(YT_ID);
    expect(youtubeFrameId(`https://img.youtube.com/vi/${YT_ID}/0.jpg`)).toBe(YT_ID);
    expect(youtubeFrameId(`https://i.ytimg.com/vi_webp/${YT_ID}/maxresdefault.webp`)).toBe(YT_ID);
  });

  it('is null for a photograph, a local path, a malformed url, and nothing', () => {
    expect(youtubeFrameId('https://upload.wikimedia.org/a/b.png')).toBeNull();
    expect(youtubeFrameId('/eras/debut.png')).toBeNull();
    expect(youtubeFrameId('not a url')).toBeNull();
    expect(youtubeFrameId(undefined)).toBeNull();
  });

  it('is null for a ytimg url that is not a frame path', () => {
    expect(youtubeFrameId(`https://i.ytimg.com/an/${YT_ID}/x.jpg`)).toBeNull();
    expect(youtubeFrameId(`https://i.ytimg.com/vi/${YT_ID}`)).toBeNull();
  });
});

/**
 * Owner's rule (2026-12-02): every feed card shows a picture or a video. The
 * #2057 de-dupe still gives a video to exactly one card, but a card that does not
 * own playback keeps its photo — even a frame of the shared video — or falls back
 * to the video's poster as a still. Only the card that PLAYS a video hides a
 * photo, and only when that photo is a frame of that very video (its poster is
 * about to render the same footage).
 */
describe('feedCardImageHidden', () => {
  const img = (url: string) => [{ url, kind: 'primary' as const }];
  const frame = (id: string, file = 'maxres3.jpg') => `https://i.ytimg.com/vi/${id}/${file}`;
  const video = { youtubeId: YT_ID, title: 'T' };

  it('hides the frame on the card that plays that video', () => {
    const item = moment({ video, images: img(frame(YT_ID)) });
    expect(feedCardImageHidden(item, true)).toBe(true);
  });

  it('hides every frame filename of that video, not just the poster’s url', () => {
    for (const file of ['hqdefault.jpg', 'maxresdefault.jpg', 'maxres3.jpg', 'sd2.jpg']) {
      const item = moment({ video, images: img(frame(YT_ID, file)) });
      expect(feedCardImageHidden(item, true)).toBe(true);
    }
  });

  it('keeps the frame on a card that does not play the video', () => {
    const item = moment({ video, images: img(frame(YT_ID)) });
    expect(feedCardImageHidden(item, false)).toBe(false);
  });

  it('keeps a frame of some other video on the playing card', () => {
    const item = moment({ video, images: img(frame('otherotherot')) });
    expect(feedCardImageHidden(item, true)).toBe(false);
  });

  it('is not fooled by an id that merely PREFIXES the path segment', () => {
    const item = moment({ video, images: img(`https://i.ytimg.com/vi/${YT_ID}extra/0.jpg`) });
    expect(feedCardImageHidden(item, true)).toBe(false);
  });

  it('does not throw on a malformed image url', () => {
    expect(feedCardImageHidden(moment({ video, images: img('not a url') }), true)).toBe(false);
  });

  it('keeps the photo on a card with no footage at all, frame or not', () => {
    expect(feedCardImageHidden(moment({ images: img(frame(YT_ID)) }), true)).toBe(false);
  });

  it('keeps a genuine photograph on the playing card', () => {
    const item = moment({ video, images: img('https://upload.wikimedia.org/a/b.png') });
    expect(feedCardImageHidden(item, true)).toBe(false);
  });

  it('is false when there is no real photo to hide', () => {
    expect(feedCardImageHidden(moment({ video, images: img('/eras/debut.png') }), true)).toBe(false);
    expect(feedCardImageHidden(moment({ video, images: [] }), true)).toBe(false);
  });
});

describe('feedCardStill fallback order', () => {
  const frame = (id: string) => `https://i.ytimg.com/vi/${id}/maxres3.jpg`;
  const photo = (url: string) => ({ url, kind: 'primary' as const });
  const video = { youtubeId: YT_ID, title: 'T' };

  it('1. a deferring card shows its own photo, even a frame of the shared video', () => {
    const item = moment({ video, images: [photo(frame(YT_ID))] });
    expect(feedCardStill(item, false, feedCardImageHidden(item, false))?.url).toBe(frame(YT_ID));
  });

  it('2. a deferring card with no photo shows the video poster as a plain still', () => {
    const item = moment({ video, images: [{ url: '/eras/lover.png', kind: 'primary' as const }] });
    expect(feedCardStill(item, false, false)?.url).toBe(youtubePosterUrl(YT_ID));
    expect(needsPosterStill(item, false)).toBe(true);
  });

  it('the playing card hides its duplicate frame and renders no still of its own', () => {
    const item = moment({ video, images: [photo(frame(YT_ID))] });
    const hidden = feedCardImageHidden(item, true);
    expect(hidden).toBe(true);
    expect(feedCardStill(item, true, hidden)).toBeUndefined();
  });

  it('the playing card with no photo needs no still — its poster is the visual', () => {
    const item = moment({ video, images: [] });
    expect(needsPosterStill(item, true)).toBe(false);
    expect(feedCardStill(item, true, false)).toBeUndefined();
  });

  it('a card with neither photo nor video has no still', () => {
    expect(feedCardStill(moment({ images: [] }), false, false)).toBeUndefined();
  });

  it('a video with no id has nothing to poster', () => {
    const item = moment({ video: { youtubeId: '', title: 'T' }, images: [] });
    expect(needsPosterStill(item, false)).toBe(false);
  });
});

/**
 * The real corpus, wired the way EraSection wires it. A synthetic fixture cannot
 * fail if the rule stops matching the vault's actual urls, and the vault is
 * where the bug lived.
 */
describe('every feed card has a visual over the real vault', () => {
  const hiddenIds: string[] = [];
  const bare: string[] = [];
  const deferring: string[] = [];
  for (const era of ERAS) {
    const items = contentForEra(era.id);
    const owners = inlineVideoMomentIds(items);
    for (const item of items) {
      const owns = owners.has(item.id);
      const hidden = feedCardImageHidden(item, owns);
      if (hidden) hiddenIds.push(item.id);
      if (item.video && !owns) deferring.push(item.id);
      const hasMedia = hasDisplayablePhoto(item) || !!item.video?.youtubeId;
      const visual = !!feedCardStill(item, owns, hidden) || (owns && !!item.video?.youtubeId);
      if (hasMedia && !visual) bare.push(item.id);
    }
  }

  it('renders no bare card whose moment has a photo or a video', () => {
    expect(bare).toEqual([]);
  });

  it('gives the two cards that defer their video a still', () => {
    for (const id of [
      'vault-tloas-elizabeth-taylor-goes-to-radio',
      'vault-tloas-the-fate-of-ophelia-video-premieres',
    ]) {
      expect(deferring).toContain(id);
      expect(hiddenIds).not.toContain(id);
    }
  });

  it('hides a frame only on a card that owns the video it is a frame of', () => {
    const items = new Map(ERAS.flatMap((e) => contentForEra(e.id)).map((i) => [i.id, i]));
    expect(hiddenIds.length).toBeGreaterThan(0);
    for (const id of hiddenIds) {
      const item = items.get(id)!;
      expect(deferring).not.toContain(id);
      expect(youtubeFrameId(primaryImageRef(item)?.url)).toBe(item.video!.youtubeId);
    }
  });
});

/**
 * #2081 / Joey, 2026-08-13: "it looks horrible… the site would feel much more
 * natural if you played the video from the top."
 */
describe('heroVideoFor', () => {
  const img = (url: string, kind: 'primary' | 'archival' = 'primary') => [{ url, kind }];
  const video = { youtubeId: YT_ID, title: 'T' };

  it('promotes the video when the hero image is a frame of it', () => {
    expect(heroVideoFor(moment({ video, images: img(`https://i.ytimg.com/vi/${YT_ID}/maxres1.jpg`) }))).toEqual(
      video,
    );
  });

  it('promotes it even when the frame is a non-primary stand-in', () => {
    // Two of the ten ("Tim McGraw" arrives, "willow" leads the era) hold their
    // frame as a stand-in kind. `hasRealPrimaryImage` answers "no real photo"
    // about an image the reader is looking at, so the hero rule compares against
    // primaryImageRef — what the slot actually renders — instead.
    const item = moment({ video, images: img(`https://i.ytimg.com/vi/${YT_ID}/0.jpg`, 'archival') });
    expect(heroVideoFor(item)).toEqual(video);
  });

  it('leaves a page whose hero is a genuine photo alone', () => {
    const item = moment({ video, images: img('https://upload.wikimedia.org/a/b.png') });
    expect(heroVideoFor(item)).toBeNull();
    // …and that page keeps its body embed, because nothing is duplicated there.
    expect(detailVideoFor(item)).toEqual({ video });
  });

  it('is null for a moment with no footage', () => {
    expect(heroVideoFor(moment({ images: img(`https://i.ytimg.com/vi/${YT_ID}/0.jpg`) }))).toBeNull();
  });

  it('takes the body slot with it — one player per page, never two', () => {
    const item = moment({ video, images: img(`https://i.ytimg.com/vi/${YT_ID}/maxres1.jpg`) });
    expect(heroVideoFor(item)).toEqual(video);
    expect(detailVideoFor(item)).toBeNull();
  });

  // #2051, non-negotiable: a reader meets "Rumor — unconfirmed" BEFORE the
  // media. The body slot sits under the banner; the hero sits above it, so
  // promoting on a rumored moment would silently inverting that order. No vault
  // item carries both `video` and `confidence` today — which is precisely why
  // the rule has to live in code rather than in the corpus.
  it('refuses the hero on a sub-confirmed moment, leaving the video under the banner', () => {
    const images = img(`https://i.ytimg.com/vi/${YT_ID}/maxres1.jpg`);
    for (const confidence of ['reputable_reporting', 'strong_fan_consensus', 'clowning'] as const) {
      const item = moment({ video, images, confidence });
      expect(heroVideoFor(item)).toBeNull();
      expect(detailVideoFor(item)).toEqual({ video });
    }
  });

  it('still promotes on a CONFIRMED-tier confidence', () => {
    for (const confidence of ['official', 'confirmed_interview'] as const) {
      const item = moment({
        video,
        images: img(`https://i.ytimg.com/vi/${YT_ID}/maxres1.jpg`),
        confidence,
      });
      expect(heroVideoFor(item)).toEqual(video);
    }
  });
});

/**
 * The hero promotion drops the ImageRef it consumed, but the OTHER frames of
 * that same video were still woven through the body — under a player of the very
 * footage they are stills of. "'Elizabeth Taylor' goes to radio" carries
 * maxres3 (promoted) and maxres2 (not), one video, two files.
 */
describe('imageDuplicatesPageVideo', () => {
  const video = { youtubeId: YT_ID, title: 'T' };

  it('is true for any frame of the video this page plays', () => {
    const item = moment({ video });
    for (const file of ['maxres2.jpg', 'hqdefault.jpg', 'sd2.jpg']) {
      expect(imageDuplicatesPageVideo(item, `https://i.ytimg.com/vi/${YT_ID}/${file}`)).toBe(true);
    }
  });

  it('is false for a photograph, and for a frame of a different video', () => {
    const item = moment({ video });
    expect(imageDuplicatesPageVideo(item, 'https://upload.wikimedia.org/a/b.png')).toBe(false);
    expect(imageDuplicatesPageVideo(item, 'https://i.ytimg.com/vi/zzzzzzzzzzz/0.jpg')).toBe(false);
  });

  it('is false on a page with no video — nothing to duplicate', () => {
    expect(
      imageDuplicatesPageVideo(moment(), `https://i.ytimg.com/vi/${YT_ID}/maxres2.jpg`),
    ).toBe(false);
  });

  it('drops exactly the two archival frames in the vault, and no photographs', () => {
    const dropped: string[] = [];
    for (const era of ERAS) {
      for (const item of contentForEra(era.id)) {
        const heroImage = primaryImageRef(item);
        for (const img of item.images) {
          if (img !== heroImage && imageDuplicatesPageVideo(item, img.url)) dropped.push(item.id);
        }
      }
    }
    expect(dropped.sort()).toEqual([
      'vault-tloas-elizabeth-taylor-goes-to-radio',
      'vault-tloas-the-fate-of-ophelia-hamlets-drowned-girl-rescued-and-a-13th-',
    ]);
  });
});

describe('heroVideoFor over the real vault', () => {
  const withVideo = ERAS.flatMap((e) => contentForEra(e.id)).filter((i) => i.video);
  const promoted = withVideo.filter((i) => heroVideoFor(i));

  it('promotes the video on exactly the pages whose hero is a still of it', () => {
    // A floor, not an exact count (#4134): content lanes add video-carrying
    // moments by design. The floor still fails if the vault silently loses
    // videos (or the filter above stops matching) and the checks below go vacuous.
    expect(withVideo.length).toBeGreaterThanOrEqual(19);
    for (const item of withVideo) expect(item.video!.youtubeId).toMatch(/^[\w-]{11}$/);
    // Derived from the vault rather than hardcoded (#5192): a Photo Enrichment
    // pass that gives a video-carrying page its own MV still as the hero GROWS
    // this set by design, and a fixed count turned that into a failure the
    // seed-only lane could never fix. The expected set is computed from the
    // data through the public helpers, independent of heroVideoFor itself.
    const expectedIds = withVideo
      .filter((i) => youtubeFrameId(primaryImageRef(i)?.url) === i.video!.youtubeId)
      .filter((i) => !(i.confidence && isSubConfirmed(i.confidence)))
      .map((i) => i.id)
      .sort();
    expect(expectedIds.length).toBeGreaterThan(0);
    expect(promoted.map((i) => i.id).sort()).toEqual(expectedIds);
  });

  it('includes the page Joey pointed at', () => {
    expect(promoted.map((i) => i.id)).toContain(
      'vault-tloas-one-of-the-30-greatest-living-american-songwriters-and-a-rar',
    );
  });

  it('never leaves a promoted page rendering the same video twice', () => {
    for (const item of promoted) expect(detailVideoFor(item)).toBeNull();
  });

  it('keeps the official New Heights wedding-recap episode playable from its own moment', () => {
    const recap = withVideo.find(
      (item) =>
        item.id === 'vault-tloas-travis-finally-recounts-the-wedding-on-the-new-heights-seaso',
    );
    expect(recap?.video).toEqual({
      youtubeId: 'cZKgEhA_KyA',
      title: 'New Heights — Travis recounts the wedding (Season 5 premiere)',
    });
  });

  it('leaves the pages whose hero is a genuinely different photo with hero=photo and body=video', () => {
    for (const item of withVideo.filter((i) => !heroVideoFor(i))) {
      expect(detailVideoFor(item)).toEqual({ video: item.video });
      expect(youtubeFrameId(primaryImageRef(item)?.url)).not.toBe(item.video!.youtubeId);
    }
  });
});
