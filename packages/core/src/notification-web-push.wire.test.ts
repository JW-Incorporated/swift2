// Runs the REAL web-push library (the sibling test mocks it) up to the socket:
// https.request is replaced, so nothing can reach a push service. The request
// is then decrypted and verified with node:crypto alone, the way a browser
// (RFC 8291 payload) and a push service (RFC 8292 VAPID) would.
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import https from 'node:https';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendWebPushBatch } from './notification-web-push';

interface CapturedRequest {
  options: https.RequestOptions & { headers: Record<string, string | number> };
  body: Buffer;
}

const b64 = (b: Buffer) => b.toString('base64url');
const hkdf = (salt: Buffer, key: Buffer, info: Buffer, length: number) =>
  Buffer.from(crypto.hkdfSync('sha256', key, salt, info, length));

function keyPair() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return ecdh;
}

/** RFC 8188 header (salt 16, record size 4, key length 1, sender key) + one AES-128-GCM record. */
function decrypt(body: Buffer, browser: crypto.ECDH, auth: Buffer): string {
  const salt = body.subarray(0, 16);
  const keyEnd = 21 + body[20]!;
  const senderKey = body.subarray(21, keyEnd);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), browser.getPublicKey(), senderKey]);
  const ikm = hkdf(auth, browser.computeSecret(senderKey), keyInfo, 32);
  const key = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const decipher = crypto.createDecipheriv('aes-128-gcm', key, nonce);
  decipher.setAuthTag(body.subarray(-16));
  const padded = Buffer.concat([decipher.update(body.subarray(keyEnd, -16)), decipher.final()]);
  return padded.subarray(0, padded.lastIndexOf(2)).toString('utf8'); // 0x02 marks the last record
}

const vapid = keyPair();
const browser = keyPair();
const auth = crypto.randomBytes(16);
let requests: CapturedRequest[];
let respond: { statusCode: number; body: string };

beforeEach(() => {
  requests = [];
  respond = { statusCode: 201, body: '' };
  vi.stubEnv('VAPID_PUBLIC_KEY', b64(vapid.getPublicKey()));
  vi.stubEnv('VAPID_PRIVATE_KEY', b64(vapid.getPrivateKey()));
  vi.stubEnv('VAPID_SUBJECT', 'mailto:ops@longlivets.com');
  vi.spyOn(https, 'request').mockImplementation(((
    options: CapturedRequest['options'],
    onResponse: (res: EventEmitter & { statusCode: number; headers: object }) => void,
  ) => {
    const chunks: Buffer[] = [];
    return Object.assign(new EventEmitter(), {
      write: (chunk: Buffer) => chunks.push(Buffer.from(chunk)),
      end: () => {
        requests.push({ options, body: Buffer.concat(chunks) });
        const res = Object.assign(new EventEmitter(), { statusCode: respond.statusCode, headers: {} });
        onResponse(res);
        if (respond.body) res.emit('data', respond.body);
        res.emit('end');
      },
    });
  }) as unknown as typeof https.request);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const send = () =>
  sendWebPushBatch([
    {
      deviceId: 'device-1',
      subscriptionJson: JSON.stringify({
        endpoint: 'https://push.invalid/wpush/v2/abc?x=1',
        keys: { p256dh: b64(browser.getPublicKey()), auth: b64(auth) },
      }),
      title: 'Title é',
      body: 'Body',
      deepLink: 'https://www.longlivets.com/',
      deliveryToken: 'token-1',
    },
  ]);

describe('sendWebPushBatch on the wire', () => {
  it('sends a payload the subscribed browser can decrypt', async () => {
    expect(await send()).toEqual([{ ok: true, deviceId: 'device-1' }]);
    expect(requests).toHaveLength(1);
    const { options, body } = requests[0]!;
    expect(options).toMatchObject({ hostname: 'push.invalid', path: '/wpush/v2/abc?x=1', method: 'POST' });
    expect(options.headers['Content-Encoding']).toBe('aes128gcm');
    expect(options.headers['Content-Length']).toBe(body.length);
    expect(Number(options.headers.TTL)).toBeGreaterThan(0);
    expect(JSON.parse(decrypt(body, browser, auth))).toEqual({
      title: 'Title é',
      body: 'Body',
      deepLink: 'https://www.longlivets.com/',
      deliveryToken: 'token-1',
    });
  });

  it('signs the VAPID token for the push service with our key', async () => {
    await send();
    const header = String(requests[0]!.options.headers.Authorization);
    const [, token, publicKey] = /^vapid t=([^,]+), k=(.+)$/.exec(header)!;
    expect(publicKey).toBe(b64(vapid.getPublicKey()));
    const [head, claims, signature] = token!.split('.');
    const parsed = JSON.parse(Buffer.from(claims!, 'base64url').toString());
    expect(parsed).toMatchObject({ aud: 'https://push.invalid', sub: 'mailto:ops@longlivets.com' });
    const secondsLeft = parsed.exp - Date.now() / 1000;
    expect(secondsLeft).toBeGreaterThan(0);
    expect(secondsLeft).toBeLessThanOrEqual(24 * 60 * 60); // RFC 8292 maximum
    const point = vapid.getPublicKey();
    const key = crypto.createPublicKey({
      format: 'jwk',
      key: { kty: 'EC', crv: 'P-256', x: b64(point.subarray(1, 33)), y: b64(point.subarray(33)) },
    });
    expect(
      crypto.verify('sha256', Buffer.from(`${head}.${claims}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature!, 'base64url')),
    ).toBe(true);
  });

  it('still reads the status code off the library error', async () => {
    respond = { statusCode: 410, body: 'gone' };
    expect(await send()).toMatchObject([{ ok: false, invalidToken: true, error: 'HTTP 410' }]);
    respond = { statusCode: 500, body: 'oops' };
    expect(await send()).toMatchObject([{ ok: false, invalidToken: false, error: 'HTTP 500 oops' }]);
  });
});
