// Rule 6b (docs/marketing/social-strategy.md): a post about a site story links the
// story's own page, the address search engines index, never `?item=`.
import { describe, expect, it } from 'vitest';
import { checkStoryLink } from './check-drafts.mjs';
import { storyPagesForItemLinks } from './lib/site-item-reference.mjs';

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

  it('passes the story page itself, live news, era and lens links, and a caption with no link', async () => {
    for (const body of [
      `${PAGE}?utm_source=x&utm_medium=social`,
      `https://www.longlivets.com/?item=${LIVE}&utm_source=x`,
      'https://www.longlivets.com/?era=tloas&utm_source=x',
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
