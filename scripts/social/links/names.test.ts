import { describe, expect, it } from 'vitest';
import { createEngine } from './engine.mjs';
import { ENTITIES, ONE_OF_A_KIND } from './entities.mjs';
import { live, vault } from './fixtures/stories';
import { buildVocabulary, mentions } from './vocabulary.mjs';

const vocabulary = buildVocabulary(['Fifteen', 'White Horse']);
const found = (title: string, body = '') => [...mentions({ title, lead: '', body }, vocabulary).keys()];

describe('a name that other people and places share', () => {
  it.each([
    'A lunch with actress Abigail Spencer', 'A lunch with actress Abigail', 'Abigail “Abby” Spencer at lunch', 'Abigail de Souza sings', 'Ellen Pompeo at the party',
    'A night at Wembley Arena', 'Wembley Park opens', 'A game at the Garden, TD Garden', 'Dressed as Cher Horowitz', 'A duet with Nelly Furtado', 'Nelly Korda wins in St. Louis',
    'Chanel West Coast wore a dress', 'Gucci Mane wore a coat', 'Ashish Vidyarthi wore a suit', 'Valentino Rossi wore a suit', 'Free People of Cuba wore red',
    'A show in Prince William County', 'A walk in Hyde Park, Chicago', 'Key Largo in spring', 'The Sundance Kid on TV', 'A talk with Mary Emma Stone', 'Paul Simon Cowell judges',
    'A trip to Grammy Museum Mississippi', 'Golfer Adam Scott wins', 'The Central Park Five in New York', 'Kimmel Center opens', 'CSI Miami, the episode',
  ])('joins nothing by "%s"', (title) => expect(found(title)).toEqual([]));

  it.each([
    ['Dinner with Abigail Anderson', 'Abigail Anderson'], ['Written for her best friend Abigail', 'Abigail Anderson'], ['Nelly, the rapper, joins her', 'Nelly'],
    ['In a Versace bodysuit', 'Versace'], ['Arrowhead fills for the Chiefs', 'Arrowhead Stadium'], ["The Victoria's Secret Fashion Show", "Victoria's Secret"], ['Wins at the CMAs', 'CMA Awards'],
  ])('reads "%s" as %s', (title, name) => expect(found(title)).toContain(name));

  it('takes a short name from the full one elsewhere in the story, unless the story has a namesake', () => {
    expect(found('A hug for Abigail', 'Abigail Anderson came too.')).toEqual(['Abigail Anderson']);
    expect(found('A hug for Abigail', 'In "Fifteen" Abigail is a friend; Abigail Spencer came too.')).toEqual(['Fifteen']);
  });

  it("does not take another artist's song for hers", () => {
    expect(found("She praised Chris Stapleton's hit \"White Horse\"")).toEqual(['Chris Stapleton']);
  });

  it('lists no one-word spelling as unmistakable unless it is one of a kind', () => {
    const bare = ENTITIES.flatMap(({ full }) => full).filter((spelling) => !/[ -]/.test(spelling));
    expect(bare.filter((spelling) => !ONE_OF_A_KIND.includes(spelling))).toEqual([]);
  });

  it('gives no pair for the actress', () => {
    const fifteen = vault('fifteen', '2008-11-11', 'Fifteen, written for her best friend Abigail');
    const lunch = live({ headline: 'Taylor lunches with actress Abigail Spencer', entities: ['Abigail Spencer'] });
    expect(createEngine({ archive: [fifteen], live: [lunch], vocabulary }).pairsFor(lunch)).toEqual({ pairs: [], refused: [] });
  });
});

describe('"the first" and "the last"', () => {
  const meets = vault('meets', '2013-11-13', 'Meets Karlie Kloss at a show');
  it.each(['Lunch with Kloss', 'Lunch with Karlie'])('claims no first when an earlier headline says "%s"', (title) => {
    const engine = createEngine({ archive: [vault('bare', '2012-01-01', title), meets], vocabulary });
    expect(engine.judge(meets, live()).sentence).not.toMatch(/first/);
    expect(createEngine({ archive: [meets], vocabulary }).judge(meets, live()).sentence).toMatch(/^The first Karlie Kloss story/);
  });
});
