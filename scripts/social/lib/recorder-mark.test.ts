import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { markRecorder, RECORDER_FLAG_KEY } from './recorder-mark.mjs';

describe('recorder mark', () => {
  it('uses the same key the site reads', () => {
    const site = readFileSync(new URL('../../../apps/web/lib/own-browser.ts', import.meta.url), 'utf8');
    expect(site).toContain(`RECORDER_FLAG_KEY = '${RECORDER_FLAG_KEY}'`);
  });

  it('plants the flag through an init script on the context', async () => {
    const addInitScript = vi.fn();
    await markRecorder({ addInitScript });
    expect(addInitScript).toHaveBeenCalledWith(expect.any(Function), RECORDER_FLAG_KEY);
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => store.set(k, v) });
    addInitScript.mock.calls[0][0](RECORDER_FLAG_KEY);
    expect(store.get(RECORDER_FLAG_KEY)).toBe('1');
    vi.unstubAllGlobals();
  });
});
