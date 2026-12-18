// Test-only: a fake Zernio for the TikTok connector tests, and a builder for
// small mp4 files. No network: an unrouted request throws.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const KEY = 'zrk_test/Secret+Key=0123456789';
export const ACCOUNT_ID = 'acct0000longlive';
export const UPLOAD_URL = 'https://bucket.r2.cloudflarestorage.com/temp/v.mp4?X-Amz-Signature=sig123';
export const PUBLIC_URL = 'https://www.tiktok.com/@long.live.taylor2/video/7300000000000000001';
export const API = 'https://zernio.com/api/v1';

type Json = Record<string, unknown>;
type Init = { method?: string; body?: unknown; headers?: Record<string, string>; redirect?: string };
export type Call = { method: string; url: string; path: string; body: Json | null; headers: Record<string, string>; init: Init };
export type Reply = { status: number; body?: unknown; headers?: Record<string, string>; type?: string; takes?: number } | 'network' | 'hang';

const box = (type: string, ...parts: Buffer[]) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};

/** An mp4 with real headers and empty picture data. */
export function mp4({ seconds = 10, width = 1080, height = 1920, rotated = false, tracks = 1, bytes = 20_000 } = {}) {
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(Math.round(seconds * 1000), 16);
  const tkhd = Buffer.alloc(84);
  const matrix = rotated ? [0, 0x10000, 0, -0x10000, 0, 0] : [0x10000, 0, 0, 0, 0x10000, 0];
  matrix.forEach((value, index) => tkhd.writeInt32BE(value, 40 + index * 4));
  tkhd.writeUInt32BE(width * 65536, 76);
  tkhd.writeUInt32BE(height * 65536, 80);
  const hdlr = Buffer.alloc(24);
  hdlr.write('vide', 8, 'latin1');
  const trak = box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr)));
  const traks: Buffer[] = Array(tracks).fill(trak);
  return Buffer.concat([box('ftyp', Buffer.from('isom0000')), box('moov', box('mvhd', mvhd), ...traks), box('mdat', Buffer.alloc(bytes))]);
}

/** Writes `bytes` to a fresh temp file and returns its path. */
export function tempVideo(bytes: Buffer = mp4()) {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'tiktok-')), 'video.mp4');
  writeFileSync(file, bytes);
  return file;
}

export const account = (over: Json = {}): Json => ({
  _id: ACCOUNT_ID,
  platform: 'tiktok',
  username: 'long.live.taylor2',
  isActive: true,
  enabled: true,
  profileUrl: 'https://www.tiktok.com/@long.live.taylor2',
  ...over,
});
const otherAccount = account({ _id: 'acct0000other', username: 'another.brand', profileUrl: 'https://www.tiktok.com/@another.brand' });

/** A Zernio post record carrying one TikTok entry. */
export const post = (entry: Json = {}, over: Json = {}): Json => ({
  _id: 'post1',
  externalId: 'longlive-tiktok-piece-1',
  status: 'published',
  platforms: [{ platform: 'tiktok', accountId: { _id: ACCOUNT_ID }, status: 'published', platformPostUrl: PUBLIC_URL, ...entry }],
  ...over,
});

const toggles = { allow_comment: { enabled: true }, allow_duet: { enabled: true }, allow_stitch: { enabled: true } };
const ok = (body: unknown): Reply => ({ status: 200, body });

/** Every step succeeding. A test replaces single routes; a list gives one reply per call, the last repeating. */
const happy = () => ({
  accounts: ok({ accounts: [otherAccount, account()] }),
  health: ok({ platform: 'tiktok', username: 'long.live.taylor2', status: 'healthy', tokenStatus: { valid: true }, permissions: { canPost: true }, issues: [] }),
  creator: ok({
    creator: { canPostMore: true },
    privacyLevels: [{ value: 'PUBLIC_TO_EVERYONE' }],
    postingLimits: { maxVideoDurationSec: 600, interactionSettings: toggles },
    commercialContentTypes: [{ value: 'none' }, { value: 'brand_organic' }],
  }),
  byKey: ok({ posts: [] }),
  recent: ok({ posts: [] }),
  waiting: ok({ posts: [] }),
  videos: ok({ posts: [] }),
  presign: ok({ uploadUrl: UPLOAD_URL, publicUrl: 'https://media.zernio.com/temp/v.mp4' }),
  upload: ok(''),
  dryRun: ok({ dryRun: true, canPublish: true, tiktok: [{ accountId: ACCOUNT_ID, canPublish: true, reason: 'ok' }] }),
  create: { status: 201, body: { post: post() } } as Reply,
  read: ok({ post: post() }),
  stats: ok({}),
  commented: ok({ data: [], pagination: { hasMore: false, nextCursor: null }, meta: { accountsQueried: 1, accountsFailed: 0, failedAccounts: [] } }),
  thread: ok({ status: 'success', comments: [], pagination: { hasMore: false } }),
});
export type Routes = { [K in keyof ReturnType<typeof happy>]: Reply | Reply[] };

function routeOf({ method, url, path: at, body }: Call): keyof Routes | null {
  if (method === 'PUT' && url === UPLOAD_URL) return 'upload';
  if (!url.startsWith(`${API}/`)) return null;
  if (method === 'GET' && at === '/accounts') return 'accounts';
  if (method === 'GET' && at.endsWith('/health')) return 'health';
  if (method === 'GET' && at.endsWith('/creator-info')) return 'creator';
  if (method === 'GET' && at === '/posts') return url.includes('externalId=') ? 'byKey' : url.includes('status=') ? 'waiting' : 'recent';
  if (method === 'GET' && /^\/accounts\/\w+\/posts$/.test(at)) return 'videos';
  if (method === 'GET' && at.startsWith('/posts/')) return 'read';
  if (method === 'GET' && at === '/analytics') return 'stats';
  if (method === 'GET' && at === '/inbox/comments') return 'commented';
  if (method === 'GET' && at.startsWith('/inbox/comments/')) return 'thread';
  if (method === 'POST' && at === '/media/presign') return 'presign';
  if (method === 'POST' && at === '/posts') return body?.dryRun === true ? 'dryRun' : 'create';
  return null;
}

/** `deps` for the connector, plus what it sent and logged. Time moves only by its pauses and by a reply's `takes` (ms). */
export function fakeZernio(routes: Partial<Routes> = {}) {
  const all = { ...happy(), ...routes } as Routes;
  const calls: Call[] = [];
  const lines: string[] = [];
  const seen: Record<string, number> = {};
  const clock = { now: Date.now() };
  const sent = (route: keyof Routes) => calls.filter((call) => routeOf(call) === route);
  const fetch = async (input: string, init: Init = {}) => {
    const url = String(input);
    const call: Call = {
      method: init.method ?? 'GET',
      url,
      path: new URL(url).pathname.replace('/api/v1', ''),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
      headers: init.headers ?? {},
      init,
    };
    calls.push(call);
    const route = routeOf(call);
    if (!route) throw new Error(`unexpected fetch ${call.method} ${url}`);
    const reply = all[route];
    const index = seen[route] ?? 0;
    seen[route] = index + 1;
    const answer = Array.isArray(reply) ? reply[Math.min(index, reply.length - 1)] : reply;
    if (answer === 'network') throw Object.assign(new TypeError(`fetch failed for Bearer ${KEY}`), { cause: { code: 'ECONNRESET' } });
    if (answer === 'hang') return new Promise<never>(() => {});
    clock.now += answer.takes ?? 0;
    const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body ?? {});
    return { status: answer.status, type: answer.type ?? 'default', headers: new Headers(answer.headers), text: async () => text };
  };
  const deps = { fetch, apiKey: KEY, sleep: async (ms: number) => void (clock.now += ms), now: () => clock.now, log: (line: string) => void lines.push(line) };
  return { deps, calls, lines, sent, clock };
}
