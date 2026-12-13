import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadEngine, newestStories, toRecord } from './find-pairs.mjs';
import { vault } from './fixtures/stories';
import { readPosts, recentUse } from './recent-use.mjs';

const NOW = new Date('2026-12-13T12:00:00Z');
const write = (file: string, value: unknown) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, file.endsWith('.mjs') ? `export default ${JSON.stringify(value)};\n` : JSON.stringify(value));
};

describe('reading what we posted', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'links-posts-'));
  const [posted, queue] = [path.join(dir, 'posted'), path.join(dir, 'queue')];
  const post = (slug: string) => ({ body: `Look back.\nlonglivets.com/story/${slug}?utm_source=x`, campaign: `c:${slug}` });
  write(path.join(posted, 'new.json'), { ...post('fresh'), postedAt: '2026-11-20T00:00:00Z' });
  write(path.join(posted, 'old.json'), { ...post('stale'), postedAt: '2026-09-01T00:00:00Z' });
  write(path.join(queue, 'next.json'), post('waiting'));
  write(path.join(queue, 'notes.txt'), 'not a post');
  const posts = readPosts([posted, queue], NOW);
  const used = (slug: string) => recentUse(vault(slug, '2014-01-01', 'A walk'), posts);

  it('counts the last 60 days and everything still in the queue', () => {
    expect([used('fresh'), used('stale'), used('waiting')]).toEqual(['c:fresh', null, 'c:waiting']);
    expect(posts.map(({ queued }: { queued: boolean }) => queued)).toEqual([false, true]);
  });

  it('knows a story by its link, its campaign or the words of its headline', () => {
    const meets = vault('meets-kloss', '2013-11-13', "Meets Karlie Kloss at the Victoria's Secret Fashion Show");
    const other = { queued: false, item: null, campaign: 'a', words: new Set<string>() };
    expect(recentUse(meets, [{ ...other, item: 'meets-kloss' }])).toBe('a');
    expect(recentUse(meets, [{ ...other, campaign: 'then-now:meets-kloss' }])).toBe('then-now:meets-kloss');
    expect(recentUse(meets, [{ ...other, words: new Set(['karlie', 'kloss', 'victoria', 'secret', 'fashion']) }])).toBe('a');
    expect(recentUse(meets, [{ ...other, words: new Set(['karlie', 'kloss']) }])).toBeNull();
  });
});

type Story = { title: string; hold: string | null };
type Pair = { sentence: string; older: Story; newer: Story; refused: string | null };

describe('a fixed archive, from files to records', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'links-seed-'));
  const { songs, vault: items, live: feed } = JSON.parse(readFileSync(new URL('./fixtures/stories.json', import.meta.url), 'utf8'));
  const postDirs = [path.join(root, 'posted'), path.join(root, 'queue')];
  const load = async (looks: unknown = {}) => {
    const { engine, archive, live: news } = await loadEngine({ liveFile: path.join(root, 'feed.json'), now: NOW, seedRoot: root, postDirs, looks, clues: [], threads: [] });
    const pairs: Pair[] = [...news, ...newestStories(archive, 6)].flatMap((story) => engine.pairsFor(story).pairs);
    return { engine, archive, news, pairs };
  };
  let loaded: Awaited<ReturnType<typeof load>>;

  beforeAll(async () => {
    write(path.join(root, 'content', 'debut.mjs'), { eraSlug: 'debut', items });
    write(path.join(root, 'tracks', 'debut.mjs'), { tracks: songs.map((trackTitle: string) => ({ trackTitle })) });
    write(path.join(root, 'feed.json'), { items: feed });
    write(path.join(postDirs[0], 'one.json'), { body: 'longlivets.com/story/opening-brad-paisleys-bonfires-amplifiers-fall-leg', postedAt: '2026-12-01T00:00:00Z' });
    mkdirSync(postDirs[1]);
    loaded = await load();
  });

  it('finds exactly these pairs, in these words', () => {
    expect(loaded.pairs.map(({ sentence }) => sentence)).toMatchInlineSnapshot(`
      [
        "The first “Our Song” story in our archive is “‘Our Song’ hits number one” (December 22, 2007); about 19 years later comes “Taylor returns to the CMA Awards stage after 13 years, performing a Toy Story 5 song and a bit of ‘Our Song’” (reported by Rolling Stone, November 18, 2026).",
        "Before “Karlie Kloss back beside Taylor, this time in the Arrowhead suite” (November 8, 2026), the last Karlie Kloss story in our archive was “A California road trip with new best friend Karlie Kloss” (March 6, 2014), more than 12 years earlier.",
        "The first Karlie Kloss story in our archive is “Meets Karlie Kloss at the Victoria’s Secret Fashion Show” (November 13, 2013); about 13 years later comes “Karlie Kloss back beside Taylor, this time in the Arrowhead suite” (November 8, 2026).",
        "The first Abigail story in our archive is “Fifteen, written for her best friend Abigail” (November 11, 2008); about 18 years later comes “At a Toy Story 5 screening, Taylor tells the room about Abigail” (November 1, 2026).",
        "The first Julien Macdonald story in our archive is “A gold Julien Macdonald gown, altered with a hidden message” (November 24, 2013); about 6 years later comes “A shimmering green Julien Macdonald gown at the 2019 AMAs” (November 24, 2019).",
      ]
    `);
  });

  it('refuses the rest for these reasons', () => {
    const { archive, news } = loaded;
    expect(Object.fromEntries([...archive, ...news].filter(({ hold }: Story) => hold).map(({ title, hold }: Story) => [title, hold]))).toMatchInlineSnapshot(`
      {
        "Hosting SNL — and writing her own monologue": "past relationship, named in the body or a photo",
        "Taylor Swift seen with Karlie Kloss in her Chiefs game box at Arrowhead Stadium": "unconfirmed",
        "The "Blank Space" castle heads to auction — Oheka Castle goes up for sale Oct. 27": "the headline looks ahead, so it may be out of date",
      }
    `);
    const paisley = newestStories(archive, 6).find(({ title }: Story) => /inducts/.test(title));
    expect(loaded.engine.pairsFor(paisley)).toMatchObject({ pairs: [], refused: [{ refused: expect.stringMatching(/in a post of the last 60 days/) }] });
  });

  it('gives no pair for the actress who shares a first name', () => {
    expect(loaded.engine.pairsFor(loaded.news.find(({ title }: Story) => /Spencer/.test(title)))).toEqual({ pairs: [], refused: [] });
  });

  it('marks a record ready only when both photos are approved', async () => {
    expect(loaded.pairs.map(toRecord).every(({ ready }: { ready: boolean }) => !ready)).toBe(true);
    const [first] = loaded.pairs.map(toRecord);
    const looks = Object.fromEntries([first.then, first.now].map(({ photoCheck, slug, id }) => [photoCheck.url, { ok: true, why: 'a clear picture', stories: [slug ?? id] }]));
    const [again] = (await load(looks)).pairs.map(toRecord);
    expect(again).toMatchObject({ ready: true, sentence: first.sentence, then: { photo: { url: first.then.photoCheck.url } }, now: { photo: { url: first.now.photoCheck.url } } });
  });
});
