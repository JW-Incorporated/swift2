import type { StoryShopLink, StoryShopSlot } from '@/lib/longlive/story-shop';
import { focusRing, textLink } from './classes';

// The shop slots on a story page (docs/specs/2026-12-24-affiliate.md): plain links in the era's
// theme, no script and nothing loaded from a shop. Who earns from the links is said before the
// first one, in the page's own text size. Rendered only when the page was handed a slot.

// `sponsored` marks a paid link for search engines and `nofollow` covers a direct one, as the
// reader's shop links already do. `noreferrer` keeps the story's address from the shop.
const SHOP_REL = 'nofollow sponsored noopener noreferrer';
const newTab = <span className="sr-only"> (opens in a new tab)</span>;

function AltLink({ alt }: { alt: StoryShopLink }) {
  return (
    <a
      href={alt.href}
      target="_blank"
      rel={SHOP_REL}
      className={`mt-1 inline-block py-1 text-sm text-[color:var(--era-ink-soft)] ${textLink}`}
    >
      Also at {alt.retailer}
      {newTab}
    </a>
  );
}

export function StoryShop({ slots }: { slots: readonly StoryShopSlot[] }) {
  return slots.map((slot) => {
    const headingId = `shop-${slot.kind}-heading`;
    return (
      <section
        key={slot.kind}
        aria-labelledby={headingId}
        data-story-shop={slot.kind}
        className="era-card mt-12 rounded-2xl border p-5"
      >
        <h2 id={headingId} className="font-era text-2xl font-semibold leading-snug">
          {slot.heading}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">{slot.intro}</p>
        {slot.disclosures.map((line) => (
          <p key={line} className="mt-2 text-sm leading-relaxed text-[color:var(--era-ink-soft)]">
            {line}
          </p>
        ))}
        <ul className="mt-3 list-none p-0">
          {slot.rows.map((row) => (
            <li
              key={row.key}
              className="border-t border-[color:var(--era-line)] py-2 first:border-t-0"
            >
              <a
                href={row.href}
                target="_blank"
                rel={SHOP_REL}
                className={`group flex min-h-11 flex-col justify-center gap-1 rounded-sm py-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${focusRing}`}
              >
                <span className="min-w-0">
                  <span className="block text-xs uppercase tracking-widest text-[color:var(--era-ink-soft)]">
                    {row.label}
                  </span>
                  <span className="mt-0.5 block text-base leading-snug underline decoration-[color:var(--era-line)] underline-offset-4 group-hover:decoration-[color:var(--era-accent)]">
                    {row.name}
                  </span>
                </span>
                {/* Under the name on a phone, where a column of its own would squeeze the name. */}
                <span className="flex gap-2 text-sm text-[color:var(--era-ink-soft)] sm:block sm:shrink-0 sm:text-right">
                  {row.price && <span className="text-[color:var(--era-ink)] sm:block">{row.price}</span>}
                  <span className="sm:block">{row.retailer}</span>
                  {newTab}
                </span>
              </a>
              {row.note && (
                <p className="mt-1 text-sm leading-snug text-[color:var(--era-ink-soft)]">{row.note}</p>
              )}
              {row.alt && <AltLink alt={row.alt} />}
            </li>
          ))}
        </ul>
      </section>
    );
  });
}
