import { describe, expect, it } from 'vitest';
import {
  CARD_BARE_CEILING,
  CARD_MEDIA_MESSAGE,
  cardMediaRatchetFindings,
  isCardBare,
} from './card-media-ratchet.mjs';

const social = { platform: 'instagram', shortcode: 'Cabc123', label: 'A post' };
const video = { youtubeId: 'dQw4w9WgXcQ', title: 'A video' };
const photo = { url: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Photo.jpg' };

describe('isCardBare', () => {
  it('flags a moment whose only media is an Instagram embed', () => {
    expect(isCardBare({ moment: { socialPost: social } })).toBe(true);
    expect(isCardBare({ socialPost: social })).toBe(true);
  });

  it('does not flag a photo, a video, or a photo plus an embed', () => {
    expect(isCardBare({ moment: { photos: [photo] } })).toBe(false);
    expect(isCardBare({ moment: { video } })).toBe(false);
    expect(isCardBare({ moment: { photos: [photo], socialPost: social } })).toBe(false);
    expect(isCardBare({ moment: { video, socialPost: social } })).toBe(false);
  });

  it('leaves a moment with no media at all to the base gate', () => {
    expect(isCardBare({ moment: {} })).toBe(false);
  });
});

describe('cardMediaRatchetFindings', () => {
  const bare = { title: 'Only an embed', moment: { socialPost: social } };
  const ok = { title: 'Has a photo', moment: { photos: [photo] } };

  it('passes at the ceiling', () => {
    expect(cardMediaRatchetFindings([{ file: 'a.mjs', data: { items: [bare, ok] } }], { 'a.mjs': 1 })).toEqual([]);
  });

  it('fails a new bare moment with the card-media message and its title', () => {
    const findings = cardMediaRatchetFindings([{ file: 'a.mjs', data: { items: [bare] } }], {});
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain(CARD_MEDIA_MESSAGE);
    expect(findings[0].message).toContain('Only an embed');
  });

  it('fails until the ceiling is lowered when a row gains media', () => {
    const findings = cardMediaRatchetFindings([{ file: 'a.mjs', data: { items: [ok] } }], { 'a.mjs': 1 });
    expect(findings.map((f) => f.level)).toEqual(['error']);
    expect(findings[0].message).toContain('from 1 to 0');
  });

  it('the committed ceilings match the real seed corpus', async () => {
    const { readdirSync } = await import('node:fs');
    const { pathToFileURL } = await import('node:url');
    const { join } = await import('node:path');
    const dir = join(process.cwd(), 'supabase/seed/content');
    const loaded = [];
    for (const file of readdirSync(dir).filter((n) => n.endsWith('.mjs') && !n.startsWith('_')).sort())
      loaded.push({ file, data: (await import(pathToFileURL(join(dir, file)).href)).default });
    expect(cardMediaRatchetFindings(loaded, CARD_BARE_CEILING)).toEqual([]);
  });
});
