import type { Mark } from '@/lib/longlive/daily-game';

// The three marks of Long Story Short, as colour plus a word: never colour alone.

export const MARK_WORD: Record<Mark, string> = {
  hit: 'In place',
  near: 'One away',
  miss: 'Further',
};

/** Fixed status colours, the same in every era theme: green must read as "right" on any page. */
export const MARK_COLOUR: Record<Mark, string> = {
  hit: '#5fc383',
  near: '#dbb94a',
  miss: '#4a4a58',
};

export function describeRow(row: Mark[]): string {
  const count = (mark: Mark) => row.filter((m) => m === mark).length;
  const parts = [`${count('hit')} in place`];
  if (count('near') > 0) parts.push(`${count('near')} one away`);
  if (count('miss') > 0) parts.push(`${count('miss')} further`);
  return parts.join(', ');
}

/** One row of squares per try, earliest position on the left: what the share text prints as emoji. */
export function TryRows({ rows, total }: { rows: Mark[][]; total: number }) {
  return (
    <ol aria-label="Your tries" className="flex list-none flex-col items-center gap-1.5 p-0">
      {Array.from({ length: total }, (_, t) => {
        const row = rows[t];
        return (
          <li
            key={t}
            aria-label={row ? `Try ${t + 1}: ${describeRow(row)}` : `Try ${t + 1}: not used`}
            className="flex gap-1.5"
          >
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="h-5 w-5 rounded-[5px] border border-[color:var(--era-line)]"
                style={
                  row
                    ? { background: MARK_COLOUR[row[i] ?? 'miss'], borderColor: 'transparent' }
                    : undefined
                }
              />
            ))}
          </li>
        );
      })}
    </ol>
  );
}
