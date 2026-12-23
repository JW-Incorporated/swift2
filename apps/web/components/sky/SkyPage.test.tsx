import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ERAS, confidenceQualifier } from '@swift2/experience';

import { BlankSpacesPage } from '@/components/findable/BlankSpacesPage';
import { EraPage } from '@/components/findable/EraPage';
import { StoryPage } from '@/components/findable/StoryPage';
import { text, unlabelled } from '@/lib/label-walk';
import { eraPageModel } from '@/lib/longlive/findable';
import { skyData } from '@/lib/longlive/sky';
import { stories, storyKey, storyPageModel } from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';
import { SkyPage } from './SkyPage';

// `/sky` with scripts off (docs/specs/2026-12-23-the-sky.md): the page is whole without the
// canvas, and the pages around it lead to it.

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(<TestHostProvider>{node}</TestHostProvider>);
const html = render(<SkyPage />);

describe('the Sky page without scripts', () => {
  it('says what it is and that it is fan-made', () => {
    expect(html).toContain('Every story is a star</h1>');
    expect(html).toContain('The Long Live sky · fan-made');
    expect(html).toContain('data-sky-waiting="waiting"');
    expect(html).not.toContain('Lighting');
    expect(html).toContain('<noscript>');
  });

  it('links every story with a page, exactly once', () => {
    const all = stories();
    expect(all.length).toBeGreaterThan(500);
    for (const item of all) {
      const link = `<a href="/story/${storyKey(item)}">`;
      expect(html.split(link).length - 1, storyKey(item)).toBe(1);
    }
    expect(html.match(/<a href="\/story\//g)).toHaveLength(all.length);
  });

  it('links every era page, and prints the eras from the centre of the spiral outward', () => {
    let last = -1;
    for (const era of ERAS) {
      const at = html.indexOf(` href="/era/${era.id}"`);
      expect(at, era.id).toBeGreaterThan(last);
      last = at;
    }
  });

  it('labels every sub-confirmed story beside its headline', () => {
    const marked = stories().filter((item) => confidenceQualifier(item.confidence));
    expect(marked.length).toBeGreaterThan(0);
    for (const item of marked) {
      // The headline as the sky prints it: without its quotations.
      const title = skyData().stars.find((star) => star.k === storyKey(item))!.t;
      expect(html).toContain(text(title));
      expect(
        unlabelled(html, title, confidenceQualifier(item.confidence)!),
        storyKey(item),
      ).toEqual([]);
    }
  });

  it('prints each date as the vault words it, and marks up a day only when the vault knows it', () => {
    const rough = skyData().stars.filter((star) => star.r);
    expect(rough.length).toBeGreaterThan(0);
    for (const star of rough) {
      expect(html, star.k).toContain(`<span>${text(star.l)}</span><a href="/story/${star.k}">`);
    }
    const exact = skyData().stars.find((star) => !star.r)!;
    expect(html).toContain(
      `<time dateTime="${exact.d}">${text(exact.l)}</time><a href="/story/${exact.k}">`,
    );
    expect(html.match(/<time /g)).toHaveLength(skyData().stars.length - rough.length);
  });

  it('prints no summary, so no quoted lyric rides in on one', () => {
    const quoted = stories().filter((item) => item.summary.length > 60);
    for (const item of quoted.slice(0, 150))
      expect(html.includes(text(item.summary)), storyKey(item)).toBe(false);
  });
});

describe('the ways in', () => {
  const story = stories()[0]!;

  it('a story page links to its own star', () => {
    const page = render(<StoryPage model={storyPageModel(story)} />);
    expect(page).toContain(` href="/sky#star=${storyKey(story)}"`);
  });

  it('an era page links to its stretch of the arm', () => {
    const page = render(<EraPage model={eraPageModel(ERAS[3]!)} />);
    expect(page).toContain(` href="/sky#era=${ERAS[3]!.id}"`);
  });

  it('the Blank Spaces page links to its constellation', () => {
    expect(render(<BlankSpacesPage />)).toContain(' href="/sky#thread=love-story"');
  });
});
