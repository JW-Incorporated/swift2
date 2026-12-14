import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { main } from './search-ig-audio.mjs';

const env = { IG_ACCESS_TOKEN: 'secret-token', IG_BUSINESS_ACCOUNT_ID: '4242' };
const answer = (status: number, body: unknown) => ({ ok: status === 200, status, json: async () => body });

async function run(queries: string[], reply: ReturnType<typeof answer>) {
  const lines: string[] = [];
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return reply;
  };
  const code = await main(queries, { env, fetchImpl, log: (l: string) => lines.push(l) });
  return { code, text: lines.join('\n'), calls };
}

describe('search-ig-audio', () => {
  it('lists songs with a read and nothing else', async () => {
    const { code, text, calls } = await run([' Taylor Swift', ' '], answer(200, { audio: [{ audio_id: '1', title: 'A', display_artist: 'B', duration_in_ms: 61000 }] }));
    expect(code).toBe(0);
    expect(text).toContain('A | B | 61 s | id 1');
    expect(calls).toHaveLength(1);
    expect(calls[0].init.method).toBeUndefined();
    expect(calls[0].url).toContain('/ig_audio?audio_type=music');
    expect(calls[0].url).not.toContain('secret-token');
  });

  it('fails on a refusal and prints neither the token nor the account', async () => {
    const { code, text } = await run(['x'], answer(400, { error: { code: 10, message: 'no ::error secret-token for 4242' } }));
    expect(code).toBe(1);
    expect(text).toContain('Instagram answered 400');
    expect(text).not.toMatch(/secret-token|4242|::/);
  });

  it('does not take a missing list for an empty one', async () => {
    const { code, text } = await run(['x'], answer(200, {}));
    expect(code).toBe(1);
    expect(text).toContain('without a list');
  });
});
