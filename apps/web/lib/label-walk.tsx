import { renderToStaticMarkup } from 'react-dom/server';

// Test helper, shared by app/story/[slug]/labels.test.tsx (the pages) and labels-reader.test.tsx
// (the reader): how they find a headline in rendered HTML and decide whether its qualifier is
// printed beside it.

/** `value` as React prints it in HTML (escaped the same way). */
export const text = (value: string) => renderToStaticMarkup(<>{value}</>);

const opening = (tag: string) => (tag === 'a' ? '<a ' : `<${tag}`);

/**
 * Every place `html` prints `title` and is missing the qualifier. A headline printed away from the
 * story's own page sits in a list row, or in a card that is one link or one button; the qualifier
 * must sit in the same row or card. `tags` are the elements that make such a block: the first that
 * encloses the headline wins, and a headline outside all of them counts as unlabelled.
 */
export function unlabelled(
  html: string,
  title: string,
  qualifier: string,
  tags: string[] = ['li', 'a'],
): string[] {
  const needle = text(title);
  const missing: string[] = [];
  for (let at = html.indexOf(needle); at !== -1; at = html.indexOf(needle, at + 1)) {
    const encloses = (tag: string) =>
      html.lastIndexOf(opening(tag), at) > html.lastIndexOf(`</${tag}>`, at);
    const tag = tags.find(encloses) ?? tags.at(-1)!;
    const start = html.lastIndexOf(opening(tag), at);
    const end = html.indexOf(`</${tag}>`, at);
    const block = start === -1 || end === -1 ? '' : html.slice(start, end);
    if (!block.includes(`data-qualifier="${qualifier}"`)) {
      missing.push(html.slice(Math.max(0, at - 80), at + needle.length + 20));
    }
  }
  return missing;
}
