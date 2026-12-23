import type { Metadata, Viewport } from 'next';
import { VAULT_THEME } from '@swift2/ui/reader/lib/theme';

import { DailyGamePage } from '@/components/daily/DailyGamePage';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from '@/lib/longlive/daily-game';
import { dailyPuzzleWindow } from '@/lib/longlive/daily-game-pool';
import { SITE_NAME } from '@/lib/longlive/page-meta';
import '@/lib/longlive/vault-wiring';

// Long Story Short, the daily game (docs/specs/2026-12-23-daily-game.md, docs/decisions.md
// 2026-12-23). Rendered per request like every page here (nonce CSP), from baked data only:
// the server's clock picks which days' puzzles to send, and nothing else is read.

export const viewport: Viewport = { themeColor: VAULT_THEME.bg, colorScheme: 'dark' };

const TITLE = `${DAILY_GAME_NAME}: the daily Taylor Swift timeline game — ${SITE_NAME}`;
const DESCRIPTION =
  'Five moments from Taylor Swift’s life and career, out of order. Put them in order in four tries. A new fan-made puzzle every day, free, no account.';

// The picture is this folder's `opengraph-image.tsx`, which Next adds to both previews.
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: DAILY_GAME_PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: 'website',
    siteName: SITE_NAME,
    url: DAILY_GAME_PATH,
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

export default function Page() {
  return <DailyGamePage puzzles={dailyPuzzleWindow(new Date())} />;
}
