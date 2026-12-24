import { describe, expect, it } from 'vitest';

import { ANSWER, DAY, answer, fresh, play } from './daily-game.fixture';
import { revealKey, seal } from './daily-game-seal';
import { emptyStats, parseSave, revealOf, type DailySave } from './daily-game-state';

// What comes back from localStorage and from a sealed value: text a device can have altered.

describe('what storage holds', () => {
  it('round-trips a day in progress', () => {
    const save = play(fresh(), ['a', 'c', 'b', 'e', 'd']);
    expect(parseSave(JSON.stringify(save))).toEqual(save);
  });

  it('reads anything unreadable as an empty record, and never throws', () => {
    const empty = { v: 1, stats: emptyStats() };
    for (const raw of [
      null,
      undefined,
      '',
      'not json',
      '[]',
      '42',
      '{"v":2}',
      '{"v":1,"stats":"x"}',
    ]) {
      expect(parseSave(raw)).toEqual(empty);
    }
  });

  it('drops a board that does not add up, and keeps the record beside it', () => {
    const save = play(fresh(), ANSWER);
    const broken = (change: (copy: DailySave) => void) => {
      const copy = JSON.parse(JSON.stringify(save)) as DailySave;
      change(copy);
      return parseSave(JSON.stringify(copy));
    };
    const cases = [
      broken((c) => void c.progress!.order.pop()),
      broken((c) => void (c.progress!.order[0] = 'zzz')),
      broken((c) => void (c.progress!.order[0] = c.progress!.order[1]!)),
      broken((c) => void c.progress!.guesses.push(ANSWER, ANSWER, ANSWER, ANSWER)),
      broken((c) => void (c.progress!.puzzle.day = 'tomorrow')),
      broken((c) => void c.progress!.puzzle.cards.pop()),
      broken((c) => void (c.progress!.puzzle.checks = {})),
      broken((c) => void (c.progress!.puzzle.reveal = '')),
    ];
    for (const parsed of cases) {
      expect(parsed.progress).toBeUndefined();
      expect(parsed.stats).toEqual(save.stats);
    }
  });

  it('only ever opens a link to the card’s own story page, and only colour values', () => {
    // A reveal sealed with the right key but altered contents, as a tampered device could hold.
    const revealWith = (change: Record<string, unknown>) => {
      const cards = answer().cards.map(({ slug, dateLabel, eraName, href, theme }, i) => ({
        slug,
        dateLabel,
        eraName,
        href,
        theme,
        ...(i === 0 ? change : {}),
      }));
      const won = play(fresh(), ANSWER);
      const tampered = seal(cards, revealKey(DAY, ANSWER));
      return revealOf({ ...won.progress!, puzzle: { ...won.progress!.puzzle, reveal: tampered } });
    };
    expect(revealWith({ href: 'https://evil.example/x' })).toBeUndefined();
    expect(revealWith({ href: 'javascript:alert(1)' })).toBeUndefined();
    expect(revealWith({ href: '/story/../api/x' })).toBeUndefined();
    expect(revealWith({ href: '/story/b' })).toBeUndefined();
    const themed = revealWith({
      theme: {
        '--era-bg': '#000',
        '--era-accent': 'url(https://evil.example)',
        color: 'red',
        '--era-ink': 'red;x:y',
      },
    });
    expect(themed?.[0]?.theme).toEqual({ '--era-bg': '#000' });
    // A reveal that will not open gives nothing, and does not throw.
    const won = play(fresh(), ANSWER);
    const junk = { ...won.progress!, puzzle: { ...won.progress!.puzzle, reveal: 'AAAA' } };
    expect(revealOf(junk)).toBeUndefined();
  });

  it('resets a record that does not add up', () => {
    const save = play(fresh(), ANSWER);
    const copy = JSON.parse(JSON.stringify(save));
    copy.stats.streak = -3;
    expect(parseSave(JSON.stringify(copy)).stats).toEqual(emptyStats());
  });
});
