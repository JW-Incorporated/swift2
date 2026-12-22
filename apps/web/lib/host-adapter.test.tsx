// @vitest-environment jsdom
import { render, renderHook } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import NextImage from 'next/image';
import { HostProvider, useHost, type HostImageProps } from '@swift2/ui';

vi.mock('next/link', () => ({
  default: ({ href, children, className }: { href: string; children?: React.ReactNode; className?: string }) => (
    <a data-next-link href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt, fill }: { src: string; alt: string; fill?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img data-next-image data-fill={fill ? '1' : '0'} src={src} alt={alt} />
  ),
}));

import { WebImage, WebLink, createWebAdapter, createWebStorage, webPushHost } from './host-adapter';

const router = { push: vi.fn(), replace: vi.fn() };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  router.push.mockClear();
  router.replace.mockClear();
});

describe('web host adapter', () => {
  it('Link renders next/link output; external renders a new-tab anchor', () => {
    const a = render(<WebLink href="/x">go</WebLink>).container.querySelector('a');
    expect(a?.hasAttribute('data-next-link')).toBe(true);
    const b = render(
      <WebLink href="https://e.test" external>
        out
      </WebLink>,
    ).container.querySelector('a');
    expect(b?.getAttribute('target')).toBe('_blank');
    expect(b?.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('Image renders next/image output', () => {
    const img = render(<WebImage src="/a.png" alt="a" fill />).container.querySelector('img');
    expect(img?.hasAttribute('data-next-image')).toBe(true);
    expect(img?.getAttribute('data-fill')).toBe('1');
  });

  it('Image accepts every next/image prop apps/web uses and passes it through 1:1', () => {
    const onLoad = vi.fn();
    const used = {
      src: '/a.png',
      alt: 'a',
      width: 10,
      height: 20,
      fill: true,
      sizes: '100vw',
      priority: true,
      className: 'x',
      unoptimized: true,
      loading: 'lazy',
      draggable: false,
      style: { objectPosition: '50% 20%' },
      onLoad,
    } satisfies HostImageProps;
    expectTypeOf(used).toMatchTypeOf<HostImageProps>();
    expectTypeOf<HostImageProps>().toMatchTypeOf<ComponentProps<typeof NextImage>>();
    expect(() => render(<WebImage {...used} />)).not.toThrow();
  });

  it('env.origin is the same canonical constant regardless of window', () => {
    const client = createWebAdapter(router).env.origin;
    expect(client).toBe('https://www.longlivets.com');
    vi.stubGlobal('window', undefined);
    expect(createWebAdapter(router).env.origin).toBe(client);
  });

  it('Link/Image keep stable identity across adapter rebuilds', () => {
    const one = createWebAdapter(router);
    const two = createWebAdapter(router);
    expect(one.Link).toBe(two.Link);
    expect(one.Image).toBe(two.Image);
    expect(one).not.toBe(two);
  });

  it('is usable through HostProvider/useHost', () => {
    const adapter = createWebAdapter(router);
    const { result } = renderHook(() => useHost(), {
      wrapper: ({ children }) => <HostProvider adapter={adapter}>{children}</HostProvider>,
    });
    expect(result.current.Link).toBe(WebLink);
  });

  it('navigate pushes, or replaces with opts.replace', () => {
    const adapter = createWebAdapter(router);
    adapter.navigate('/a');
    adapter.navigate('/b', { replace: true });
    expect(router.push).toHaveBeenCalledWith('/a');
    expect(router.replace).toHaveBeenCalledWith('/b');
  });

  it('apiFetch is a same-origin relative fetch', async () => {
    const fetchMock = vi.fn(async () => new Response('ok', { status: 201, headers: { 'x-a': 'b' } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await createWebAdapter(router).apiFetch({ method: 'POST', path: '/api/ping', body: '{}' });
    expect(fetchMock).toHaveBeenCalledWith('/api/ping', { method: 'POST', headers: undefined, body: '{}' });
    expect(res).toMatchObject({ status: 201, body: 'ok', headers: { 'x-a': 'b' } });
  });

  it('onBack fires on popstate and unsubscribe stops it', () => {
    const handler = vi.fn(() => true);
    const off = createWebAdapter(router).onBack(handler);
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(handler).toHaveBeenCalledTimes(1);
    off();
    window.dispatchEvent(new PopStateEvent('popstate'));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('storage round-trips and survives a throwing localStorage', () => {
    const s = createWebStorage('localStorage');
    s.set('k', 'v');
    expect(s.get('k')).toBe('v');
    s.remove('k');
    expect(s.get('k')).toBeNull();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(s.get('k')).toBeUndefined();
    expect(() => s.set('k', 'v')).not.toThrow();
  });

  it('env: turnstile key null when unset, string when set', () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    expect(createWebAdapter(router).env.turnstileSiteKey).toBeNull();
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'site');
    expect(createWebAdapter(router).env.turnstileSiteKey).toBe('site');
    vi.unstubAllEnvs();
  });
});

describe('webPushHost (settings 404 dead end)', () => {
  it('rejects a failed prefs call with the HTTP code on status, so the driver can re-register on 404', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));
    await expect(webPushHost.loadPrefs('d')).rejects.toMatchObject({ message: 'HTTP 404', status: 404 });
    await expect(webPushHost.savePrefs('d', {})).rejects.toMatchObject({ status: 404 });
  });

  it('hasSubscription: false with no service worker registration, true with a live subscription', async () => {
    vi.stubGlobal('PushManager', function PushManager() {});
    vi.stubGlobal('Notification', { permission: 'granted' });
    const getRegistration = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration } });
    expect(await webPushHost.hasSubscription!()).toBe(false);
    getRegistration.mockResolvedValue({ pushManager: { getSubscription: async () => ({ endpoint: 'e' }) } });
    expect(await webPushHost.hasSubscription!()).toBe(true);
    getRegistration.mockRejectedValue(new Error('blocked'));
    expect(await webPushHost.hasSubscription!()).toBe(false);
  });

  afterEach(() => {
    delete (navigator as { serviceWorker?: unknown }).serviceWorker;
  });
});
