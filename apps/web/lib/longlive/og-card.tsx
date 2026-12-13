import { ImageResponse } from 'next/og';

// Shared renderer behind both the static root `opengraph-image.tsx` (the
// homepage / no-feature fallback) and `app/api/og/route.tsx` (the
// lens/mode-aware cards). One layout, one palette — only the three copy
// lines change per card. Keeping this in one place is what makes the
// "cool feature only" fix (#social-strategy.md §2) a one-file change
// instead of two drifting copies.
export const OG_IMAGE_SIZE = { width: 1200, height: 630 };

export interface OgCardCopy {
  /** Small uppercase eyebrow line, e.g. "The Taylor Swift time machine". */
  kicker: string;
  /** The big line — the feature's own name (e.g. "The Decode"), never the
   * generic "Long Live" brand lockup once a real feature is known. */
  title: string;
  subtitle: string;
  /** "Reported — not confirmed" and the like, for a sub-confirmed moment: printed over everything else. */
  stamp?: string;
}

// A feature's name is a word or two; a moment's headline is a sentence, and so is its summary. The
// title steps down with its length and both are cut on a word, so neither can run into the other.
const TITLE_STEPS: [maxChars: number, fontSize: number][] = [
  [14, 148],
  [28, 110],
  [50, 84],
  [80, 62],
];
const TITLE_MIN_SIZE = 52;
const TITLE_MAX_CHARS = 110;
const SUBTITLE_MAX_CHARS = 130;

function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const space = head.lastIndexOf(' ');
  return `${(space > 0 ? head.slice(0, space) : text.slice(0, max)).replace(/[\s,;:.\-–—]+$/, '')}…`;
}

export interface OgCardLayout {
  title: string;
  titleSize: number;
  titleLineHeight: number;
  subtitle: string;
}

export function ogCardLayout(copy: OgCardCopy): OgCardLayout {
  const title = cut(copy.title, TITLE_MAX_CHARS);
  const step = TITLE_STEPS.find(([maxChars]) => title.length <= maxChars);
  const long = title.length > 28;
  return {
    title,
    titleSize: step ? step[1] : TITLE_MIN_SIZE,
    // A headline runs to two or three lines; a feature's name keeps the tight setting it always had.
    titleLineHeight: long ? 1.08 : 1,
    // Beside a feature's name the subtitle is one line of copy; under a headline it is cut to two lines.
    subtitle: long ? cut(copy.subtitle, SUBTITLE_MAX_CHARS) : copy.subtitle,
  };
}

export function renderOgCard(copy: OgCardCopy, headers?: Record<string, string>): ImageResponse {
  const { kicker, stamp } = copy;
  const { title, titleSize, titleLineHeight, subtitle } = ogCardLayout(copy);
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#2a1405',
        padding: '80px',
      }}
    >
      {stamp ? (
        <div
          style={{
            display: 'flex',
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: 4,
            textTransform: 'uppercase',
            color: '#2a1405',
            background: '#ffd45e',
            borderRadius: 999,
            padding: '10px 28px',
            marginBottom: 30,
          }}
        >
          {stamp}
        </div>
      ) : null}
      <div
        style={{
          display: 'flex',
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: 6,
          textTransform: 'uppercase',
          color: '#ffd45e',
          marginBottom: 28,
          textAlign: 'center',
        }}
      >
        {kicker}
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: titleSize,
          fontWeight: 700,
          color: '#ffe9d0',
          lineHeight: titleLineHeight,
          textAlign: 'center',
        }}
      >
        {title}
      </div>
      <div
        style={{
          display: 'flex',
          fontSize: 34,
          color: '#e2b587',
          marginTop: 36,
          textAlign: 'center',
        }}
      >
        {subtitle}
      </div>
    </div>,
    { ...OG_IMAGE_SIZE, headers },
  );
}

// The generic brand card — the bare homepage and any route with no
// distinctive feature to show. Unchanged from the original single card
// (docs #653 / #736), just given a name so both call sites share it.
export const DEFAULT_OG_COPY: OgCardCopy = {
  kicker: 'The Taylor Swift time machine',
  title: 'Long Live',
  subtitle: 'Real-time updates on her whole life, or step back into any era.',
};
