// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyKeyboardInset } from './keyboard-inset';

// #7269: `applyKeyboardInset(px > 0)` schedules a 60ms `setTimeout` whose
// callback dereferences `document`. Called under REAL timers it outlives the
// test, and when jsdom teardown wins that race (routinely, under CI's
// per-file worker load) the callback fires into a torn-down environment and
// vitest fails the whole run with an unhandled `ReferenceError: document is
// not defined` — every other test passing. Fake timers everywhere in this
// file keep that timer the runner's to discard in `afterEach`.
beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.body.removeAttribute('style');
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('applyKeyboardInset', () => {
  it('sets --keyboard-inset and body padding, clears on 0', () => {
    applyKeyboardInset(300);
    expect(document.documentElement.style.getPropertyValue('--keyboard-inset')).toBe('300px');
    expect(document.body.style.paddingBottom).toBe('300px');
    applyKeyboardInset(0);
    expect(document.documentElement.style.getPropertyValue('--keyboard-inset')).toBe('0px');
    expect(document.body.style.paddingBottom).toBe('');
  });
  it('scrolls the focused field into view once the keyboard is up', () => {
    vi.useFakeTimers();
    const ta = document.createElement('textarea');
    ta.scrollIntoView = vi.fn();
    document.body.appendChild(ta);
    ta.focus();
    applyKeyboardInset(300);
    vi.advanceTimersByTime(100);
    expect(ta.scrollIntoView).toHaveBeenCalled();
  });
  it('leaves no real timer behind to fire after the environment is gone', () => {
    applyKeyboardInset(300);
    // Throws rather than flakes if this file ever loses its fake timers: a real
    // `setTimeout` is not the runner's to count, let alone to drop (#7269).
    expect(vi.getTimerCount()).toBe(1);
    applyKeyboardInset(0);
    expect(vi.getTimerCount()).toBe(1);
  });
  it('ClownChat panels and composer read the var', () => {
    const src = readFileSync(resolve(process.cwd(), 'packages/ui/src/reader/clown/ClownChat.tsx'), 'utf8');
    expect(src).toContain('bottom-[var(--keyboard-inset,0px)]');
    expect(src).toContain('var(--keyboard-inset, 0px)');
  });
});
