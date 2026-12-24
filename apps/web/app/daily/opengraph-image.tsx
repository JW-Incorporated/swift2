import { ImageResponse } from 'next/og';

import { DAILY_GAME_NAME } from '@/lib/longlive/daily-game';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';

// The picture a shared `/daily` link unfurls with: the game's name over a solved board. It
// shows no moment and no date, so it is the same every day and spoils none of them.

export const alt = `${DAILY_GAME_NAME}: the daily Taylor Swift timeline game on Long Live (fan-made)`;
export const size = OG_IMAGE_SIZE;
export const contentType = 'image/png';

const ROWS = ['#dbb94a #4a4a58 #5fc383 #dbb94a #4a4a58', '#5fc383 #5fc383 #5fc383 #5fc383 #5fc383'];

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0b0b0f',
        padding: '70px',
      }}
    >
      <div
        style={{
          display: 'flex',
          fontSize: 28,
          fontWeight: 700,
          letterSpacing: 6,
          textTransform: 'uppercase',
          color: '#cba24d',
        }}
      >
        The Long Live daily · fan-made
      </div>
      <div
        style={{ display: 'flex', fontSize: 112, fontWeight: 700, color: '#f3efe6', marginTop: 22 }}
      >
        {DAILY_GAME_NAME}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 36 }}>
        {ROWS.map((row, r) => (
          <div key={r} style={{ display: 'flex', marginTop: r === 0 ? 0 : 14 }}>
            {row.split(' ').map((colour, i) => (
              <div
                key={i}
                style={{
                  width: 70,
                  height: 70,
                  borderRadius: 14,
                  background: colour,
                  marginLeft: i === 0 ? 0 : 14,
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', fontSize: 34, color: '#a3a1ad', marginTop: 40 }}>
        Five Taylor Swift moments. One order. New every day.
      </div>
    </div>,
    OG_IMAGE_SIZE,
  );
}
