import Link from 'next/link';
import { vaultStyle } from '@swift2/ui/reader/lib/theme';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { SiteHeader, SkipLink, buttonLink, eyebrow, textLink } from '@/components/findable/shared';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from '@/lib/longlive/daily-game';
import { SUPPORTER_PATH, supporterOffer, type SupporterOffer } from '@/lib/longlive/supporter';

// The supporter page (`/supporters`, docs/specs/2026-12-24-supporter.md). Server HTML only, in
// the vault's gold on charcoal. It asks once, plainly, and spends most of its words on what will
// never be for sale. Every sentence here is a promise or a disclosure: changing one changes
// what the site has told its fans, and the wording has a legal review before go-live.

/** What holds whether or not anyone tips. `{provider}` is the payment service's name. */
export const PROMISES: readonly string[] = [
  'Everything that is free today stays free. Nothing will be moved behind a payment.',
  'A tip buys nothing extra. Nobody who tips sees more, or sees it sooner, than anybody else.',
  'We never sell her words, her pictures or the news.',
  'We will not stop a page or a game to ask. This page and one line under the daily game are the only places that mention it.',
  'A tip is a gift to a fan project. It is not a charitable donation and it is not tax-deductible.',
  'You pay on {provider}’s own page, under its terms and its privacy policy. We never see your card details. {provider} tells us that a tip arrived, with the details you enter there.',
];

const heading = 'font-era text-2xl font-semibold tracking-tight';
const body =
  'mt-3 text-pretty text-sm leading-relaxed text-[color:var(--era-ink-soft)] sm:text-base';

export function SupporterPage({ offer }: { offer: SupporterOffer }) {
  return (
    <div className="era-shell font-sans" style={vaultStyle()}>
      <SkipLink />
      <SiteHeader />

      <main id="main-content" tabIndex={-1} className="focus:outline-none">
        <div className="mx-auto max-w-xl px-4 pb-16 pt-8 sm:pt-14">
          <header className="text-center">
            <p className={eyebrow}>Fan-made · not official</p>
            <h1 className="mt-3 font-era text-balance text-[2.1rem] font-semibold leading-[1.05] tracking-tight sm:text-5xl">
              Keep Long Live free
            </h1>
            <p className={`mx-auto max-w-md ${body}`}>
              Every era, every story and the daily game are free, with no account. That does not
              change. If you would like to help with the running costs, you can leave a tip.
            </p>
            <p className="mt-7">
              <a href={offer.url} rel="noopener noreferrer nofollow" className={buttonLink}>
                Leave a tip on {offer.provider}
              </a>
            </p>
            <p className="mt-3 text-xs text-[color:var(--era-ink-soft)]">
              Opens {offer.provider}. For adults only: please tip only if you are 18 or over.
            </p>
          </header>

          <section
            aria-labelledby="supporter-what"
            className="mt-12 border-t border-[color:var(--era-line)] pt-8"
          >
            <h2 id="supporter-what" className={heading}>
              What a tip does
            </h2>
            <p className={body}>
              Long Live is made by fans. It is not run, endorsed or paid for by Taylor Swift or
              anyone who works with her, and no money given here reaches her or her team. A tip goes
              towards hosting, the domain and the work of checking each story against its sources.
            </p>
          </section>

          <section
            aria-labelledby="supporter-true"
            className="mt-10 border-t border-[color:var(--era-line)] pt-8"
          >
            <h2 id="supporter-true" className={heading}>
              What stays true
            </h2>
            <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-relaxed text-[color:var(--era-ink-soft)] sm:text-base">
              {PROMISES.map((promise) => (
                <li key={promise}>{promise.replaceAll('{provider}', offer.provider)}</li>
              ))}
              <li>
                If a tip was a mistake, or came from someone under 18, tell us on{' '}
                <Link href="/support" prefetch={false} className={textLink}>
                  the support page
                </Link>{' '}
                and it is refunded.
              </li>
            </ul>
          </section>

          <p className="mt-10 text-sm text-[color:var(--era-ink-soft)]">
            Not today? That is fine.{' '}
            <Link href={DAILY_GAME_PATH} prefetch={false} className={textLink}>
              Play {DAILY_GAME_NAME}
            </Link>{' '}
            or{' '}
            <Link href="/" prefetch={false} className={textLink}>
              walk the eras in the time machine
            </Link>
            .
          </p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

/**
 * The one line that points at the page, under the daily game's rules: the place the fans who
 * come back already are. Nothing is rendered while the page is off.
 */
export function SupporterInvite({ offer = supporterOffer() }: { offer?: SupporterOffer | null }) {
  if (!offer) return null;
  return (
    <p className="mt-4 text-sm text-[color:var(--era-ink-soft)]">
      Long Live is free and made by fans.{' '}
      <Link href={SUPPORTER_PATH} prefetch={false} className={textLink}>
        How to help keep it that way
      </Link>
      .
    </p>
  );
}
