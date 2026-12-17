import { afterEach, describe, expect, it, vi } from 'vitest';
import { familyOf } from '../../../scripts/social/lib/scorecard-report.mjs';
import { CAMPAIGN_FAMILIES, CAMPAIGN_SOURCES, campaignVisitScope, recordCampaignVisit, resetCampaignVisitState } from './campaign-visit';

const scope = (qs: string, headers: Record<string, string> = {}, method = 'GET', path = '/') =>
  campaignVisitScope(method, new URL(`https://longlivets.com${path}?${qs}`), new Headers(headers));

afterEach(() => {
  vi.useRealTimers();
  resetCampaignVisitState();
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
});

describe('campaignVisitScope', () => {
  it('keeps its family list in step with the social scorecard', () => {
    for (const f of CAMPAIGN_FAMILIES) expect(familyOf(f)).toBe(f);
  });

  it('maps a social arrival to its campaign family', () => {
    expect(scope('utm_source=x&utm_medium=social&utm_campaign=thread:love-story:quiz')).toBe('utm-visit:thread:x');
    expect(scope('utm_medium=Social&utm_campaign=MOOD')).toBe('utm-visit:mood:other');
  });

  it('buckets unknown campaigns into other so crafted URLs cannot mint rows', () => {
    expect(scope('utm_medium=social&utm_campaign=zzz-random-123')).toBe('utm-visit:other:other');
  });

  it('records the channel from a closed list of sources', () => {
    expect(CAMPAIGN_SOURCES).toEqual(['instagram', 'x', 'facebook', 'tiktok', 'threads', 'youtube', 'reddit', 'other']);
    for (const s of CAMPAIGN_SOURCES) expect(scope(`utm_source=${s}&utm_medium=social&utm_campaign=reel`)).toBe(`utm-visit:reel:${s}`);
    expect(scope('utm_source=Instagram&utm_medium=social&utm_campaign=bio')).toBe('utm-visit:bio:instagram');
    expect(scope('utm_source=evil-site-123&utm_medium=social&utm_campaign=news')).toBe('utm-visit:news:other');
  });

  it('knows the current campaign families', () => {
    for (const f of ['news', 'reel', 'carousel', 'bio']) expect(scope(`utm_source=facebook&utm_medium=social&utm_campaign=${f}:x`)).toBe(`utm-visit:${f}:facebook`);
  });

  it('ignores non-social, untagged, non-GET, api/embed, prefetch and crawler requests', () => {
    expect(scope('utm_medium=email&utm_campaign=thread')).toBeNull();
    expect(scope('utm_medium=social')).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', {}, 'POST')).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', {}, 'GET', '/api/x')).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', {}, 'GET', '/embed/y')).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', { purpose: 'prefetch' })).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', { 'next-router-prefetch': '1' })).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', { 'user-agent': 'Twitterbot/1.0' })).toBeNull();
    expect(scope('utm_medium=social&utm_campaign=thread', { 'user-agent': 'facebookexternalhit/1.1' })).toBeNull();
  });
});

describe('recordCampaignVisit', () => {
  it('bumps the usage_daily RPC with the scope only', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    const f = vi.fn(async () => ({ ok: true }));
    expect(await recordCampaignVisit('utm-visit:thread', f as never)).toBe(true);
    const [url, init] = f.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe('https://example.supabase.co/rest/v1/rpc/increment_usage_daily');
    expect(init.body).toBe('{"p_scope":"utm-visit:thread"}');
  });

  it('degrades to false without env, on a non-2xx, and on a throw', async () => {
    expect(await recordCampaignVisit('utm-visit:thread', (async () => ({ ok: true })) as never)).toBe(false);
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    expect(await recordCampaignVisit('s', (async () => ({ ok: false })) as never)).toBe(false);
    expect(await recordCampaignVisit('t', (async () => { throw new Error('down'); }) as never)).toBe(false);
  });
});

describe('recordCampaignVisit abuse and config guards', () => {
  it('sends at most one RPC per scope per second, then again after the window', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
    vi.useFakeTimers();
    const f = vi.fn(async () => ({ ok: true }));
    expect(await recordCampaignVisit('utm-visit:thread', f as never)).toBe(true);
    expect(await recordCampaignVisit('utm-visit:thread', f as never)).toBe(false);
    expect(await recordCampaignVisit('utm-visit:mood', f as never)).toBe(true);
    expect(f).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1001);
    expect(await recordCampaignVisit('utm-visit:thread', f as never)).toBe(true);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('warns once per instance when the Supabase env is missing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await recordCampaignVisit('a', vi.fn() as never)).toBe(false);
    expect(await recordCampaignVisit('b', vi.fn() as never)).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
