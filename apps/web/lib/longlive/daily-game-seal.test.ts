import { describe, expect, it } from 'vitest';

import { markGuess } from './daily-game';
import {
  answerFromChecks,
  boardKey,
  makeChecks,
  markByChecks,
  revealKey,
  seal,
  unseal,
} from './daily-game-seal';

const ANSWER = ['red-sells', 'tree-farm', 'six-nominations', 'white-gown', 'pink-dress'];

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

describe('place checks', () => {
  it('mark every one of the 120 orders exactly as the open answer would, on many days', () => {
    for (const day of ['2026-12-23', '2027-02-28', '2028-02-29', '2028-01-27']) {
      const { seed, checks } = makeChecks(day, ANSWER);
      for (const guess of permutations(ANSWER)) {
        expect(markByChecks(guess, checks, seed)).toEqual(markGuess(guess, ANSWER));
      }
    }
  });

  it('do not say the order: they are one number a card, and differ from day to day', () => {
    const one = makeChecks('2026-12-23', ANSWER);
    const two = makeChecks('2026-12-24', ANSWER);
    expect(Object.keys(one.checks).sort()).toEqual([...ANSWER].sort());
    expect(JSON.stringify(one.checks)).not.toEqual(JSON.stringify(two.checks));
    // The same day and answer always give the same checks: the puzzle is the same for everyone.
    expect(makeChecks('2026-12-23', ANSWER)).toEqual(one);
  });

  it('give the order back when asked for every card’s place, for the reveal after a loss', () => {
    const { seed, checks } = makeChecks('2027-03-10', ANSWER);
    expect(answerFromChecks([...ANSWER].reverse(), checks, seed)).toEqual(ANSWER);
    expect(answerFromChecks(ANSWER, { ...checks, 'tree-farm': 1 }, seed)).toBeUndefined();
    expect(answerFromChecks(ANSWER, {}, seed)).toBeUndefined();
  });

  it('mark a card they do not know as further away, never as right', () => {
    const { seed, checks } = makeChecks('2027-03-10', ANSWER);
    expect(markByChecks(['x', ...ANSWER.slice(1)], checks, seed)[0]).toBe('miss');
  });
});

describe('a sealed value', () => {
  const value = {
    title: 'A sculptural white Toni Matičevski gown opens the "Fortnight" video',
    dash: 'Red sells 1.2 million copies — the biggest week in a decade',
    emoji: '🟩',
    list: [1, 2, 3],
  };

  it('opens with its key, whatever characters it holds', () => {
    expect(unseal(seal(value, 'key'), 'key')).toEqual(value);
  });

  it('shows none of its words while sealed', () => {
    const sealed = seal(value, boardKey('2026-12-23'));
    expect(sealed).toMatch(/^[A-Za-z0-9+/=]+$/);
    for (const word of ['Toni', 'gown', 'Fortnight', 'million', 'decade', 'title']) {
      expect(sealed).not.toContain(word);
      expect(atob(sealed)).not.toContain(word);
    }
  });

  it('does not open with another key, or once damaged, and never throws', () => {
    const sealed = seal(value, revealKey('2026-12-23', ANSWER));
    expect(unseal(sealed, revealKey('2026-12-23', [...ANSWER].reverse()))).toBeUndefined();
    expect(unseal(sealed, revealKey('2026-12-24', ANSWER))).toBeUndefined();
    expect(unseal(sealed.slice(0, -8), revealKey('2026-12-23', ANSWER))).toBeUndefined();
    expect(unseal('', 'key')).toBeUndefined();
    expect(unseal('%%%', 'key')).toBeUndefined();
  });

  it('is the same text every time, so every visitor is sent the same page', () => {
    expect(seal(value, 'key')).toBe(seal(value, 'key'));
  });
});
