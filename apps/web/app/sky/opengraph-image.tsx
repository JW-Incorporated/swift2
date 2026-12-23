import { renderSkyCard } from '@/lib/longlive/sky-card';
import { SKY_CARD } from '@/lib/longlive/sky-page';

// The Sky's own link preview: the galaxy, drawn from the model (docs/specs/2026-12-23-the-sky.md).
// Next wires this file into the page's `og:image`; the page's metadata names the same address for
// the Twitter card (`skyMeta`).
export const alt = SKY_CARD.alt;
export const size = { width: SKY_CARD.width, height: SKY_CARD.height };
export const contentType = 'image/png';

export default function Image() {
  return renderSkyCard();
}
