import type { ReactNode } from 'react';

// The Sky's layout (docs/specs/2026-12-23-the-sky.md), shared by the waiting state and the
// canvas so nothing moves when the galaxy arrives. On a phone it is one column: the heading, the
// sky, then the card. On a wide screen the sky fills the left and everything else sits beside it.

/** The box the galaxy is drawn in: a square on a phone, most of the window's height on a desk. */
export const SKY_BOX =
  'relative aspect-square max-h-[82svh] w-full overflow-hidden bg-[#07070d] lg:aspect-auto lg:h-[min(calc(100svh-13rem),54rem)] lg:min-h-[26rem] lg:rounded-2xl lg:border lg:border-[color:var(--era-line)]';

export function SkyFrame({
  intro,
  sky,
  side,
}: {
  intro: ReactNode;
  sky: ReactNode;
  side?: ReactNode;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_23rem] lg:grid-rows-[auto_1fr] lg:gap-x-6 lg:px-4">
      <div className="lg:col-start-2 lg:row-start-1">{intro}</div>
      <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-1">{sky}</div>
      <div className="space-y-4 px-4 lg:col-start-2 lg:row-start-2 lg:px-0">{side}</div>
    </div>
  );
}
