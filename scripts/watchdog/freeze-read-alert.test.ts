import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { LANES, TITLE, main } from './freeze-read-alert.mjs';

async function run(env: Record<string, string>, ask: () => Promise<boolean>, upsertCode = 0) {
  const calls: { action: string; title: string; body: string; ifOpen?: string }[] = [];
  const upsert = (action: string, title: string, file: string, e: { ALERT_IF_OPEN?: string }) => (calls.push({ action, title, body: readFileSync(file, 'utf8'), ifOpen: e.ALERT_IF_OPEN }), upsertCode);
  const code = await main({ env, ask, wait: async () => {}, upsert, log: () => {} } as never);
  return { code, calls };
}
const refused = () => vi.fn(async (): Promise<boolean> => { throw new Error('GitHub answered 403'); });

describe('the alert about the emergency stop', () => {
  it.each(LANES)('opens when %s is on and the read fails, and adds nothing when it is already open', async (lane) => {
    const { calls } = await run({ [lane]: 'true' }, refused());
    expect(calls).toMatchObject([{ action: 'open', title: TITLE, ifOpen: 'skip' }]);
    expect(calls[0].body).toContain('GitHub answered 403');
  });
  it('opens nothing and asks nobody while all three are off', async () => {
    const ask = refused();
    expect((await run({ SOCIAL_VIDEO_ENABLED: 'false' }, ask)).calls.map((c) => c.action)).toEqual(['close']);
    expect(ask).not.toHaveBeenCalled();
  });
  it.each([true, false])('closes when it can be read again (frozen: %s)', async (frozen) => {
    expect((await run({ SOCIAL_VIDEO_ENABLED: 'true' }, async () => frozen)).calls.map((c) => c.action)).toEqual(['close']);
  });
  it('lets a short hiccup pass', async () => {
    const ask = refused().mockRejectedValueOnce(new Error('502')).mockResolvedValueOnce(false);
    expect((await run({ SOCIAL_VIDEO_ENABLED: 'true' }, ask)).calls.map((c) => c.action)).toEqual(['close']);
  });
  it('turns the run red only when the warning could not be sent', async () => {
    expect((await run({ SOCIAL_VIDEO_ENABLED: 'true' }, refused(), 1)).code).toBe(1);
    expect((await run({}, refused(), 1)).code).toBe(0);
  });
});
