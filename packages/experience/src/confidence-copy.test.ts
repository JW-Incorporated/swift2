import { describe, expect, it } from 'vitest';
import {
  CONFIDENCE_BANNER,
  confidenceLabel,
  confidenceQualifier,
  qualifiedHeadline,
} from './confidence-copy';
import { CONFIRMED_TIER, type Confidence } from './types';

const SUB_CONFIRMED = Object.entries(CONFIDENCE_BANNER) as [Confidence, { label: string }][];

describe('confidence copy', () => {
  it('gives every claim below the confirmed tier a label and a one-word qualifier', () => {
    expect(SUB_CONFIRMED.length).toBeGreaterThanOrEqual(6);
    for (const [confidence, { label }] of SUB_CONFIRMED) {
      expect(CONFIRMED_TIER.has(confidence)).toBe(false);
      expect(label.length).toBeGreaterThan(0);
      expect(confidenceLabel(confidence)).toBe(label);
      expect(confidenceQualifier(confidence)).toBe(
        confidence === 'disproven' ? 'Debunked' : 'Unconfirmed',
      );
    }
  });

  it('gives an established fact, or a moment with no confidence, neither', () => {
    for (const confidence of [...CONFIRMED_TIER, undefined]) {
      expect(confidenceLabel(confidence)).toBeUndefined();
      expect(confidenceQualifier(confidence)).toBeUndefined();
      expect(qualifiedHeadline({ title: 'A headline', confidence })).toBe('A headline');
    }
  });

  it('puts the qualifier in front of a headline, where truncation cannot reach it', () => {
    expect(qualifiedHeadline({ title: 'A tent', confidence: 'reputable_reporting' })).toBe(
      'Unconfirmed: A tent',
    );
    expect(qualifiedHeadline({ title: 'A tent', confidence: 'plausible' })).toBe(
      'Unconfirmed: A tent',
    );
    expect(qualifiedHeadline({ title: 'A tent', confidence: 'disproven' })).toBe(
      'Debunked: A tent',
    );
  });
});
