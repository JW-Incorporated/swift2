import { DAILY_GAME_NAME, DAILY_MAX_TRIES, isSolved, type Mark } from './daily-game';

// What a finished day of Long Story Short is called and how it is shared
// (docs/specs/2026-12-23-daily-game.md). Pure and dependency-free, as the rules are.

export const MARK_EMOJI: Record<Mark, string> = { hit: '🟩', near: '🟨', miss: '⬛' };

/** What a result is called. Song titles, never a line from one. */
export function resultTitle(tries: number | null): string {
  if (tries === null) return 'Begin Again';
  return (
    ['Mastermind', 'Fearless', 'Daylight', 'Out of the Woods'][tries - 1] ?? 'Out of the Woods'
  );
}

export function scoreLine(tries: number | null): string {
  return `${tries ?? 'X'}/${DAILY_MAX_TRIES}`;
}

/**
 * The text a player shares: the puzzle's number, the score and one row of squares per try.
 * It names no moment and no date, so it cannot spoil the day for whoever reads it.
 */
export function shareText(input: {
  number: number;
  rows: Mark[][];
  url: string;
  streak?: number;
}): string {
  const last = input.rows.at(-1);
  const tries = isSolved(last) ? input.rows.length : null;
  return [
    `${DAILY_GAME_NAME} #${input.number} ${scoreLine(tries)}`,
    ...input.rows.map((row) => row.map((mark) => MARK_EMOJI[mark]).join('')),
    ...(input.streak && input.streak > 1 ? [`${input.streak}-day streak`] : []),
    `Five Taylor Swift moments, one order (fan-made): ${input.url}`,
  ].join('\n');
}
