// Turns a publisher's HTML page into the text handed to the extraction model (fetch-article-text.ts fetches it).
// A hostile or broken page can be 3 MB, so every pass here reads it forward once: a search for something that is
// not there must never be repeated from the next position.

/** Per-article cap so one long page cannot crowd out the rest of the prompt. */
export const MAX_CHARS_PER_ARTICLE = 4_000;

/** Every `open` … `close` span in page order. Once a closing tag is not found, its opening tag is ignored for the rest of the page. */
function* spans(html: string, open: RegExp, closeOf: (name: string) => string): Generator<{ start: number; inner: string; end: number }> {
  const closers = new Map<string, RegExp | null>();
  const opens = new RegExp(open.source, 'gi');
  for (let match = opens.exec(html); match; match = opens.exec(html)) {
    const name = match[1]!.toLowerCase();
    const closer = closers.has(name) ? closers.get(name) : new RegExp(closeOf(name), 'gi');
    if (!closer) continue;
    closer.lastIndex = opens.lastIndex;
    const close = closer.exec(html);
    closers.set(name, close && closer);
    if (!close) continue;
    yield { start: match.index, inner: html.slice(opens.lastIndex, close.index), end: closer.lastIndex };
    opens.lastIndex = closer.lastIndex;
  }
}

function without(html: string, open: RegExp, closeOf: (name: string) => string): string {
  const kept: string[] = [];
  let from = 0;
  for (const { start, end } of spans(html, open, closeOf)) {
    kept.push(html.slice(from, start));
    from = end;
  }
  return [...kept, html.slice(from)].join(' ');
}

function visibleHtml(html: string): string {
  return without(without(html, /<(!--)/, () => '-->'), /<(script|style|noscript|svg|head)(?=[\s>/])/, (name) => `</${name}>`);
}

/** Tags out, the handful of entities real article HTML uses decoded, whitespace collapsed. */
function textOf(html: string): string {
  const kept: string[] = [];
  let from = 0;
  for (let open = html.indexOf('<'); open >= 0; open = html.indexOf('<', from)) {
    const close = html.indexOf('>', open + 1);
    if (close < 0) break;
    kept.push(html.slice(from, open));
    from = close + 1;
  }
  // `&amp;` is decoded LAST so an escaped entity like `&amp;lt;` stays the
  // literal text `&lt;` instead of being double-unescaped to `<` (CodeQL
  // js/double-escaping).
  return [...kept, html.slice(from)].join(' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A whole page as visible text, menus included: no main-content detection. */
export function stripHtml(html: string): string {
  return textOf(visibleHtml(html));
}

/** Curly quotes, dashes and accents written as codes. `<`, `>` and `&` stay codes, so text never turns into markup. */
const LETTER_CODE = /&#(?:(0?39|[1-9]\d{2,4})|x(27|20[\da-f]{2}|[c-f][\da-f]));/gi;
const withLetters = (text: string) => text.replace(LETTER_CODE, (_code, decimal, hex) => String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16)));

const BLOCK_TAG = /<(\/?)(p|li|blockquote|h[1-6]|div|section|article|aside|main|footer|header|nav|form|table|tr|td|th|ul|ol|dl|dt|dd|figure|figcaption)(?=[\s>/])[^<>]{0,2000}>/gi;

/** Menus and link lists have no full stops. A run over 600 characters without one is a menu with a sentence behind it. */
function hasSentence(text: string): boolean {
  return text.split(/(?<=[.!?]["”’']?)\s+/)
    .some((part) => part.length >= 40 && part.length <= 600 && /[.!?]["”’']?$/.test(part));
}

/** Hidden by attribute or inline style. A class called "hidden" says nothing: many sites use it for one screen size only. */
function isHidden(tag: string): boolean {
  return /\saria-hidden\s*=\s*["']?true|\sstyle\s*=\s*["'][^"']*display\s*:\s*none/i.test(tag)
    || /\shidden(?=[\s=>/])/i.test(tag.replace(/"[^"]*"|'[^']*'/g, ''));
}

/** The page cut at every block tag, empty and hidden pieces left out. `tag` is the block a piece opens, '' for text after a closing tag. */
function piecesOf(visible: string): { tag: string; text: string }[] {
  const pieces: { tag: string; text: string }[] = [];
  let tag = '';
  let from = 0;
  let hiddenBy = '';
  let depth = 0;
  const add = (to: number) => {
    const text = hiddenBy ? '' : textOf(visible.slice(from, to));
    if (text) pieces.push({ tag, text });
  };
  for (const match of visible.matchAll(BLOCK_TAG)) {
    add(match.index);
    const name = match[2]!.toLowerCase();
    const closing = match[1] === '/';
    if (!hiddenBy && !closing && isHidden(match[0])) hiddenBy = name;
    if (name === hiddenBy) depth += closing ? -1 : 1;
    if (depth === 0) hiddenBy = '';
    tag = closing ? '' : name;
    from = match.index + match[0].length;
  }
  add(visible.length);
  return pieces;
}

/** Half an emoji: from a broken code, or where the cut falls. It is not valid text to send to a model. */
const LONE_HALF = /\p{Surrogate}/gu;

const isParagraph = (tag: string | undefined) => tag === 'p' || tag === 'blockquote';

/** A real calendar day, not in the future (a day of slack for time zones), as YYYY-MM-DD. */
function validDay(value: unknown): string | undefined {
  const day = typeof value === 'string' ? /^\s*(20\d\d-\d\d-\d\d)(?!\d)/.exec(value)?.[1] : undefined;
  const time = day ? Date.parse(`${day}T00:00:00Z`) : NaN;
  if (Number.isNaN(time) || time > Date.now() + 86_400_000) return undefined;
  return new Date(time).toISOString().slice(0, 10) === day ? day : undefined;
}

const earliest = (values: unknown[]): string | undefined => values.map(validDay).filter((day) => day !== undefined).sort()[0];

/** Publish dates of the article objects a page declares at the top level of its JSON-LD; related stories are nested deeper. */
function articleObjectDates(html: string): unknown[] {
  const dates: unknown[] = [];
  for (const { inner } of spans(html, /<(script)\b[^<>]{0,500}ld\+json[^<>]{0,500}>/, () => '</script>')) {
    try {
      const roots = [JSON.parse(inner)].flat();
      for (const node of roots.flatMap((root) => [root, ...[root?.['@graph'] ?? []].flat()])) {
        if (/Article|BlogPosting/.test(String(node?.['@type']))) dates.push(node.datePublished);
      }
    } catch {
      // Not valid JSON: the plain search in publishedDay still sees its dates.
    }
  }
  return dates;
}

/** The page's own publish date: the earliest of its meta tag and article objects, else the earliest anywhere. A related story must not make an old article look new. */
function publishedDay(html: string): string | undefined {
  const meta = [...html.matchAll(/<meta\b[^<>]{0,1000}>/gi)].map(([tag]) => tag)
    .filter((tag) => /\barticle:published_time\b/i.test(tag))
    .map((tag) => /\bcontent\s*=\s*["']?([^"'>]*)/i.exec(tag)?.[1]);
  return earliest([...meta, ...articleObjectDates(html)])
    ?? earliest([...html.matchAll(/"datePublished"\s{0,9}:\s{0,9}"([^"]{0,60})"/g)].map((match) => match[1]));
}

/**
 * The part of a page worth the per-article budget, in page order: the title, paragraphs, quotes, subheadings directly
 * above them, and any other block that holds a sentence (some sites put the article in bare `<div>`s). Menus used to
 * come first and push the article out of the cut. The whole page follows if there is room. The publish date goes on
 * top: the visible one sits among the menus, and an old article is recognised by it. The `<h1>` is the title the
 * outlet's feed carries, and the Tidewatch fact checker accepts a page only when it finds that title word for word.
 */
export function articleText(html: string): string {
  const visible = visibleHtml(html);
  const kept = new Set<string>();
  piecesOf(visible).forEach(({ tag, text }, i, pieces) => {
    if (tag === 'h1' || isParagraph(tag) || (/^h[2-4]$/.test(tag) && isParagraph(pieces[i + 1]?.tag)) || hasSentence(text)) kept.add(text);
  });
  const day = publishedDay(html);
  const text = withLetters(`${[...kept].join(' ')} ${textOf(visible)}`);
  return `${day ? `Published: ${day}. ` : ''}${text}`.slice(0, MAX_CHARS_PER_ARTICLE).replace(LONE_HALF, '').trim();
}
