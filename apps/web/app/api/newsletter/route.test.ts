import { afterEach, describe, expect, it, vi } from 'vitest';

import { POST } from './route';

// The sign-up form's endpoint (docs/specs/2026-12-24-audience.md §5). Each test uses its own
// client IP: the rate limiter is a module-level map keyed by it.

const ORIGIN = 'https://www.longlivets.com';
const EMAIL = 'fan@example.com';

function post(fields: Record<string, string>, ip: string, headers: Record<string, string> = {}) {
  return new Request(`${ORIGIN}/api/newsletter`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-real-ip': ip, origin: ORIGIN, ...headers },
    body: new URLSearchParams(fields).toString(),
  });
}

function switchOn() {
  vi.stubEnv('NEWSLETTER_ENABLED', 'true');
  vi.stubEnv('BUTTONDOWN_API_KEY', 'secret-key');
}

function buttondown(status = 201, body: unknown = {}) {
  const spy = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', spy);
  return spy;
}

const landing = (state: string) => `${ORIGIN}/newsletter?signup=${state}#signup`;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('POST /api/newsletter', () => {
  it('is a 404 that calls nobody while the newsletter is off (the default)', async () => {
    const spy = buttondown();
    expect((await POST(post({ email: EMAIL }, '10.1.0.1'))).status).toBe(404);
    vi.stubEnv('NEWSLETTER_ENABLED', 'true');
    expect((await POST(post({ email: EMAIL }, '10.1.0.1'))).status).toBe(404);
    expect(spy).not.toHaveBeenCalled();
  });

  it('hands a good address to Buttondown and sends the visitor back to the page', async () => {
    switchOn();
    const spy = buttondown(201);
    const res = await POST(post({ email: ` ${EMAIL} ` }, '10.1.0.2'));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe(landing('sent'));
    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe('https://api.buttondown.com/v1/subscribers');
    expect(JSON.parse(String(init?.body))).toEqual({ email_address: EMAIL, ip_address: '10.1.0.2' });
  });

  it('never puts the address in the redirect or in a log line', async () => {
    switchOn();
    buttondown(500);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await POST(post({ email: EMAIL }, '10.1.0.3'));
    expect(res.headers.get('location')).toBe(landing('error'));
    expect(res.headers.get('location')).not.toContain('fan');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).not.toContain(EMAIL);
    expect(String(warn.mock.calls[0][0])).not.toContain('secret-key');
  });

  it('refuses a post from another site', async () => {
    switchOn();
    const spy = buttondown();
    expect((await POST(post({ email: EMAIL }, '10.1.0.4', { origin: 'https://evil.example' }))).status).toBe(403);
    expect((await POST(post({ email: EMAIL }, '10.1.0.4', { 'sec-fetch-site': 'cross-site' }))).status).toBe(403);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a filled honeypot looks like success and sends nothing', async () => {
    switchOn();
    const spy = buttondown();
    const res = await POST(post({ email: EMAIL, website: 'https://spam.example' }, '10.1.0.5'));
    expect(res.headers.get('location')).toBe(landing('sent'));
    expect(spy).not.toHaveBeenCalled();
  });

  it('turns back a bad address without calling the email service', async () => {
    switchOn();
    const spy = buttondown();
    for (const email of ['', 'not-an-email', 'a@b']) {
      expect((await POST(post({ email }, '10.1.0.6'))).headers.get('location')).toBe(landing('invalid'));
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('slows a burst from one address', async () => {
    switchOn();
    const spy = buttondown(201);
    const states: (string | null)[] = [];
    for (let i = 0; i < 5; i += 1) {
      states.push((await POST(post({ email: `fan${i}@example.com` }, '10.1.0.7'))).headers.get('location'));
    }
    expect(states.slice(0, 3)).toEqual([landing('sent'), landing('sent'), landing('sent')]);
    expect(states.slice(3)).toEqual([landing('busy'), landing('busy')]);
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('logs every refusal from the email service, also one the visitor is shown as sent', async () => {
    switchOn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    buttondown(400, { code: 'subscriber_suppressed' });
    expect((await POST(post({ email: EMAIL }, '10.1.0.9'))).headers.get('location')).toBe(landing('sent'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('status 400');
    expect(String(warn.mock.calls[0][0])).toContain('code subscriber_suppressed');
    expect(String(warn.mock.calls[0][0])).not.toContain(EMAIL);
  });

  it('a refusal with no known reason is shown as an error and logged', async () => {
    switchOn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    buttondown(400, { detail: 'Bad request.' });
    expect((await POST(post({ email: EMAIL }, '10.1.0.10'))).headers.get('location')).toBe(landing('error'));
    expect(String(warn.mock.calls[0][0])).toContain('status 400');
    expect(String(warn.mock.calls[0][0])).toContain('code none');
  });

  it('a sign-up the service accepted writes no log line', async () => {
    switchOn();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    buttondown(201);
    await POST(post({ email: EMAIL }, '10.1.0.11'));
    expect(warn).not.toHaveBeenCalled();
  });

  it('tells the visitor when the list is full', async () => {
    switchOn();
    buttondown(400, { code: 'newsletter_not_accepting_subscribers' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect((await POST(post({ email: EMAIL }, '10.1.0.8'))).headers.get('location')).toBe(landing('closed'));
  });
});
