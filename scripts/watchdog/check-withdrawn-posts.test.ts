import { describe, expect, it } from 'vitest';
import { archive, carouselItem } from '../social/lib/carousel-test-item.ts';
import { evaluate } from './check-withdrawn-posts.mjs';

const carousel = (platform: string) => ({ file: `c--${platform}.json`, data: { ...carouselItem(), platform, url: `https://${platform}/c` } });
const reel = { file: 'r--instagram.json', data: { mediaKind: 'reel', platform: 'instagram', body: 'x', sources: ['vault-b'], url: 'https://ig/r' } };
const photo = { file: 'p.json', data: { mediaKind: 'photo', platform: 'instagram', body: 'see https://www.longlivets.com/?item=old-b', url: 'https://ig/p', facebookPostId: 'page_9' } };
const live = { file: 'l.json', data: { platform: 'x', body: 'longlivets.com/story/e1e8eb7b-337d-4187-8c9d-e11d60017f1a' } };
const records = [carousel('instagram'), carousel('facebook'), reel, photo, live];

/** The site when `stories` is all that is left of it. `old-b` is an earlier name of vault-b. */
function look(stories = archive(), extra: object = {}) {
  const ledger = { aliases: { 'old-b': 'vault-b' } as Record<string, string>, gone: { 'vault-b': { on: '2026-12-20', reason: 'it was wrong' } } };
  const names = { resolve: (n: string) => stories.find((s) => s.id === (ledger.aliases[n] ?? n)) ?? null };
  return evaluate({ records, names, ledger, stories, ...extra } as never);
}

describe('stories withdrawn or corrected after we posted', () => {
  it('is quiet while every story stands, and says what it could not check', () => {
    expect(look()).toMatchObject({ exitCode: 0, line: expect.stringContaining('1 post(s) about live news could not be checked') });
  });

  it('names every piece that used a withdrawn story, with all links, in one alert', () => {
    const { exitCode, body } = look(archive().filter((s) => s.id !== 'vault-b'));
    expect(exitCode).toBe(1);
    for (const text of ['https://instagram/c', 'https://facebook/c', 'https://ig/r', 'https://ig/p', 'https://www.facebook.com/page_9', 'withdrawn on 2026-12-20: it was wrong']) expect(body).toContain(text);
  });

  it('notices a correction on a carousel, once for each record', () => {
    const changed = archive();
    changed[2].title = 'The Red Tour opens in Dallas';
    changed[2].date.day = 14;
    const { exitCode, body } = look(changed);
    expect(exitCode).toBe(1);
    expect(body.split('https://instagram/c')).toHaveLength(2);
    expect(body).toContain('vault-c');
    expect(body).not.toContain('https://ig/r');
  });

  it('closes only when every piece is written down as handled', () => {
    const left = archive().filter((s) => s.id !== 'vault-b');
    const all = Object.fromEntries(records.map((r) => [r.file, '2026-12-21: taken down']));
    expect(look(left, { handled: all }).exitCode).toBe(0);
    expect(look(left, { handled: Object.fromEntries(Object.entries(all).filter(([f]) => f !== 'p.json')) }).exitCode).toBe(1);
  });
});
