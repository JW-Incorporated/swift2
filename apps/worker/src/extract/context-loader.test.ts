import { describe, expect, it } from 'vitest';
import { contentFilesOf } from './context-loader';

// A new story is its own file beside the era file (docs/decisions.md 2026-12-21). The news pipeline must read
// those too, or every newer story is missing from its era context and from the same-event gate.
describe('contentFilesOf', () => {
  const names = ['red.mjs', 'the-life-of-a-showgirl.2026-12-23-b.mjs', 'the-life-of-a-showgirl.mjs', '_example.mjs', 'the-life-of-a-showgirl.2026-12-22-a.mjs', 'the-life-of-a-showgirl.2026-12-22-a.mjs.orig'];

  it('takes the era file first, then its story files in date order', () => {
    expect(contentFilesOf('the-life-of-a-showgirl', names)).toEqual(['the-life-of-a-showgirl.mjs', 'the-life-of-a-showgirl.2026-12-22-a.mjs', 'the-life-of-a-showgirl.2026-12-23-b.mjs']);
  });

  it('takes nothing of another era', () => {
    expect(contentFilesOf('red', names)).toEqual(['red.mjs']);
    expect(contentFilesOf('lover', names)).toEqual([]);
  });

  it('reads the real seed folder', () => {
    expect(contentFilesOf('the-life-of-a-showgirl')[0]).toBe('the-life-of-a-showgirl.mjs');
  });
});
