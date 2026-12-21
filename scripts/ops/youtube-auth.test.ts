// The one-time YouTube sign-in helper (scripts/ops/youtube-auth.mjs), with Google, the browser and gh faked.
import { describe, expect, it } from 'vitest';
import { SCOPES, authUrl, pkce, readClient, run } from './youtube-auth.mjs';

const CLIENT = JSON.stringify({ installed: { client_id: 'cid.apps.googleusercontent.com', client_secret: 'GOCSPX-shh', redirect_uris: ['http://localhost'] } });

function fakeGoogle(title = 'Long Live Fan Timeline') {
  const calls: { url: string; body?: string }[] = [];
  const fetchImpl = async (url: string, init: { body?: string } = {}) => {
    calls.push({ url, body: init.body });
    if (url.startsWith('https://oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'ya29.at', refresh_token: '1//rt-secret' }), { status: 200 });
    return new Response(JSON.stringify({ items: [{ id: 'UCtest', snippet: { title } }] }), { status: 200 });
  };
  return { calls, fetchImpl };
}

/** The browser: follows the consent at once and lands on our loopback with a code. */
const browser = (code = 'the-code') => (url: string) => {
  const q = new URL(url).searchParams;
  void globalThis.fetch(`${q.get('redirect_uri')}/?code=${code}&state=${q.get('state')}`);
};

describe('youtube-auth', () => {
  it('asks for offline upload + read access with PKCE on a 127.0.0.1 loopback', () => {
    const { challenge, state, verifier } = pkce();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    const q = new URL(authUrl({ clientId: 'cid', redirectUri: 'http://127.0.0.1:5555', challenge, state })).searchParams;
    expect(Object.fromEntries(q)).toMatchObject({ access_type: 'offline', prompt: 'consent', code_challenge_method: 'S256', code_challenge: challenge, response_type: 'code', scope: SCOPES.join(' ') });
    expect(SCOPES).toEqual(['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly']);
  });

  it('refuses a Web-application client', () => {
    expect(() => readClient(JSON.stringify({ web: { client_id: 'x', client_secret: 'y' } }))).toThrow(/Desktop app/);
  });

  it('sets the three secrets on stdin and prints only their names and the channel title', async () => {
    const google = fakeGoogle();
    const set: [string, string][] = [];
    const lines: string[] = [];
    await run(['--client-json', 'c.json'], { fetchImpl: google.fetchImpl as never, open: browser(), set: async (n: string, v: string) => void set.push([n, v]), log: (l: string) => lines.push(l), readFile: () => CLIENT });
    expect(set).toEqual([['YOUTUBE_CLIENT_ID', 'cid.apps.googleusercontent.com'], ['YOUTUBE_CLIENT_SECRET', 'GOCSPX-shh'], ['YOUTUBE_REFRESH_TOKEN', '1//rt-secret']]);
    const exchange = Object.fromEntries(new URLSearchParams(google.calls[0].body));
    expect(exchange).toMatchObject({ code: 'the-code', grant_type: 'authorization_code' });
    expect(exchange.code_verifier).toBeTruthy();
    expect(lines).toContain('channel: Long Live Fan Timeline (UCtest)');
    expect(lines.filter((l) => l.startsWith('set '))).toEqual(['set YOUTUBE_CLIENT_ID', 'set YOUTUBE_CLIENT_SECRET', 'set YOUTUBE_REFRESH_TOKEN']);
    for (const secret of ['GOCSPX-shh', '1//rt-secret', 'ya29.at']) expect(lines.join('\n')).not.toContain(secret);
  });

  it('stores nothing when the sign-in belongs to another channel', async () => {
    const set: string[] = [];
    const err = await run(['--client-json', 'c.json'], { fetchImpl: fakeGoogle('Someone Else').fetchImpl as never, open: browser(), set: async (n: string) => void set.push(n), log: () => {}, readFile: () => CLIENT }).catch((e) => e);
    expect(err.message).toMatch(/Nothing was stored/);
    expect(set).toEqual([]);
  });

  it('matches by --channel-id even when a brand-new channel reads back with no title', async () => {
    const set: string[] = [];
    await run(['--client-json', 'c.json', '--channel-id', 'UCtest'], { fetchImpl: fakeGoogle('').fetchImpl as never, open: browser(), set: async (n: string) => void set.push(n), log: () => {}, readFile: () => CLIENT });
    expect(set).toEqual(['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET', 'YOUTUBE_REFRESH_TOKEN']);
    const err = await run(['--client-json', 'c.json', '--channel-id', 'UCother'], { fetchImpl: fakeGoogle('').fetchImpl as never, open: browser(), set: async () => {}, log: () => {}, readFile: () => CLIENT }).catch((e) => e);
    expect(err.message).toMatch(/not UCother\. Nothing was stored/);
  });
});
