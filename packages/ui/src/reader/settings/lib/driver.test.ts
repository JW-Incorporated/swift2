import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HostNotifications, HostWebPush } from '../../../host/types';
import { APP_DENIED_HINT, NotRegisteredError, fromNotifications, fromWebPush, selectDriver } from './driver';

const PREFS = { settings: { masterEnabled: true, snoozeUntil: null, dailyCap: 3, quietStart: 22, quietEnd: 8, digestHour: 9 }, prefs: [] };
const notif = (over: Partial<HostNotifications> = {}): HostNotifications => ({
  status: vi.fn().mockResolvedValue('granted'),
  request: vi.fn().mockResolvedValue('granted'),
  register: vi.fn().mockResolvedValue(undefined),
  updatePrefs: vi.fn(),
  loadPrefs: vi.fn().mockResolvedValue(PREFS),
  savePrefs: vi.fn().mockResolvedValue(PREFS),
  unregister: vi.fn().mockResolvedValue(undefined),
  registered: vi.fn().mockResolvedValue(true),
  ...over,
});
const webPush = (over: Partial<HostWebPush> = {}): HostWebPush => ({
  isSupported: () => true,
  getDeviceId: () => 'd',
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  loadPrefs: vi.fn(),
  savePrefs: vi.fn(),
  ...over,
});

describe('fromNotifications', () => {
  it('maps status to a driver permission', async () => {
    for (const [s, p] of [['granted', 'granted'], ['denied', 'denied'], ['undetermined', 'default'], ['unsupported', 'unsupported']] as const) {
      expect(await fromNotifications(notif({ status: vi.fn().mockResolvedValue(s) })).permission()).toBe(p);
    }
  });

  it('subscribe: granted registers; denied and unsupported do not', async () => {
    const n = notif();
    expect(await fromNotifications(n).subscribe()).toEqual({ status: 'subscribed' });
    expect(n.register).toHaveBeenCalledTimes(1);
    const d = notif({ request: vi.fn().mockResolvedValue('denied') });
    expect(await fromNotifications(d).subscribe()).toEqual({ status: 'permission_denied' });
    expect(d.register).not.toHaveBeenCalled();
    expect(await fromNotifications(notif({ request: vi.fn().mockResolvedValue('unsupported') })).subscribe()).toEqual({ status: 'unsupported' });
  });

  it('failures surface fixed text only, never the native message', async () => {
    const boom = vi.fn().mockRejectedValue(new Error('token abc123 leaked'));
    const d = fromNotifications(notif({ register: boom, loadPrefs: boom, savePrefs: boom, unregister: boom }));
    expect(await d.subscribe()).toEqual({ status: 'error', error: 'Could not enable notifications. Try again.' });
    await expect(d.loadPrefs()).rejects.toThrow(/^Could not load your settings\.$/);
    await expect(d.savePrefs({})).rejects.toThrow(/^Could not save your settings\.$/);
    expect(await d.unsubscribe()).toEqual({ ok: false, error: 'Could not turn off notifications.' });
  });

  it('carries the app denied hint; the web driver has none', () => {
    expect(fromNotifications(notif()).deniedHint).toBe(APP_DENIED_HINT);
    expect(fromWebPush(webPush(), null).deniedHint).toBeUndefined();
  });

  it('openSettings: only when the host offers it; true when it opened, false (never a rejection) when it could not', async () => {
    expect(fromWebPush(webPush(), null).openSettings).toBeUndefined();
    expect(fromNotifications(notif()).openSettings).toBeUndefined();
    const ok = vi.fn().mockResolvedValue(undefined);
    await expect(fromNotifications(notif({ openSettings: ok })).openSettings!()).resolves.toBe(true);
    expect(ok).toHaveBeenCalledTimes(1);
    await expect(fromNotifications(notif({ openSettings: vi.fn().mockRejectedValue(new Error('x')) })).openSettings!()).resolves.toBe(false);
  });
});

describe('fromWebPush keeps the device id in its closure', () => {
  it('uses the id from subscribe for later reads and writes', async () => {
    const web = webPush({
      getDeviceId: () => 'first',
      subscribe: vi.fn().mockResolvedValue({ status: 'subscribed', deviceId: 'second' }),
      loadPrefs: vi.fn().mockResolvedValue(PREFS),
      savePrefs: vi.fn().mockResolvedValue(PREFS),
    });
    const d = fromWebPush(web, 'KEY');
    expect(await d.subscribe()).toEqual({ status: 'subscribed' });
    expect(web.subscribe).toHaveBeenCalledWith('KEY');
    await d.loadPrefs();
    await d.savePrefs({ settings: {} });
    expect(web.loadPrefs).toHaveBeenCalledWith('second');
    expect(web.savePrefs).toHaveBeenCalledWith('second', { settings: {} });
  });
});

describe('fromWebPush: granted permission is not registration', () => {
  const grant = (permission: string) =>
    Object.defineProperty(globalThis, 'Notification', { configurable: true, value: { permission } });
  afterEach(() => {
    delete (globalThis as { Notification?: unknown }).Notification;
  });
  const http = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

  it('granted with no live subscription reads as default, so the enable button shows', async () => {
    grant('granted');
    expect(await fromWebPush(webPush({ hasSubscription: vi.fn().mockResolvedValue(false) }), 'K').permission()).toBe('default');
    expect(await fromWebPush(webPush({ hasSubscription: vi.fn().mockRejectedValue(new Error('x')) }), 'K').permission()).toBe('default');
    expect(await fromWebPush(webPush({ hasSubscription: vi.fn().mockResolvedValue(true) }), 'K').permission()).toBe('granted');
    expect(await fromWebPush(webPush(), 'K').permission()).toBe('granted');
    grant('denied');
    expect(await fromWebPush(webPush({ hasSubscription: vi.fn().mockResolvedValue(false) }), 'K').permission()).toBe('denied');
  });

  it('a 404 never re-registers once the permission is no longer granted (no prompt without a tap)', async () => {
    grant('default');
    const web = webPush({ loadPrefs: vi.fn().mockRejectedValue(http(404)), subscribe: vi.fn() });
    await expect(fromWebPush(web, 'K').loadPrefs()).rejects.toBeInstanceOf(NotRegisteredError);
    expect(web.subscribe).not.toHaveBeenCalled();
  });

  it('a 404 on prefs re-registers once and retries with the new id', async () => {
    grant('granted');
    const loadPrefs = vi.fn().mockRejectedValueOnce(http(404)).mockResolvedValue(PREFS);
    const web = webPush({ getDeviceId: () => 'old', loadPrefs, subscribe: vi.fn().mockResolvedValue({ status: 'subscribed', deviceId: 'new' }) });
    expect(await fromWebPush(web, 'K').loadPrefs()).toBe(PREFS);
    expect(web.subscribe).toHaveBeenCalledWith('K');
    expect(loadPrefs.mock.calls).toEqual([['old'], ['new']]);
  });

  it('a 404 on save re-registers once too', async () => {
    grant('granted');
    const savePrefs = vi.fn().mockRejectedValueOnce(http(404)).mockResolvedValue(PREFS);
    const web = webPush({ savePrefs, subscribe: vi.fn().mockResolvedValue({ status: 'subscribed', deviceId: 'd' }) });
    expect(await fromWebPush(web, 'K').savePrefs({ settings: {} })).toBe(PREFS);
    expect(savePrefs).toHaveBeenCalledTimes(2);
  });

  it('a 404 that re-registering cannot fix throws NotRegisteredError, never the raw HTTP text', async () => {
    grant('granted');
    const failing = webPush({ loadPrefs: vi.fn().mockRejectedValue(http(404)), subscribe: vi.fn().mockResolvedValue({ status: 'vapid_not_configured' }) });
    await expect(fromWebPush(failing, null).loadPrefs()).rejects.toBeInstanceOf(NotRegisteredError);
    const still404 = webPush({ loadPrefs: vi.fn().mockRejectedValue(http(404)), subscribe: vi.fn().mockResolvedValue({ status: 'subscribed', deviceId: 'd' }) });
    await expect(fromWebPush(still404, 'K').loadPrefs()).rejects.toBeInstanceOf(NotRegisteredError);
    expect(still404.subscribe).toHaveBeenCalledTimes(1);
  });

  it('other HTTP errors pass through without re-registering', async () => {
    const web = webPush({ loadPrefs: vi.fn().mockRejectedValue(http(500)) });
    await expect(fromWebPush(web, 'K').loadPrefs()).rejects.toThrow('HTTP 500');
    expect(web.subscribe).not.toHaveBeenCalled();
  });
});

describe('selectDriver', () => {
  it('webPush, then notifications, then unsupported', () => {
    expect(selectDriver({ webPush: webPush(), notifications: notif() }, null)?.deniedHint).toBeUndefined();
    expect(selectDriver({ notifications: notif() }, null)?.deniedHint).toBe(APP_DENIED_HINT);
    expect(selectDriver({}, null)).toBeNull();
  });
});
