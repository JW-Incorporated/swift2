import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { archive, carouselItem } from '../social/lib/carousel-test-item.ts';
import { evaluate } from './check-withdrawn-posts.mjs';

type Stories = ReturnType<typeof archive>;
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

  it('knows a clue reel by its clue, and still names a clue that left the site', () => {
    const clueReel = { file: 'clue--instagram.json', data: { mediaKind: 'reel', platform: 'instagram', body: 'x', sources: ['clue-a', 'vault-a'], url: 'https://ig/clue' } };
    const ledger = { aliases: {}, gone: {} };
    const stories = archive();
    const names = { resolve: (n: string) => stories.find((s) => s.id === n) ?? null };
    const check = (clues: Set<string>) => evaluate({ records: [clueReel], names, ledger, stories, clues } as never);
    expect(check(new Set(['clue-a']))).toMatchObject({ exitCode: 0 });
    const { exitCode, body } = check(new Set(['clue-b']));
    expect(exitCode).toBe(1);
    expect(body).toContain('### `clue-a`\nno longer on the site');
    expect(body).not.toContain('`vault-a`');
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

  it.each([
    ['a typo put right in the headline', (a: Stories) => { a[2].title = 'The Red Tour opens in Ommaha'; a[2].lead = 'A sold-out crowd got 17 songs.'; }],
    ['a nicer headline', (a: Stories) => { a[2].title = 'Opening night: The Red Tour in Omaha'; }],
    ['a new rule about what we may post', (a: Stories) => { a[1].hold = 'politics'; a[2].hold = 'told by another story (x)'; }],
  ])('stays quiet after %s', (_n, change) => {
    const now = archive();
    change(now);
    expect(look(now).exitCode).toBe(0);
  });
  it.each([
    ['another number', (a: Stories) => { a[1].title = 'Fearless spends 10 weeks at No. 1'; a[1].lead = 'Ten weeks on top.'; }, '"11"'],
    ['a number put right in the summary only', (a: Stories) => { a[0].lead = 'She played ten songs. A crowd of roughly 50 heard them.'; a[0].body = 'Some say 60.'; }, '"60"'],
    ['another place', (a: Stories) => { a[2].title = 'The Red Tour opens in Dallas'; }, '"omaha"'],
    ['doubt about the story', (a: Stories) => { a[2].hold = 'unconfirmed (rumor)'; }, 'no longer confirmed'],
    ['a story told anew', (a: Stories) => { a[0].lead = 'Some 60 people on the shore.'; a[0].title = 'Willow Island'; }, 'reads very differently'],
  ])('speaks up after %s', (_n, change, message) => {
    const now = archive();
    change(now);
    expect(look(now)).toMatchObject({ exitCode: 1, body: expect.stringContaining(message) });
  });
  it('a check that cannot run opens an alert of its own and leaves the other one alone', () => {
    const step = readFileSync('.github/workflows/watchdog.yml', 'utf8').split('- name: Withdrawn or corrected stories we posted about')[1].split('- name:')[0];
    const broken = step.split('          else\n')[1].split('          fi\n')[0];
    expect(broken).toContain('upsert-alert.sh open "$GONE_SELF_TITLE"');
    expect(broken).toContain('exit 1');
    expect(broken).not.toContain('"$GONE_TITLE"');
    expect(step.split('          fi\n')[1]).toContain('upsert-alert.sh close "$GONE_SELF_TITLE"');
  });

  it('names a daily story while it is up, and forgets it after its 24 hours', () => {
    const data = { mediaKind: 'story', platform: 'instagram', sources: ['vault-b'], url: 'https://ig/s', postedAt: '2026-12-20T17:00:00Z' };
    const at = (now: string) => look(archive().filter((s) => s.id !== 'vault-b'), { records: [{ file: 's.json', data }], now: Date.parse(now) }).exitCode;
    expect([at('2026-12-21T16:00:00Z'), at('2026-12-21T18:00:00Z')]).toEqual([1, 0]);
  });

  it('closes only when every piece is written down as handled', () => {
    const left = archive().filter((s) => s.id !== 'vault-b');
    const all = Object.fromEntries(records.map((r) => [r.file, '2026-12-21: taken down']));
    expect(look(left, { handled: all }).exitCode).toBe(0);
    expect(look(left, { handled: Object.fromEntries(Object.entries(all).filter(([f]) => f !== 'p.json')) }).exitCode).toBe(1);
  });
});
