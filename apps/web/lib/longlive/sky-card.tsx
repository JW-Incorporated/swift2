import { ImageResponse } from 'next/og';
import { skyData } from './sky';
import { SKY_CARD, skyCounts } from './sky-page';

// The Sky's link preview (docs/specs/2026-12-23-the-sky.md): the galaxy itself, drawn from the
// same model as the page, beside what it is. Colour and type only: no photograph, no lyric, and
// it says fan-made.

/** Half the side of the square the galaxy is drawn in, in model units: the canvas's own frame. */
const FRAME = 1090;
const STAR_RADIUS = [12, 7.5, 4.6] as const;
const NIGHT = '#07070d';
const GOLD = '#f3cf7a';
const INK = '#f3efe6';

/**
 * The glow is flat discs, not gradients: a smooth gradient over half the card is most of a PNG's
 * weight, and a link preview has to load at once. Each entry is how far a disc reaches and how
 * faint it is: an era's haze in glow radii, a star's halo in star radii.
 */
const HAZE: readonly (readonly [number, number])[] = [
  [0.9, 0.04],
  [0.5, 0.05],
];
const HALO: readonly (readonly [number, number])[] = [
  [3.2, 0.14],
  [2, 0.3],
];

export const SKY_CARD_KICKER = 'Fan-made · Long Live';
export const SKY_CARD_TITLE = 'Every story is a star';

export function skyCardSubtitle(): string {
  const counts = skyCounts();
  return `Taylor Swift’s whole career as one galaxy: ${counts.stories} stories, ${counts.eras} eras.`;
}

function Galaxy({ size }: { size: number }) {
  const data = skyData();
  // Only the brighter stars wear a halo: the faint ones are most of the sky, and most of its bytes.
  const bright = data.stars.filter((star) => star.m < 2);
  return (
    <svg width={size} height={size} viewBox={`${-FRAME} ${-FRAME} ${2 * FRAME} ${2 * FRAME}`}>
      {HAZE.flatMap(([reach, opacity]) =>
        data.eras.flatMap((era) =>
          Array.from({ length: era.glow.length / 3 }, (_, i) => (
            <circle
              key={`${reach}-${era.id}-${i}`}
              cx={era.glow[3 * i]}
              cy={era.glow[3 * i + 1]}
              r={era.glow[3 * i + 2]! * reach}
              fill={era.color}
              opacity={opacity}
            />
          )),
        ),
      )}
      {HALO.flatMap(([reach, opacity]) =>
        bright.map((star) => (
          <circle
            key={`halo-${reach}-${star.k}`}
            cx={star.x}
            cy={star.y}
            r={STAR_RADIUS[star.m] * reach}
            fill={data.eras[star.e]!.color}
            opacity={star.m === 0 ? opacity * 1.3 : opacity}
          />
        )),
      )}
      {data.stars.map((star) => (
        <circle
          key={star.k}
          cx={star.x}
          cy={star.y}
          r={STAR_RADIUS[star.m]}
          fill={star.m === 2 ? data.eras[star.e]!.color : '#ffffff'}
          opacity={star.m === 2 ? 0.95 : 1}
        />
      ))}
    </svg>
  );
}

export function renderSkyCard(headers?: Record<string, string>): ImageResponse {
  const { width, height } = SKY_CARD;
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        background: NIGHT,
      }}
    >
      <div style={{ display: 'flex', marginLeft: -20 }}>
        <Galaxy size={height} />
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          paddingRight: 64,
          paddingLeft: 16,
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: 24,
            fontWeight: 700,
            letterSpacing: 5,
            textTransform: 'uppercase',
            color: GOLD,
          }}
        >
          {SKY_CARD_KICKER}
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 86,
            fontWeight: 700,
            lineHeight: 1.02,
            color: INK,
            marginTop: 22,
          }}
        >
          {SKY_CARD_TITLE}
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 30,
            lineHeight: 1.3,
            color: '#c9c3b8',
            marginTop: 28,
          }}
        >
          {skyCardSubtitle()}
        </div>
        <div style={{ display: 'flex', fontSize: 24, color: GOLD, marginTop: 34 }}>
          longlivets.com/sky
        </div>
      </div>
    </div>,
    { width, height, headers },
  );
}
