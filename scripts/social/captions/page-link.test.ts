// The planners' captions end on the page the piece is about (docs/marketing/social-strategy.md Rule 6b): a story's own
// page, or an era's for a piece about one era. Real corpus: the seed names the pages.
import { describe, expect, it } from 'vitest';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { readSources } from '../lib/reel-judge.mjs';
import { reelItem } from '../lib/reel-test-item.ts';
import { carouselBriefs, loadPool } from '../formats/choose.mjs';
import { buildCarousel } from '../carousel/build.mjs';
import { briefOf, pageOf, signOff } from './brief.mjs';

const ID = 'vault-tloas-hey-its-taylor-swift-taylor-files-to-trademark-her-voice-and';
const PAGE = 'https://www.longlivets.com/story/showgirl-voice-trademark-filings-us';
const read = (ids: string[]) => readSources(ids, { siteText: async () => 'Title: t\nDate: 2025-10-03\nSummary: s', livePayload: async () => ({ items: [] }) } as never);

describe('the page a planner piece links', () => {
  it('an anniversary or a clue film ends on the page of its story, before the label', async () => {
    for (const sources of [[ID], ['clue-seven-palm-trees', ID]]) {
      const reel = reelItem({ format: sources.length > 1 ? 'clue-file' : 'on-this-day', sources });
      const { end } = (await briefOf(reel as never, { read } as never)) as { end: string };
      expect(end.split('\n')).toEqual([PAGE, signOff(reel as never)]);
    }
  });

  it('a site cut of one era ends on that era page, a clue alone on its era page, and live news alone names no page', async () => {
    expect(await pageOf(reelItem({ format: 'site-cut', madeWith: { structure: 'era', eras: ['1989'] }, sources: [ID] }) as never)).toBe('https://www.longlivets.com/era/1989');
    expect(await pageOf(reelItem({ format: 'site-cut', madeWith: { structure: 'versus', eras: ['1989', 'red'] }, sources: [ID] }) as never)).toBe(PAGE);
    expect(await pageOf(reelItem({ format: 'clue-file', sources: ['clue-1989-elevator-eighteen'] }) as never)).toBe('https://www.longlivets.com/era/1989');
    expect(await pageOf(reelItem({ sources: ['e1e8eb7b-337d-4187-8c9d-e11d60017f1a'] }) as never)).toBeNull();
    expect(signOff(reelItem() as never, null)).not.toMatch(/longlivets/);
  });

  it('a carousel links its era when all its stories share one, else its first story; its fact check reads past the link', async () => {
    const pool = await loadPool();
    const { briefs } = carouselBriefs('2026-12-17', { ...pool, history: { pieces: [] }, params: {} } as never) as unknown as { briefs: ({ captions: string[]; pieceId: string })[] };
    expect(briefs.length).toBeGreaterThan(0);
    for (const { captions, ...rest } of briefs) {
      const { item } = await buildCarousel({ ...rest, body: captions[0] } as never, { archive: pool.archive, render: async (slides: object[]) => slides.map((_, i) => Buffer.from(`p ${i}`)) } as never);
      const { end } = (await briefOf(item as never, { archive: pool.archive } as never)) as { end: string };
      const eras = new Set((item.slides as { kind: string; eraId: string }[]).filter((s) => s.kind === 'fact').map((s) => s.eraId));
      expect(end.split('\n')[0], rest.pieceId).toMatch(eras.size === 1 ? /^https:\/\/www\.longlivets\.com\/era\/[a-z0-9-]+$/ : /^https:\/\/www\.longlivets\.com\/story\/[a-z0-9-]+$/);
      expect(carouselFactIssues({ ...item, body: `i mean it\n\n${end}` }, pool.archive), rest.pieceId).toEqual([]);
      expect(carouselFactIssues({ ...item, body: 'i mean it\n\nhttps://www.longlivets.com/story/the-first-2099-night' }, pool.archive), rest.pieceId).toEqual([]);
      expect(carouselFactIssues({ ...item, body: 'i mean it\n\nhttps://www.longlivets.com/era/red—2099 was the year' }, pool.archive), rest.pieceId).toContain('the caption: the number 2099 is in none of the stories');
    }
  });
});
