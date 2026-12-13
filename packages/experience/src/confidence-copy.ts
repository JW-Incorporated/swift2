import { isSubConfirmed, type Confidence, type SubConfirmed } from './types';

// The words a claim below CONFIRMED_TIER (types.ts) wears, in one place, so a
// rumor never reads as fact wherever its headline is printed: the reader's
// chip and footer note, a list row, a page title, a link preview, a share card.
// Keyed by SubConfirmed (derived in types.ts from the same tuple as
// CONFIRMED_TIER), so moving a value across the tier is a compile error here,
// not a runtime undefined.
export const CONFIDENCE_BANNER: Record<SubConfirmed, { label: string; blurb: string }> = {
  reputable_reporting: {
    label: 'Reported — not confirmed',
    blurb: 'Press reporting. Not confirmed by Taylor, her team, or an official source.',
  },
  strong_fan_consensus: {
    label: 'Rumor — unconfirmed',
    blurb: 'Widely believed by fans, but never confirmed.',
  },
  plausible: {
    label: 'Rumor — unconfirmed',
    blurb: 'A plausible but unconfirmed claim.',
  },
  clowning: {
    label: 'Rumor — unconfirmed',
    blurb: 'Fans are joking-but-hoping. Nothing here is confirmed.',
  },
  disproven: {
    label: 'Debunked',
    blurb: 'This claim has been disproven.',
  },
  joke_meme: {
    label: 'Joke / meme — not a real claim',
    blurb: 'Circulating as a joke, not as fact.',
  },
};

/** The full label ("Reported — not confirmed"); undefined for an established fact. */
export function confidenceLabel(confidence: Confidence | undefined): string | undefined {
  return confidence && isSubConfirmed(confidence) ? CONFIDENCE_BANNER[confidence].label : undefined;
}

/** The one-word form for small places: a list row, a card, the front of a title. */
export type ConfidenceQualifier = 'Unconfirmed' | 'Debunked';

export function confidenceQualifier(
  confidence: Confidence | undefined,
): ConfidenceQualifier | undefined {
  if (!confidence || !isSubConfirmed(confidence)) return undefined;
  return confidence === 'disproven' ? 'Debunked' : 'Unconfirmed';
}

/**
 * A headline for a place that prints text only (a page title, a link preview,
 * structured data): the qualifier goes first, so no truncation can drop it.
 */
export function qualifiedHeadline(item: { title: string; confidence?: Confidence }): string {
  const qualifier = confidenceQualifier(item.confidence);
  return qualifier ? `${qualifier}: ${item.title}` : item.title;
}
