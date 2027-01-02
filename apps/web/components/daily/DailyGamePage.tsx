import Link from 'next/link';
import { vaultStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { SiteHeader, SkipLink, eyebrow, textLink } from '@/components/findable/shared';
import { SupporterInvite } from '@/components/supporter/SupporterPage';
import { DAILY_GAME_NAME, DAILY_MAX_TRIES } from '@/lib/longlive/daily-game';
import type { SealedDay } from '@/lib/longlive/daily-game-state';
import { BLANK_SPACES_PATH } from '@/lib/longlive/findable-paths';
import { DailyGame } from './DailyGame';
import { MARK_COLOUR, MARK_WORD } from './marks';

// The page around Long Story Short (`/daily`, docs/specs/2026-12-23-daily-game.md). The words
// are server HTML, in the Threads vault's gold on charcoal: the game runs across every era, so
// it wears none of them until a card is revealed. Only the board itself is client code.

const RULES: [keyof typeof MARK_WORD, string][] = [
  ['hit', 'the moment is exactly where it belongs, and stays there.'],
  ['near', 'it belongs one place up or down.'],
  ['miss', 'it belongs two or more places away.'],
];

export function DailyGamePage({ days }: { days: SealedDay[] }) {
  return (
    <div className="era-shell font-sans" style={vaultStyle()}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-xl px-4 pb-16 pt-6 sm:pt-12">
          <header className="text-center">
            <p className={eyebrow}>The Long Live daily · fan-made</p>
            <h1 className="mt-2 font-era text-balance text-[2.1rem] font-semibold leading-[1.05] tracking-tight sm:mt-3 sm:text-5xl">
              {DAILY_GAME_NAME}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)] sm:mt-3 sm:text-base">
              Five moments from Taylor Swift’s life and career, out of order. Put them in order,
              earliest first.
            </p>
          </header>

          <div className="mt-4 sm:mt-6">
            <DailyGame days={days} />
            <noscript>
              <p className="era-card mt-4 rounded-2xl border p-5 text-center text-sm">
                The game needs JavaScript to keep your board. Everything else on Long Live reads
                without it.
              </p>
            </noscript>
          </div>

          <section
            aria-labelledby="daily-how"
            className="mt-14 border-t border-[color:var(--era-line)] pt-8"
          >
            <h2 id="daily-how" className="font-era text-2xl font-semibold tracking-tight">
              How it works
            </h2>
            <ul className="mt-4 list-none space-y-3 p-0 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
              <li>
                Tap two moments to swap them, then check the order. You have {DAILY_MAX_TRIES}{' '}
                tries.
              </li>
              {RULES.map(([mark, meaning]) => (
                <li key={mark} className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="mt-0.5 h-5 w-5 shrink-0 rounded-[5px]"
                    style={{ background: MARK_COLOUR[mark] }}
                  />
                  <span>
                    <strong className="font-semibold text-[color:var(--era-ink)]">
                      {MARK_WORD[mark]}:
                    </strong>{' '}
                    {meaning}
                  </span>
                </li>
              ))}
              <li>
                One puzzle a day, the same five for everyone, new at your midnight. Mondays are
                landmarks years apart; by the weekend all five come from one stretch of her life.
              </li>
              <li>
                Every card is a story in the Long Live vault, confirmed and sourced. When the day is
                over each one links to its story, with the date.
              </li>
              <li>
                Your streak and results stay on this device. No account, nothing sent anywhere.
              </li>
            </ul>
            <p className="mt-6 text-sm text-[color:var(--era-ink-soft)]">
              Want to study first?{' '}
              <Link href="/" prefetch={false} className={textLink}>
                Walk the eras in the time machine
              </Link>{' '}
              or read{' '}
              <Link href={BLANK_SPACES_PATH} prefetch={false} className={textLink}>
                the Blank Spaces timeline
              </Link>
              .
            </p>
            <SupporterInvite />
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
