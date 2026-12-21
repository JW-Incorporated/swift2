// Rule 6b (docs/marketing/social-strategy.md): a post about a site story links the
// story's own page, the address search engines index, never `?item=`.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { checkSeriesLink, checkStoryLink } from './check-drafts.mjs';
import { eraPagesForEraLinks, storyPagesForItemLinks } from './lib/site-item-reference.mjs';
import { SERIES_BARE_NAME, SERIES_PAGE } from './lib/blank-spaces-series.mjs';
import { reelItem } from './lib/reel-test-item.ts';

const ID = 'vault-tloas-hey-its-taylor-swift-taylor-files-to-trademark-her-voice-and';
const SLUG = 'showgirl-voice-trademark-filings-us';
const PAGE = `https://www.longlivets.com/story/${SLUG}`;
const LIVE = 'e1e8eb7b-337d-4187-8c9d-e11d60017f1a';
const draft = (body: string) => ({ platform: 'x', body });

describe('checkStoryLink (real corpus)', () => {
  it('fails a ?item= link to a site story, by id or by slug, and names the page to paste', async () => {
    for (const name of [ID, SLUG]) {
      const findings = await checkStoryLink(draft(`she did it https://www.longlivets.com/?item=${name}&utm_source=x&utm_medium=social`));
      expect(findings).toHaveLength(1);
      expect(findings[0]).toContain(`"?item=${name}"`);
      expect(findings[0]).toContain(`Link ${PAGE} instead`);
      expect(findings[0].startsWith('WARNING')).toBe(false);
    }
  });

  it('fails an ?era= link to an era and names its era page; an id that is no era is left alone', async () => {
    const findings = await checkStoryLink(draft('the whole era https://www.longlivets.com/?era=tloas&utm_source=x&utm_medium=social'));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toContain('"?era=tloas"');
    expect(findings[0]).toContain('Link the era\'s own page https://www.longlivets.com/era/tloas instead');
    expect(await checkStoryLink(draft('https://www.longlivets.com/?era=no-such-era'))).toEqual([]);
    expect(await eraPagesForEraLinks('longlivets.com/?era=1989 and https://www.longlivets.com/?era=1989&utm_source=x')).toEqual([{ id: '1989', page: 'https://www.longlivets.com/era/1989' }]);
  });

  it('passes the story page itself, an era page, live news and lens links, and a caption with no link', async () => {
    for (const body of [
      `${PAGE}?utm_source=x&utm_medium=social`,
      `https://www.longlivets.com/?item=${LIVE}&utm_source=x`,
      'https://www.longlivets.com/era/tloas?utm_source=x',
      'https://www.longlivets.com/?lens=hidden-clues',
      'all of it lives at longlivets.com',
    ]) {
      expect(await checkStoryLink(draft(body))).toEqual([]);
    }
  });

  it('passes a ?item= name that opens nothing (not a story, so no page to point at)', async () => {
    expect(await checkStoryLink(draft('https://www.longlivets.com/?item=vault-tloas-no-such-moment'))).toEqual([]);
  });

  it('reports each linked story once', async () => {
    const body = `https://www.longlivets.com/?item=${ID} and again longlivets.com/?item=${ID}&utm_source=x`;
    expect(await storyPagesForItemLinks(body)).toEqual([{ name: ID, page: PAGE }]);
  });
});

describe('checkSeriesLink (Blank Spaces reels)', () => {
  const series = (reelId: string, body: string) => reelItem({ reelId, body });

  it('fails a new series reel that names only the bare site, and passes one that links the series page', () => {
    const bare = checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', 'you can see it to scale at longlivets.com'));
    expect(bare).toHaveLength(1);
    expect(bare[0]).toContain(SERIES_PAGE);
    expect(checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', `every chapter to scale: ${SERIES_PAGE}`))).toEqual([]);
    expect(checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', 'longlivets.com/?lens=love-story&utm_source=facebook'))).toEqual([]);
    expect(checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', 'longlivets.com/?lens=love-story-two'))).toHaveLength(1);
  });

  it('names the indexable /blank-spaces page as the one to use, and passes it with or without a utm tag', () => {
    expect(SERIES_PAGE).toBe('https://www.longlivets.com/blank-spaces');
    const bare = checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', 'longlivets.com'));
    expect(bare[0]).toContain('https://www.longlivets.com/blank-spaces');
    expect(bare[0]).not.toContain('?lens=');
    for (const body of ['https://www.longlivets.com/blank-spaces', 'longlivets.com/blank-spaces?utm_source=facebook', 'see longlivets.com/blank-spaces.']) {
      expect(checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', body)), body).toEqual([]);
    }
    expect(checkSeriesLink(series('blank-spaces-rel-lautner-2027-02-01', 'longlivets.com/blank-spaces-two'))).toHaveLength(1);
  });

  it('leaves other reels alone, and every caption staged before the rule as it was signed', () => {
    expect(checkSeriesLink(series('twelve-worlds', 'longlivets.com'))).toEqual([]);
    const staged = readdirSync('social/scheduled').filter((f) => f.startsWith('blank-spaces') && f.endsWith('.json'));
    expect(staged.length).toBeGreaterThan(0);
    for (const file of staged) {
      const item = JSON.parse(readFileSync(`social/scheduled/${file}`, 'utf8'));
      expect(SERIES_BARE_NAME, file).toContain(item.reelId);
      expect(checkSeriesLink(item), file).toEqual([]);
    }
  });
});
