import { describe, expect, it } from 'vitest';
import { findUnsupportedOscarNomination } from './current-item-oscar-status';
import { evaluateCurrentItemWriting } from './current-item-writing';

const FACTS = [
  'Taylor\'s "I Knew It, I Knew You" from Toy Story 5 has qualified in the Oscars Best Original Song race.',
  'Sixty-seven songs are eligible for the category this year.',
];
const find = (sentence: string, facts: readonly string[] = FACTS) => findUnsupportedOscarNomination([sentence], facts);

describe('findUnsupportedOscarNomination', () => {
  it.each([
    'Taylor is nominated for an Oscar.',
    'Taylor is officially an Oscar nominee.',
    'The song earned her first Oscar nomination.',
    'Taylor lands an Academy Award nod for her Toy Story 5 song.',
    'Her Oscar-nominated song closes the film.',
    'The song was nominated at the Oscars.',
    'Taylor\'s Toy Story 5 song is nominated for Best Original Song.',
    'After her Golden Globe nod, Taylor scored an Oscar nomination too.',
  ])('flags: %s', (sentence) => {
    expect(find(sentence)).toBeDefined();
  });

  it.each([
    'The song has qualified for the Oscars Best Original Song race.',
    'Taylor made the Oscar shortlist for Best Original Song.',
    'Oscar nominations will be announced in January.',
    'The song is not yet nominated for an Oscar.',
    'It could be nominated for an Oscar next month.',
    'The list comes out before any song is nominated for an Oscar.',
    'The Golden Globes nominated the same song, which now qualifies for the Oscars.',
    'The song is one step from an Oscar nomination.',
  ])('leaves alone: %s', (sentence) => {
    expect(find(sentence)).toBeUndefined();
  });

  it('is silent when a fact reports the nomination, or when nothing qualified for the Oscars', () => {
    const claim = 'Taylor is nominated for an Oscar.';
    expect(find(claim, [...FACTS, 'The song was nominated for an Oscar on Thursday.'])).toBeUndefined();
    expect(find(claim, ['Taylor attended the Oscars.'])).toBeUndefined();
    expect(find(claim, ['Her song is eligible for the 2027 Grammys.'])).toBeUndefined();
  });

  it('does not read a Golden Globe fact as an Oscar nomination', () => {
    const facts = [...FACTS, 'The song is also nominated for a Golden Globe.'];
    expect(find('Taylor is nominated for an Oscar.', facts)).toBeDefined();
    expect(find('There it is nominated for Best Original Song.', facts)).toBeUndefined();
  });
});

describe('the writing gate', () => {
  const check = (over: { headline?: string; lead?: string; body?: string }, options = { draft: true }) => {
    const result = evaluateCurrentItemWriting({ headline: 'Her song qualifies', lead: 'It qualified.', body: 'It is eligible.', sources: [], factClaims: FACTS, ...over }, options);
    return result.ok ? [] : result.reasons;
  };

  it.each(['headline', 'lead', 'body'])('stops a fresh draft whose %s says nominated', (field) => {
    expect(check({ [field]: 'Taylor is nominated for an Oscar.' })).toContain('oscar_not_nominated');
    expect(check({})).not.toContain('oscar_not_nominated');
  });

  it('never runs on a stored row', () => {
    expect(check({ lead: 'Taylor is nominated for an Oscar.' }, { draft: false })).not.toContain('oscar_not_nominated');
  });
});
