import { describe, expect, it } from 'vitest';
import { findUnsupportedOscarNomination } from './current-item-oscar-status';
import { evaluateCurrentItemWriting } from './current-item-writing';

const FACTS = [
  'Taylor\'s "I Knew It, I Knew You" from Toy Story 5 has qualified in the Oscars Best Original Song race.',
  'Sixty-seven songs are eligible for the category this year.',
];
const find = (sentence: string, facts: readonly string[] = FACTS) => findUnsupportedOscarNomination([sentence], facts);

describe('a story that only qualified', () => {
  it.each([
    'Taylor is nominated for an Oscar.',
    'Taylor Swift earns an Oscar nomination for Best Original Song',
    'Taylor is officially an Oscar nominee.',
    'The song earned her first Oscar nomination.',
    'Taylor lands an Academy Award nod for her Toy Story 5 song.',
    'Her Toy Story 5 song is nominated for an Oscar.',
    'Taylor\'s "I Knew It, I Knew You" from Toy Story 5 is nominated for an Oscar',
    "Taylor's 'I Knew It, I Knew You' is nominated for the Best Original Song Oscar",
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
    'If she is nominated for an Oscar, it is her first.',
    'The list comes out before any song is nominated for an Oscar.',
    'The Golden Globes nominated the same song, which now qualifies for the Oscars.',
    'The song is one step from an Oscar nomination.',
    'Taylor gets an Oscar nomination push from Disney.',
    'She has been nominated before; this time she qualified for the Oscars.',
    'The five songs nominated for Best Original Song will be announced January 22.',
    'Voters decide which songs get nominated for Best Original Song.',
    'One fan wrote that "she deserves to get nominated for an Oscar" after the list came out.',
    'One fan wrote, "She is nominated for an Oscar in my heart."',
    'Oscar-nominated composer Randy Newman wrote the score.',
    'Taylor and Oscar-nominated composer Randy Newman both qualified.',
    "Taylor's co-writer Jack Antonoff is nominated for an Oscar.",
  ])('leaves alone: %s', (sentence) => {
    expect(find(sentence)).toBeUndefined();
  });

  it('still fires when the facts give the nomination date or a nomination for another award', () => {
    const claim = 'Taylor is nominated for an Oscar.';
    expect(find(claim, [...FACTS, 'Nominations will be announced on January 21.'])).toBeDefined();
    expect(find(claim, [...FACTS, 'The song earned a Golden Globe nomination.'])).toBeDefined();
    expect(find(claim, [...FACTS, 'The song is also nominated for a Golden Globe.'])).toBeDefined();
  });

  it('needs a fact that something qualified for the Oscars', () => {
    expect(find('Taylor is nominated for an Oscar.', ['Taylor attended the Oscars.'])).toBeUndefined();
    expect(find('Taylor is nominated for an Oscar.', ['Her song is eligible for the 2027 Grammys.'])).toBeUndefined();
  });
});

describe('nomination day: a real nomination is never flagged', () => {
  const QUALIFIED_EARLIER = 'The song had qualified for the Oscars in November.';
  it.each<[string, string[]]>([
    ['the nomination fact does not say Oscar', ['The 98th Academy Awards nominations were announced Tuesday.', "Taylor's song earned a Best Original Song nomination.", 'The song had qualified in November.']],
    ['the same, with the earlier round named', ["Taylor's song earned a Best Original Song nomination.", QUALIFIED_EARLIER]],
    ['nominated', ["Taylor's song was nominated for Best Original Song on Thursday.", QUALIFIED_EARLIER]],
    ['a nod', ['Taylor picked up a nod for Best Original Song.', QUALIFIED_EARLIER]],
    ['a nominee', ['Taylor is a first-time nominee.', QUALIFIED_EARLIER]],
    ['up for', ['Taylor is up for Best Original Song.', QUALIFIED_EARLIER]],
    ['one of the five', ['Her song is one of the five in the Best Original Song race.', QUALIFIED_EARLIER]],
    ['after another award', ['After the Golden Globes, Taylor earned a Best Original Song nomination.', QUALIFIED_EARLIER]],
    ['two awards in one fact', ['Taylor now has Golden Globe and Oscar nominations for the song.', QUALIFIED_EARLIER]],
    ['the Academy nominated it', ['The Academy nominated five songs, including hers.', QUALIFIED_EARLIER]],
    ['someone else is nominated', ['Lady Gaga is nominated for Best Original Song.', QUALIFIED_EARLIER]],
  ])('%s', (_name, facts) => {
    for (const draft of ['Taylor Swift earns an Oscar nomination for Best Original Song', 'Taylor is nominated for an Oscar.', 'Taylor is now an Oscar nominee.']) {
      expect(find(draft, facts), draft).toBeUndefined();
    }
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
