import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { detailVideoFor, heroVideoFor } from '@swift2/ui/reader/lib/video-affordance';

import { StoryPage } from '@/components/findable/StoryPage';
import { CONTENT } from '@/lib/longlive/content';
import { momentDay } from '@/lib/longlive/on-this-day-paths';
import { coverOf, storyKey, storyPageModel } from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';

// What the reader does with a script, a story page must offer without one: the reader embeds the
// Instagram post a moment is about and plays its video in place. The page links to both.

const html = (item: (typeof CONTENT)[number]) =>
  renderToStaticMarkup(
    <TestHostProvider>
      <StoryPage model={storyPageModel(coverOf(item) ?? item)} />
    </TestHostProvider>,
  );

describe('a story page links to its date in On This Day', () => {
  it('links the date page of every day-dated story, and none for a story known only to the month', () => {
    const dated = CONTENT.filter((item) => !coverOf(item) && momentDay(item));
    expect(dated.length).toBeGreaterThan(700);
    for (const item of dated.filter((_, i) => i % 25 === 0)) {
      const day = momentDay(item)!;
      expect(html(item), storyKey(item)).toContain(`href="/on-this-day/${day.slug}"`);
      expect(html(item)).toContain(`Everything else on ${day.label}`);
    }
    const undated = CONTENT.find((item) => !coverOf(item) && !momentDay(item))!;
    expect(html(undated)).not.toContain('/on-this-day/');
  });
});

describe('a story page links out to what the reader embeds', () => {
  it('links the Instagram post of every story built on one', () => {
    const built = CONTENT.filter((item) => item.socialPost);
    expect(built.length).toBeGreaterThan(0);
    for (const item of built) {
      const page = html(item);
      // A source may link the same post too; this is the link the page itself always gives.
      const link = new RegExp(
        `<a href="https://www\\.instagram\\.com/p/${item.socialPost!.shortcode}/" target="_blank" rel="noopener noreferrer"[^>]*>See the post on Instagram</a>`,
        'g',
      );
      expect(page.match(link), storyKey(item)).toHaveLength(1);
    }
    const plain = CONTENT.find((item) => !item.socialPost && !coverOf(item))!;
    expect(html(plain)).not.toContain('instagram.com/p/');
  });

  it('gives every video a plain link for a visitor without scripts, and only there', () => {
    const withVideo = CONTENT.filter((item) => heroVideoFor(item) ?? detailVideoFor(item)?.video);
    expect(withVideo.length).toBeGreaterThan(50);
    for (const item of withVideo) {
      const video = (heroVideoFor(item) ?? detailVideoFor(item)?.video)!;
      const page = html(item);
      const fallbacks = page.match(/<noscript>.*?<\/noscript>/gs) ?? [];
      const mine = fallbacks.filter((block) =>
        block.includes(`href="https://www.youtube.com/watch?v=${video.youtubeId}"`),
      );
      expect(mine, storyKey(item)).toHaveLength(1);
      expect(mine[0]).toContain('on YouTube');
      // Outside <noscript> the poster plays the video: no "Watch" link beside a working player.
      expect(page.replace(/<noscript>.*?<\/noscript>/gs, '')).not.toMatch(
        />Watch “[^<]*on YouTube<\/a>/,
      );
    }
  });
});
