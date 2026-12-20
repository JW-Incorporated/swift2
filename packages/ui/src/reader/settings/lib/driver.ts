import type { HostNotifications, HostWebPush, NotificationPrefsUpdate } from '../../../host/types';

export type DriverPermission = 'granted' | 'denied' | 'default' | 'unsupported';

export type DriverSubscribeResult =
  | { status: 'subscribed' }
  | { status: 'permission_denied' }
  | { status: 'unsupported' }
  | { status: 'vapid_not_configured' }
  | { status: 'error'; error: string };

/** What the settings page needs from a host. No device id or push token ever passes through it. */
export type SettingsDriver = {
  /** Which host backs this driver: the app's native notifications or the browser's web push. */
  kind: 'native' | 'web';
  permission(): Promise<DriverPermission>;
  subscribe(): Promise<DriverSubscribeResult>;
  unsubscribe(): Promise<{ ok: true } | { ok: false; error: string }>;
  /** App only: true while a turn-off is still waiting for its server write (persisted natively). Absent on the web. */
  optOutPending?(): Promise<boolean>;
  loadPrefs(): Promise<unknown>;
  savePrefs(body: { settings?: object; prefs?: object[] }): Promise<unknown>;
  /** Shown instead of the web "blocked in your browser" copy; the web driver omits it. */
  deniedHint?: string;
  /** App only: opens the phone's Settings for this app after a real denial; false when it could not. Absent (the web) = no settings action. */
  openSettings?(): Promise<boolean>;
  /** Re-read the permission when the page returns to the foreground (the app: the user may have changed it in phone Settings). */
  refreshOnForeground?: boolean;
};

/** Thrown by a driver when the server has no device row for this browser and re-registering failed: show the enable button again. */
export class NotRegisteredError extends Error {
  constructor() {
    super('Notifications are not set up on this browser yet.');
    this.name = 'NotRegisteredError';
  }
}

const isHttp404 = (e: unknown) => typeof e === 'object' && e !== null && (e as { status?: unknown }).status === 404;

/** Browser path: Notification.permission plus a live push subscription; the device id stays in this closure. */
export function fromWebPush(webPush: HostWebPush, vapidPublicKey: string | null): SettingsDriver {
  let deviceId: string | null = null;
  const id = () => (deviceId ??= webPush.getDeviceId());
  const subscribe = async (): Promise<DriverSubscribeResult> => {
    const result = await webPush.subscribe(vapidPublicKey);
    if (result.status === 'subscribed') deviceId = result.deviceId;
    return result.status === 'subscribed' || result.status === 'permission_denied'
      ? { status: result.status }
      : result;
  };
  // A 404 means the server lost (or never had) this browser's device row. Permission is already granted here,
  // so re-registering shows no prompt and reuses the existing subscription; then retry once.
  // Keep this path UI-free: it relies on the grant already being there, never on a user gesture.
  const withRegistration = async <T>(call: () => Promise<T>): Promise<T> => {
    try {
      return await call();
    } catch (e) {
      if (!isHttp404(e)) throw e;
      const stillGranted = typeof Notification !== 'undefined' && Notification.permission === 'granted';
      if (!stillGranted || (await subscribe()).status !== 'subscribed') throw new NotRegisteredError();
      try {
        return await call();
      } catch (retry) {
        throw isHttp404(retry) ? new NotRegisteredError() : retry;
      }
    }
  };
  return {
    kind: 'web',
    permission: async () => {
      if (!webPush.isSupported()) return 'unsupported';
      if (typeof Notification !== 'undefined' && Notification.permission === 'denied') return 'denied';
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return 'default';
      // Granted is not subscribed: a fresh profile can be granted without ever subscribing, and turn-off keeps the grant.
      if (webPush.hasSubscription && !(await webPush.hasSubscription().catch(() => false))) return 'default';
      return 'granted';
    },
    subscribe,
    unsubscribe: () => webPush.unsubscribe(),
    loadPrefs: () => withRegistration(() => webPush.loadPrefs(id())),
    savePrefs: (body) => withRegistration(() => webPush.savePrefs(id(), body)),
  };
}

export const APP_DENIED_HINT =
  'Notifications are turned off for Long Live. Open your phone Settings, then Notifications, to allow them.';

/** Shown when "Open Settings" could not open the phone's Settings (failed or unsupported on this device). */
export const SETTINGS_OPEN_FAILED =
  'Couldn’t open Settings from here. Open your phone’s Settings › Notifications › Long Live to allow them.';

/** App path: everything goes through host.notifications (the native side owns the device id and token). */
export function fromNotifications(n: HostNotifications): SettingsDriver {
  return {
    kind: 'native',
    permission: async () => {
      try {
        const s = await n.status();
        if (s === 'undetermined') return 'default';
        // OS permission is not registration: after an in-app turn-off it stays granted while the push token is cleared.
        if (s === 'granted' && !(await n.registered().catch(() => true))) return 'default';
        return s;
      } catch {
        return 'default';
      }
    },
    subscribe: async () => {
      try {
        const s = await n.request();
        if (s === 'denied') return { status: 'permission_denied' };
        if (s === 'unsupported') return { status: 'unsupported' };
        if (s !== 'granted') return { status: 'error', error: 'Notifications were not enabled.' };
        await n.register();
        return { status: 'subscribed' };
      } catch {
        return { status: 'error', error: 'Could not enable notifications. Try again.' };
      }
    },
    unsubscribe: async () => {
      try {
        await n.unregister();
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not turn off notifications.' };
      }
    },
    optOutPending: n.optOutPending ? async () => (await n.optOutPending!().catch(() => false)) === true : undefined,
    loadPrefs: async () => {
      try {
        return await n.loadPrefs();
      } catch {
        throw new Error('Could not load your settings.');
      }
    },
    savePrefs: async (body) => {
      try {
        return await n.savePrefs(body as NotificationPrefsUpdate);
      } catch {
        throw new Error('Could not save your settings.');
      }
    },
    deniedHint: APP_DENIED_HINT,
    openSettings: n.openSettings ? () => n.openSettings!().then(() => true, () => false) : undefined,
    refreshOnForeground: true,
  };
}

/** webPush ?? notifications ?? unsupported (null). */
export function selectDriver(
  host: { webPush?: HostWebPush; notifications?: HostNotifications },
  vapidPublicKey: string | null,
): SettingsDriver | null {
  if (host.webPush) return fromWebPush(host.webPush, vapidPublicKey);
  if (host.notifications) return fromNotifications(host.notifications);
  return null;
}
