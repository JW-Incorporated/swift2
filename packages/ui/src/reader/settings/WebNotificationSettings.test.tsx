// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HostProvider } from '../../host/context';
import type { HostAdapter } from '../../host/types';
import { WebNotificationSettings } from './WebNotificationSettings';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete (window as { Notification?: unknown }).Notification;
});

const webPush = {
  isSupported: () => true,
  getDeviceId: () => 'dev-1',
  loadPrefs: async () => ({
    settings: { masterEnabled: true },
    prefs: [{ category: 'new_content', cadence: 'immediate' }],
  }),
  savePrefs: async () => ({ settings: { masterEnabled: true }, prefs: [] }),
};

const mount = () =>
  render(
    <HostProvider adapter={{ webPush } as unknown as HostAdapter}>
      <WebNotificationSettings vapidPublicKey="k" />
    </HostProvider>,
  );

describe('WebNotificationSettings accessible names and targets', () => {
  it('names the master switch from its visible label and gives it a 44px hit area', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    mount();
    const sw = await screen.findByRole('switch', { name: 'Notifications' });
    expect(sw.className).toContain('before:h-11');
    expect(sw.className).toContain('before:w-[max(100%,44px)]');
  });

  it('names every cadence radiogroup after its category and gives radios a 44px hit area', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    mount();
    await screen.findByRole('switch', { name: 'Notifications' });
    const groups = screen.getAllByRole('radiogroup');
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) {
      const label = g.getAttribute('aria-labelledby')!;
      expect(document.getElementById(label)?.textContent).toBeTruthy();
    }
    const first = groups[0]!;
    expect(screen.getByRole('radiogroup', { name: document.getElementById(first.getAttribute('aria-labelledby')!)!.textContent! })).toBe(first);
    for (const r of screen.getAllByRole('radio')) expect(r.className).toContain('before:h-11');
  });
});

describe('granted permission but no device on the server (prod "HTTP 404" dead end)', () => {
  const http404 = () => Object.assign(new Error('HTTP 404'), { status: 404 });
  const mountWith = (over: Record<string, unknown>) =>
    render(
      <HostProvider adapter={{ webPush: { ...webPush, ...over } } as unknown as HostAdapter}>
        <WebNotificationSettings vapidPublicKey="k" />
      </HostProvider>,
    );

  it('granted, never subscribed: shows the enable button and never asks the server for prefs', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    const loadPrefs = vi.fn().mockRejectedValue(http404());
    mountWith({ hasSubscription: async () => false, loadPrefs });
    await screen.findByRole('button', { name: 'Enable notifications' });
    expect(loadPrefs).not.toHaveBeenCalled();
    expect(screen.queryByText('HTTP 404')).toBeNull();
  });

  it('granted and subscribed but the device row is gone: re-registers silently and shows the settings', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    const loadPrefs = vi.fn().mockRejectedValueOnce(http404()).mockImplementation(webPush.loadPrefs);
    const subscribe = vi.fn().mockResolvedValue({ status: 'subscribed', deviceId: 'dev-2' });
    mountWith({ hasSubscription: async () => true, loadPrefs, subscribe });
    await screen.findByRole('switch', { name: 'Notifications' });
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(loadPrefs).toHaveBeenLastCalledWith('dev-2');
  });

  it('a 404 that re-registering cannot fix falls back to the enable button, not the error text', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    const subscribe = vi.fn().mockResolvedValue({ status: 'error', error: 'devices/register: HTTP 500' });
    mountWith({ hasSubscription: async () => true, loadPrefs: vi.fn().mockRejectedValue(http404()), subscribe });
    await screen.findByRole('button', { name: 'Enable notifications' });
    expect(screen.queryByText('HTTP 404')).toBeNull();
  });

  it('a save that 404s and cannot re-register keeps the settings page and says so inline', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    const subscribe = vi.fn().mockResolvedValue({ status: 'error', error: 'x' });
    mountWith({ hasSubscription: async () => true, savePrefs: vi.fn().mockRejectedValue(http404()), subscribe });
    (await screen.findByRole('switch', { name: 'Notifications' })).click();
    await screen.findByText('Notifications are not set up on this browser yet.');
    expect(screen.getByRole('switch', { name: 'Notifications' })).toBeTruthy();
  });
});

describe('Baby Watch toggle (Tidewatch D5, behind NEXT_PUBLIC_BABY_WATCH_ENABLED)', () => {
  const NAME = 'Baby Watch: official announcements only';

  it('renders nothing for Baby Watch when the flag is unset (default off)', async () => {
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    mount();
    await screen.findByRole('switch', { name: 'Notifications' });
    expect(screen.queryByText(NAME)).toBeNull();
    expect(screen.queryByRole('switch', { name: NAME })).toBeNull();
  });

  it('renders an off switch with the exact copy when the flag is on', async () => {
    vi.stubEnv('NEXT_PUBLIC_BABY_WATCH_ENABLED', 'true');
    Object.defineProperty(window, 'Notification', { configurable: true, value: { permission: 'granted' } });
    mount();
    const sw = await screen.findByRole('switch', { name: NAME });
    expect(sw.getAttribute('aria-checked')).toBe('false');
  });
});
