import { describe, expect, it, vi } from 'vitest';

import { PRIVACY_POLICY } from './legal';

import {
  BUTTONDOWN_SUBSCRIBERS_URL,
  SIGNUP_MESSAGES,
  SIGNUP_STATES,
  cleanEmail,
  newsletterOn,
  signupState,
  subscribe,
} from './newsletter';

// The email sign-up's switch and its one outside call (docs/specs/2026-12-24-audience.md §3, §5).

const answer = (status: number, body: unknown = {}) =>
  vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe('newsletterOn', () => {
  it('is off by default, and on only with the exact switch and a key', () => {
    expect(newsletterOn({})).toBe(false);
    expect(newsletterOn({ NEWSLETTER_ENABLED: 'true' })).toBe(false);
    expect(newsletterOn({ BUTTONDOWN_API_KEY: 'k' })).toBe(false);
    expect(newsletterOn({ NEWSLETTER_ENABLED: 'true', BUTTONDOWN_API_KEY: '  ' })).toBe(false);
    for (const value of ['TRUE', '1', 'yes', 'on', 'false', '']) {
      expect(newsletterOn({ NEWSLETTER_ENABLED: value, BUTTONDOWN_API_KEY: 'k' }), value).toBe(false);
    }
    expect(newsletterOn({ NEWSLETTER_ENABLED: 'true', BUTTONDOWN_API_KEY: 'k' })).toBe(true);
  });

  it('reads the site environment when it is handed none', () => {
    // Stubbed both ways, so the test does not depend on what the machine running it has set.
    try {
      vi.stubEnv('NEWSLETTER_ENABLED', '');
      vi.stubEnv('BUTTONDOWN_API_KEY', '');
      expect(newsletterOn()).toBe(false);
      vi.stubEnv('NEWSLETTER_ENABLED', 'true');
      vi.stubEnv('BUTTONDOWN_API_KEY', 'k');
      expect(newsletterOn()).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('the privacy policy', () => {
  // The standing rule (`legal.ts`): a data path and its disclosure ship in one change. The sign-up
  // can be switched on without a release, so the policy describes it for as long as the code exists.
  const text = (id: string) => JSON.stringify(PRIVACY_POLICY.sections.find((section) => section.id === id) ?? '');

  it('has a section for the weekly email that names who receives the address and how to leave', () => {
    const section = text('newsletter');
    for (const needle of ['Buttondown', 'IP address', 'confirm', 'unsubscribe', 'does not store the address']) {
      expect(section, needle).toContain(needle);
    }
  });

  it('lists the email service among the third parties, and no longer says there is no newsletter', () => {
    expect(text('third-parties')).toContain('Buttondown');
    const whole = JSON.stringify(PRIVACY_POLICY);
    expect(whole).not.toMatch(/no newsletter/i);
    expect(whole).not.toMatch(/never asks you for your name or email/i);
  });

  it('does not say a sign-up exists while it is off, and does not lean on the effective date', () => {
    // Off today. Each place the policy mentions the form says "once it is switched on"; the section
    // must read true on either side of go-live, so it cannot be dated.
    expect(PRIVACY_POLICY.summary).toMatch(/only once that sign-up is switched on/);
    expect(text('no-accounts')).toMatch(/Once the weekly email's sign-up is switched on/);
    expect(text('newsletter')).toMatch(/While the switch is off there is no form/);
    expect(text('newsletter')).not.toMatch(/effective date/i);
  });
});

describe('cleanEmail / signupState', () => {
  it('trims a plausible address and refuses the rest', () => {
    expect(cleanEmail('  fan@example.com ')).toBe('fan@example.com');
    for (const bad of ['', 'fan', 'fan@', '@example.com', 'fan@example', 'a b@example.com', `${'x'.repeat(250)}@a.co`, null, 7]) {
      expect(cleanEmail(bad), String(bad)).toBeUndefined();
    }
  });

  it('knows its five states and has words for each', () => {
    for (const state of SIGNUP_STATES) {
      expect(signupState(state)).toBe(state);
      expect(SIGNUP_MESSAGES[state].length).toBeGreaterThan(20);
    }
    for (const other of ['done', '', undefined, ['sent']]) expect(signupState(other)).toBeUndefined();
  });
});

describe('subscribe', () => {
  it('asks Buttondown to add the address, without overwriting one already there', async () => {
    const fetchImpl = answer(201, { id: 'sub_1' });
    const outcome = await subscribe('fan@example.com', { apiKey: 'secret-key', ip: '203.0.113.9', fetchImpl });
    expect(outcome).toEqual({ state: 'sent', accepted: true, status: 201 });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(BUTTONDOWN_SUBSCRIBERS_URL);
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Token secret-key',
      'X-Buttondown-Collision-Behavior': 'add',
    });
    // Double opt-in is the service's default: we never ask for `type: "regular"`, which would skip it.
    expect(JSON.parse(String(init?.body))).toEqual({ email_address: 'fan@example.com', ip_address: '203.0.113.9' });
  });

  it('leaves the IP out when the edge gave none', async () => {
    const fetchImpl = answer(201);
    await subscribe('fan@example.com', { apiKey: 'k', ip: 'unknown', fetchImpl });
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))).toEqual({ email_address: 'fan@example.com' });
  });

  it('does not tell a stranger whether an address is already on the list', async () => {
    for (const code of ['email_already_exists', 'subscriber_already_exists', 'subscriber_suppressed']) {
      const outcome = await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: answer(400, { code }) });
      expect(outcome, code).toEqual({ state: 'sent', accepted: false, status: 400, code });
    }
  });

  it('a refusal it has no name for is an error the visitor sees, never a quiet success', async () => {
    const refusals: [number, unknown][] = [
      [400, {}],
      [400, { detail: 'Something is wrong with this request.' }],
      [400, { code: 'invalid_input' }],
      [400, { code: 'email_blocked' }],
      [400, { code: 'subscriber_blocked' }],
      [400, { code: 'ip_address_spammy' }],
      [400, { code: 'rate_limited' }],
      [400, { code: 'a_code_added_next_year' }],
      [409, {}],
      [422, { code: 'metadata_invalid' }],
    ];
    for (const [status, body] of refusals) {
      const outcome = await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: answer(status, body) });
      expect(outcome.state, JSON.stringify([status, body])).toBe('error');
      expect(outcome.accepted).toBe(false);
      expect(outcome.status).toBe(status);
    }
  });

  it('says so when the list is full, and when the service calls the address invalid', async () => {
    const full = await subscribe('fan@example.com', {
      apiKey: 'k',
      fetchImpl: answer(400, { code: 'newsletter_not_accepting_subscribers' }),
    });
    expect(full).toEqual({ state: 'closed', accepted: false, status: 400, code: 'newsletter_not_accepting_subscribers' });
    for (const code of ['email_invalid', 'email_empty']) {
      const invalid = await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: answer(400, { code }) });
      expect(invalid.state, code).toBe('invalid');
    }
  });

  it('a refusal about us, not the address, is an error; and it never throws', async () => {
    for (const status of [401, 403, 429, 500, 503]) {
      expect((await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: answer(status) })).state, String(status)).toBe('error');
    }
    const down = vi.fn<typeof fetch>().mockRejectedValue(new Error('network'));
    expect(await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: down })).toEqual({ state: 'error', accepted: false });
    const html = vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>', { status: 502 }));
    expect((await subscribe('fan@example.com', { apiKey: 'k', fetchImpl: html })).state).toBe('error');
  });
});
