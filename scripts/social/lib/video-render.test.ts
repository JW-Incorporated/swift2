// Pure half of the site-video renderer (#7318, slice 2): ids, the capture
// timeline, the ffprobe gate against VIDEO_BOUNDS and the index entry.
import { describe, expect, it } from 'vitest';
import { VIEWPORTS } from './capture-targets.mjs';
import { VIDEO_ID_RE } from './video-item.mjs';
import { VIDEO_BOUNDS, validateVideoEntry, validateVideoLibrary } from './video-library.mjs';
import {
  OUTPUT_SIZE, POSTER_SIZE, RENDERER_VERSION, buildEntry, descriptionFor, hasCurrentVideo, isBlankFrame, mp4Layout,
  parseItemIds, pickNewest, scrollPlan, upsertEntry, validatePoster, validateProbe, videoIdFor,
} from './video-render.mjs';

const ITEM = 'vault-tloas-back-on-the-cma-stage';
const stream = { codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280, r_frame_rate: '30/1', avg_frame_rate: '30/1' };
const probeOf = (video: Record<string, unknown> = {}, format: Record<string, unknown> = {}, extra: Record<string, unknown>[] = []) => ({
  streams: [{ ...stream, ...video }, ...extra],
  format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '8.366667', ...format },
});
const good = { bytes: 2_400_000, layout: { moovFirst: true, hasEditList: false } };

const entryOf = (itemId = ITEM, rendererVersion = RENDERER_VERSION) =>
  buildEntry({ itemId, title: 'Back on the CMA stage', probe: probeOf(), bytes: 2_400_000, sha256: 'b'.repeat(64), poster: { ...POSTER_SIZE }, renderedAt: '2026-12-02T18:00:00.000Z', rendererVersion });


describe('parseItemIds', () => {
  it('splits on commas and whitespace and drops duplicates', () => {
    expect(parseItemIds(' vault-a-b, vault-c-d\nvault-a-b ')).toEqual(['vault-a-b', 'vault-c-d']);
    expect(parseItemIds('')).toEqual([]);
    expect(parseItemIds(undefined)).toEqual([]);
    expect(parseItemIds('3f2b8c1e-9a4d-4c1b-8f0e-2d6a7b9c0e11')).toHaveLength(1);
    expect(parseItemIds('vault-tloas-ends-with-a-hyphen-')).toHaveLength(1);
  });

  it.each(['../etc/passwd', 'vault-a;rm -rf x', 'Vault-A-B', 'a b$(id)', 'vault_a_b', '-vault-a', 'ab', 'x'.repeat(121), 'vault-a?item=b', 'vault-a/b', '`id`', 'vault-a"b'])(
    'refuses %j',
    (bad) => {
      expect(() => parseItemIds(bad)).toThrow(/item id\(s\) rejected/);
      expect(() => parseItemIds(`vault-fine-one,${bad}`)).toThrow(/item id\(s\) rejected/);
    },
  );
});

describe('videoIdFor', () => {
  it('is deterministic from the item id and the renderer version, and fits the library id pattern', () => {
    expect(videoIdFor(ITEM)).toBe(`${ITEM}-r${RENDERER_VERSION}`);
    expect(videoIdFor(ITEM, '2')).toBe(`${ITEM}-r2`);
    expect(videoIdFor(ITEM)).toBe(videoIdFor(ITEM));
    expect(VIDEO_ID_RE.test(videoIdFor('vault-tloas-ends-with-a-hyphen-'))).toBe(true);
    expect(new Set([videoIdFor('vault-a'), videoIdFor('vault-a', '2'), videoIdFor('vault-a-r1'), videoIdFor('vault-a-r1', '2')]).size).toBe(4);
  });

  it('refuses an item id outside the strict pattern or a version that breaks the id', () => {
    expect(() => videoIdFor('../x')).toThrow(/cannot derive a video id/);
    expect(() => videoIdFor(ITEM, '1/2')).toThrow(/cannot derive a video id/);
  });
});

describe('descriptionFor', () => {
  it('is one factual sentence built from the headline alone', () => {
    expect(descriptionFor('  Back on the\n CMA stage ')).toBe('Silent screen recording of the Long Live page for the moment: Back on the CMA stage. It scrolls from the lead image down into the story.');
    expect(descriptionFor('Is "Our Song" back?')).toBe('Silent screen recording of the Long Live page for the moment: Is "Our Song" back? It scrolls from the lead image down into the story.');
    expect(() => descriptionFor('  ')).toThrow(/no headline/);
  });
});

describe('scrollPlan', () => {
  it('holds on the settled card, eases down, holds at the end, inside the bounds', () => {
    const plan = scrollPlan({ maxScroll: 4000, viewportHeight: 768 });
    expect(plan.distance).toBe(960);
    expect(plan.positions.slice(0, 36).every((p) => p === 0)).toBe(true);
    expect(plan.positions.at(-1)).toBe(960);
    expect(plan.positions.slice(-45).every((p) => p === 960)).toBe(true);
    for (let i = 1; i < plan.positions.length; i++) expect(plan.positions[i]).toBeGreaterThanOrEqual(plan.positions[i - 1]!);
    expect(plan.durationSec).toBeGreaterThanOrEqual(8);
    expect(plan.durationSec).toBeLessThanOrEqual(12);
    expect(plan.positions.length).toBe(Math.round(plan.durationSec * VIDEO_BOUNDS.fps));
  });

  it('a sheet that cannot scroll still makes an 8 second video', () => {
    for (const maxScroll of [0, -5, 40]) {
      const plan = scrollPlan({ maxScroll, viewportHeight: 768 });
      expect(plan.distance).toBe(Math.max(0, maxScroll));
      expect(plan.durationSec).toBeGreaterThanOrEqual(8);
      expect(plan.durationSec).toBeLessThanOrEqual(12);
    }
  });
});

describe('isBlankFrame', () => {
  it('flags a one-colour frame and passes a varied one', () => {
    expect(isBlankFrame(Buffer.alloc(2304, 255))).toBe(true);
    expect(isBlankFrame(Buffer.alloc(2304, 31))).toBe(true);
    expect(isBlankFrame(Buffer.alloc(0))).toBe(true);
    expect(isBlankFrame(Buffer.from(Array.from({ length: 2304 }, (_, i) => (i % 2 ? 30 : 230))))).toBe(false);
  });
});

describe('mp4Layout', () => {
  const box = (type: string, body = Buffer.alloc(0)) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(8 + body.length, 0);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body]);
  };
  it('reads atom order and finds an edit list only inside moov', () => {
    expect(mp4Layout(Buffer.concat([box('ftyp'), box('moov', box('trak')), box('mdat', Buffer.from('elst'))]))).toEqual({ moovFirst: true, hasEditList: false });
    expect(mp4Layout(Buffer.concat([box('ftyp'), box('mdat'), box('moov', box('elst'))]))).toEqual({ moovFirst: false, hasEditList: true });
    expect(mp4Layout(Buffer.concat([box('ftyp'), box('mdat')])).moovFirst).toBe(false);
  });
});

describe('validateProbe against VIDEO_BOUNDS', () => {
  it('accepts a render inside the bounds, at either allowed size', () => {
    expect(validateProbe(probeOf(), good)).toEqual([]);
    expect(validateProbe(probeOf({ width: 1080, height: 1920 }), good)).toEqual([]);
    expect(validateProbe(probeOf({}, { duration: String(VIDEO_BOUNDS.minDurationSec) }), { ...good, bytes: VIDEO_BOUNDS.maxBytes })).toEqual([]);
  });

  it.each([
    ['wrong codec', probeOf({ codec_name: 'hevc' }), good, 'codec is hevc, must be h264'],
    ['wrong pixel format', probeOf({ pix_fmt: 'yuv444p' }), good, 'pixel format is yuv444p, must be yuv420p'],
    ['wrong frame rate', probeOf({ avg_frame_rate: '25/1', r_frame_rate: '25/1' }), good, 'must be 30 fps'],
    ['variable frame rate', probeOf({ avg_frame_rate: '2997/100' }), good, 'must be 30 fps'],
    ['wrong size', probeOf({ width: 1280, height: 720 }), good, 'size is 1280x720, must be 720x1280 or 1080x1920'],
    ['too short', probeOf({}, { duration: '4.9' }), good, 'duration is 4.9 s, must be 5 to 20 s'],
    ['too long', probeOf({}, { duration: '20.1' }), good, 'duration is 20.1 s, must be 5 to 20 s'],
    ['no duration', probeOf({}, { duration: undefined }), good, 'duration is unknown s'],
    ['too large', probeOf(), { ...good, bytes: VIDEO_BOUNDS.maxBytes + 1 }, 'over the 8388608-byte (8MB) cap'],
    ['unknown size', probeOf(), { layout: good.layout }, 'file size is unknown'],
    ['wrong container', probeOf({}, { format_name: 'matroska,webm' }), good, 'container is "matroska,webm", must be mp4'],
    ['an audio stream', probeOf({}, {}, [{ codec_type: 'audio', codec_name: 'aac' }]), good, '1 extra stream(s) (audio)'],
    ['moov at the end', probeOf(), { ...good, layout: { moovFirst: false, hasEditList: false } }, 'moov atom is not at the front'],
    ['an edit list', probeOf(), { ...good, layout: { moovFirst: true, hasEditList: true } }, 'edit list'],
  ])('refuses %s with a specific message', (_name, probe, facts, message) => {
    const findings = validateProbe(probe, facts);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain(message);
  });

  it('refuses a file with no video stream, or two', () => {
    expect(validateProbe({ streams: [], format: probeOf().format }, good)).toEqual(['expected exactly one video stream, found 0']);
    expect(validateProbe(probeOf({}, {}, [stream]), good)).toEqual(['expected exactly one video stream, found 2']);
    expect(validateProbe(undefined, good).length).toBeGreaterThan(0);
  });
});

describe('validatePoster', () => {
  it('accepts the 1080x1350 poster and refuses a raw 9:16 frame, an oversize file or an unreadable one', () => {
    expect(validatePoster({ ...POSTER_SIZE, bytes: 300_000 })).toEqual([]);
    expect(validatePoster({ width: 1080, height: 1920, bytes: 300_000 })[0]).toContain("outside Instagram's image aspect window");
    expect(validatePoster({ ...POSTER_SIZE, bytes: 1_600_000 })[0]).toContain('1.5MB');
    expect(validatePoster({ width: undefined, height: undefined, bytes: 0 })).toHaveLength(2);
  });
});

describe('buildEntry', () => {
  it('builds every field the slice-1 validator requires, numbers as numbers', () => {
    const entry = entryOf();
    expect(entry).toEqual({
      id: `${ITEM}-r${RENDERER_VERSION}`,
      path: `/social/library/video/${ITEM}-r${RENDERER_VERSION}.mp4`,
      posterPath: `/social/library/video/${ITEM}-r${RENDERER_VERSION}.jpg`,
      width: 720,
      height: 1280,
      durationSec: 8.367,
      bytes: 2_400_000,
      sha256: 'b'.repeat(64),
      posterWidth: 1080,
      posterHeight: 1350,
      itemId: ITEM,
      description: descriptionFor('Back on the CMA stage'),
      renderedAt: '2026-12-02T18:00:00.000Z',
      rendererVersion: RENDERER_VERSION,
    });
    for (const key of ['width', 'height', 'durationSec', 'bytes', 'posterWidth', 'posterHeight'] as const) expect(typeof entry[key]).toBe('number');
    expect(validateVideoEntry(entry)).toEqual([]);
    expect(validateVideoEntry(JSON.parse(JSON.stringify(entry)))).toEqual([]);
  });

  it('throws rather than write an entry the validator would refuse', () => {
    expect(() => buildEntry({ itemId: ITEM, title: 'T', probe: probeOf(), bytes: 2_400_000, sha256: 'nope', poster: { ...POSTER_SIZE }, renderedAt: '2026-12-02T18:00:00.000Z' })).toThrow(/is invalid: sha256/);
    expect(() => buildEntry({ itemId: ITEM, title: 'T', probe: probeOf(), bytes: 2_400_000, sha256: 'b'.repeat(64), poster: { width: 1080, height: 1920 }, renderedAt: '2026-12-02T18:00:00.000Z' })).toThrow(/poster is 1080x1920/);
  });
});

describe('the index helpers', () => {
  it('hasCurrentVideo matches the item at this renderer version only', () => {
    const videos = [entryOf()];
    expect(hasCurrentVideo(videos, ITEM)).toBe(true);
    expect(hasCurrentVideo(videos, ITEM, '2')).toBe(false);
    expect(hasCurrentVideo(videos, 'vault-other-item')).toBe(false);
    expect(hasCurrentVideo(undefined, ITEM)).toBe(false);
  });

  it('upsertEntry replaces the same id, keeps the others, sorts by id', () => {
    const a = entryOf('vault-a-item');
    const b = entryOf('vault-b-item');
    const again = { ...b, bytes: 99 };
    expect(upsertEntry([b], a).map((v) => v.id)).toEqual([a.id, b.id]);
    expect(upsertEntry([a, b], again)).toEqual([a, again]);
    expect(validateVideoLibrary(upsertEntry([a, b], again))).toEqual([]);
  });

  it('pickNewest takes the first moments with no video at all, capped, never an Instagram-only one', () => {
    const moments = [
      { id: 'vault-a-item', mediaKind: 'photo' },
      { id: 'vault-b-item', mediaKind: 'instagram' },
      { id: 'vault-c-item', mediaKind: 'video' },
      { id: 'Bad Id', mediaKind: 'photo' },
      { id: 'vault-d-item', mediaKind: 'thumbnail' },
      { id: 'vault-e-item', mediaKind: 'photo' },
      { id: 'vault-f-item', mediaKind: 'photo' },
    ];
    expect(pickNewest(moments, [])).toEqual(['vault-a-item', 'vault-c-item', 'vault-d-item']);
    expect(pickNewest(moments, [entryOf('vault-a-item', '0')])).toEqual(['vault-c-item', 'vault-d-item', 'vault-e-item']);
    expect(pickNewest(moments, [], 1)).toEqual(['vault-a-item']);
    expect(pickNewest(undefined, undefined)).toEqual([]);
  });
});

describe('capture constants', () => {
  it('the reel viewport is 9:16 and captures 1080x1920 frames; the output and poster sizes are inside the bounds', () => {
    const { width, height, deviceScaleFactor } = VIEWPORTS.reel;
    expect([width * deviceScaleFactor, height * deviceScaleFactor]).toEqual([1080, 1920]);
    expect(VIDEO_BOUNDS.sizes).toContainEqual([OUTPUT_SIZE.width, OUTPUT_SIZE.height]);
    expect(validatePoster({ ...POSTER_SIZE, bytes: 1 })).toEqual([]);
  });
});
