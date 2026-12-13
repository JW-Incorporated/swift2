import { describe, expect, it } from 'vitest';
import { MAX_CHARS_PER_ARTICLE, articleText, stripHtml } from './article-html';

describe('stripHtml', () => {
  it('removes script/style blocks and tags, decodes entities, collapses whitespace', () => {
    const html = `<html><head><style>.a{color:red}</style></head><body>
      <script>trackStuff();</script>
      <h1>Taylor announces   new single</h1>
      <p>She said it&#39;s &quot;a surprise&quot; &amp; fans are thrilled.</p>
    </body></html>`;
    const text = stripHtml(html);
    expect(text).not.toContain('trackStuff');
    expect(text).not.toContain('color:red');
    expect(text).toContain('Taylor announces new single');
    expect(text).toContain(`a surprise" & fans are thrilled`);
  });

  it('strips html comments', () => {
    expect(stripHtml('<p>Real text<!-- hidden note --></p>')).toBe('Real text');
  });

  it('does not double-unescape: &amp;lt; stays the literal text &lt;', () => {
    expect(stripHtml('<p>Use &amp;lt;b&amp;gt; for bold</p>')).toBe('Use &lt;b&gt; for bold');
  });
});

describe('articleText', () => {
  const MENU = `<nav><ul>${'<li><a>Celebrity News</a></li>'.repeat(300)}</ul></nav>`;
  const para = (i: number) => `Taylor told the audience in city number ${i} that the new song was finished that week.`;
  const story = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => `<p>${para(from + i)}</p>`).join('');

  it('puts the article before the menu that used to fill the cut', () => {
    const html = `${MENU}<h1>Title</h1>${story(0, 30)}`;
    expect(stripHtml(html).slice(0, MAX_CHARS_PER_ARTICLE)).not.toContain(para(0));
    const text = articleText(html);
    expect(text.startsWith(`Title ${para(0)}`)).toBe(true);
    expect(text).toContain(para(29));
    expect(text.length).toBeLessThanOrEqual(MAX_CHARS_PER_ARTICLE);
  });

  it.each([
    ['one', '<h1>Taylor Swift&#8217;s New Song</h1>'],
    ['one after the site name', '<h1>Pop Daily</h1><h1 class="title"><span>Taylor Swift&#x2019;s</span> New Song</h1>'],
  ])('keeps the title of a long article with %s <h1>, spelled as its feed spells it', (_name, heading) => {
    const text = articleText(`${MENU}${heading}${story(0, 60)}`);
    expect(text).toContain(`Taylor Swift’s New Song ${para(0)}`);
    expect(text).not.toContain('Celebrity News');
  });

  it('decodes quotes and accents written as codes, but never into markup or a crash', () => {
    expect(articleText('<p>&#8220;Beyonc&#xE9;&#x27;s&#8221; &amp;lt; &#60; &#x3C; &#038; &#99999999; &#xFFFFFF;</p>')).toContain('“Beyoncé\'s” &lt; &#60; &#x3C; &#038; &#99999999; &#xFFFFFF;');
  });

  it('keeps subheadings, quotes and full-sentence list items in order, and leaves menu items and teaser headings out', () => {
    const html = `${story(0, 12)}<h3>Her Favorite Album</h3><blockquote>Right now, it has to be Folklore.</blockquote>
      <ul><li>The exhibition opens in Boston on April 10 next year.</li><li>Shopping</li></ul><h3>Ten Gifts Under $20</h3><div>ad</div>${story(12, 45)}`;
    const text = articleText(html);
    expect(text).toContain(`${para(11)} Her Favorite Album Right now, it has to be Folklore. The exhibition opens in Boston on April 10 next year. ${para(12)}`);
    expect(text).not.toContain('Shopping');
    expect(text).not.toContain('Ten Gifts');
  });

  it.each([200, 600])('keeps an article outside paragraphs, behind %i menu items and before reader comments', (items) => {
    const sentences = Array.from({ length: 30 }, (_, i) => para(i));
    const comments = Array.from({ length: 60 }, (_, i) => `<p>I think this is the best thing Taylor Swift has done since number ${i}.</p>`).join('');
    for (const menu of ['<li><a>Celebrity News</a></li>', '<a>Celebrity News</a>']) {
      for (const article of [sentences.join(' '), sentences.join('<br><br>'), sentences.map((text) => `<div>${text}</div>`).join('')]) {
        const text = articleText(`<div>${menu.repeat(items)}</div><div>${article}</div>${comments}`);
        expect(sentences.filter((sentence) => !text.includes(sentence))).toEqual([]);
      }
    }
  });

  it.each([
    ['hidden', '<div hidden>', true], ['aria-hidden', '<div aria-hidden="true">', true], ['display:none', '<div style="color:red; display: none">', true],
    ['a class named hidden', '<div class="ad hidden md:block">', false], ['aria-hidden="false"', '<div aria-hidden="false">', false],
  ])('handles a block marked with %s, nested blocks included', (_name, open, skipped) => {
    const text = articleText(`${open}<div><p>Sign up for our newsletter to get every story first.</p></div><p>We never share your address with anyone at all.</p></div>${story(0, 50)}`);
    expect(text.includes('Sign up')).toBe(!skipped);
    expect(text.includes('never share')).toBe(!skipped);
    expect(text).toContain(para(0));
  });

  it('reads paragraphs whose end tags are left out, and does not repeat one shown twice', () => {
    const text = articleText(`${MENU}${story(0, 45).replaceAll('</p>', '')}<div>footer</div>${story(0, 1)}`);
    expect(text).toContain(`${para(0)} ${para(1)}`);
    expect(text.split(para(0))).toHaveLength(2);
  });

  it.each([
    ['a meta tag', '<meta property="article:published_time" content="2024-03-05T10:00:00Z">'],
    ['JSON-LD', '<script type="application/ld+json">{"datePublished": "2024-03-05T10:00:00Z"}</script>'],
  ])('keeps the publish date from %s, so an old article is still recognised', (_name, tag) => {
    expect(articleText(`<head>${tag}</head>${MENU}${story(0, 45)}`)).toMatch(/^Published: 2024-03-05\. Taylor told/);
  });

  const ld = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const RELATED = { '@type': 'ItemList', itemListElement: [{ '@type': 'NewsArticle', datePublished: '2026-12-01' }] };
  it.each([
    ['the article object, not a newer related story before it', ld(RELATED) + ld({ '@graph': [{ '@type': 'WebPage', datePublished: '2020-01-01' }, { '@type': ['NewsArticle'], datePublished: '2024-03-05T10:00:00Z' }] }), '2024-03-05'],
    ['the article object, not an older related story', ld({ '@type': 'ItemList', itemListElement: [{ '@type': 'Article', datePublished: '2019-01-01' }] }) + ld([{ '@type': 'NewsArticle', datePublished: '2024-03-05' }]), '2024-03-05'],
    ['the earliest when no object is the article', '<script>x = [{"datePublished":"2026-12-01"},{"datePublished":"2024-03-05"}]</script>', '2024-03-05'],
    ['a valid date over an impossible or future one', '<meta property="article:published_time" content="2099-01-01"><script>x = [{"datePublished":"2024-02-31"},{"datePublished":"0000-00-00"},{"datePublished":"2024-03-05"}]</script>', '2024-03-05'],
    ['a date from broken JSON-LD', '<script type="application/ld+json">{"@type":"Article",, "datePublished": "2024-03-05"}</script>', '2024-03-05'],
    ['an old article object over a recent meta tag', '<meta property="article:published_time" content="2026-12-01">' + ld({ '@type': 'NewsArticle', datePublished: '2024-03-05' }), '2024-03-05'],
    ['a meta tag with content first', "<meta content='2024-03-05T09:00' property='article:published_time'>", '2024-03-05'],
  ])('dates the page by %s', (_name, head, day) => {
    expect(articleText(`${head}${story(0, 5)}`)).toMatch(new RegExp(`^Published: ${day}\\. `));
  });

  it('gives no date when the page has none it can trust', () => {
    expect(articleText(`<script>{"datePublished":"2099-01-01"}</script>${story(0, 5)}`)).toMatch(/^Taylor told/);
  });

  // The old reading took 11 to 15 seconds on 300 KB of these, and a hundred times that at 3 MB.
  it.each(['<svg ', '<!--', '<p ', '<', '<meta ', '<p>', '<p>a.</p>', '<h2>x</h2>', '<div hidden>', '<h1>x</h1>', '&#8217;', '<script type="application/ld+json">', '<script type="application/ld+json">[</script>', '"datePublished":"2024-01-01",'])('reads a 3 MB page of %s in seconds, not minutes', (part) => {
    const page = part.repeat(Math.floor(3_000_000 / part.length));
    const start = performance.now();
    articleText(page);
    expect(performance.now() - start).toBeLessThan(10_000);
  }, 60_000);
});

describe('articleText: half an emoji', () => {
  it('drops a lone half and keeps a whole pair', () => {
    const text = articleText('<p>Lone &#55357; half, pair &#55357;&#56832; whole.</p>');
    expect(text).toContain('Lone  half, pair \u{1F600} whole.');
    expect(text).not.toMatch(/\p{Surrogate}/u);
  });

  it('drops the half left where the cut falls', () => {
    const text = articleText(`<p>${'a'.repeat(MAX_CHARS_PER_ARTICLE - 1)}\u{1F600}</p>`);
    expect(text).toBe('a'.repeat(MAX_CHARS_PER_ARTICLE - 1));
  });
});
