// One-time, on the owner's own PC: signs our YouTube channel in for the poster and stores
// the three repo secrets the reel lane needs (docs/social/youtube.md).
//
//   node scripts/ops/youtube-auth.mjs --client-json "<path to the Desktop-app OAuth client JSON>"
//   (optional: --channel "<exact channel title>", default "Long Live Fan Timeline")
//
// Google's installed-app loopback flow with PKCE: a one-off listener on 127.0.0.1 at a random
// port takes the code, so nothing is pasted. The browser opens by itself; the address is also
// printed. The secrets go to `gh secret set` on stdin, never on the command line, never to
// disk and never to the screen. They are only set when the signed-in channel is the expected one.
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';

export const REPO = 'JW-Incorporated/swift2';
export const EXPECTED_CHANNEL = 'Long Live Fan Timeline';
export const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.readonly'];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const CHANNELS_URL = 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true';
const WAIT_MS = 5 * 60_000;

/** `--name value` pairs. */
export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--client-json') out.clientJson = argv[++i];
    else if (argv[i] === '--channel') out.channel = argv[++i];
    else if (argv[i] === '--channel-id') out.channelId = argv[++i];
    else if (argv[i] === '--no-open') out.noOpen = true;
    else throw new Error(`unknown argument ${argv[i]}; use --client-json <path> [--channel "<title>" | --channel-id <UC…>] [--no-open]`);
  }
  if (!out.clientJson) throw new Error('--client-json <path to the Desktop-app OAuth client JSON> is required');
  return out;
}

/** The client id and secret from Google's downloaded JSON ("installed" = a Desktop app). */
export function readClient(text) {
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('the client file is not JSON');
  }
  const app = json.installed;
  if (!app) throw new Error(json.web ? 'this is a "Web application" client; create a "Desktop app" OAuth client instead' : 'the client file has no "installed" section; download the Desktop-app client JSON');
  if (typeof app.client_id !== 'string' || typeof app.client_secret !== 'string') throw new Error('the client file has no client_id or client_secret');
  return { clientId: app.client_id, clientSecret: app.client_secret };
}

const base64url = (buffer) => buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A PKCE pair (S256) and a state value. */
export function pkce() {
  const verifier = base64url(randomBytes(48));
  return { verifier, challenge: base64url(createHash('sha256').update(verifier).digest()), state: base64url(randomBytes(24)) };
}

export function authUrl({ clientId, redirectUri, challenge, state }) {
  const q = new globalThis.URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
  });
  return `${AUTH_URL}?${q}`;
}

/** Listens once on 127.0.0.1 at a random port. `code` resolves with the authorization code. */
export async function listen({ state, waitMs = WAIT_MS }) {
  let settle;
  const code = new Promise((resolve, reject) => {
    settle = { resolve, reject };
  });
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== '/') {
      res.writeHead(404).end();
      return;
    }
    const done = (status, text) => res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(text);
    if (url.searchParams.get('state') !== state) {
      done(400, 'This answer does not belong to this sign-in. Close this tab and run the script again.');
      settle.reject(new Error('the answer carried the wrong state; nothing was stored'));
    } else if (url.searchParams.get('error')) {
      done(400, 'Google did not give access. Close this tab.');
      settle.reject(new Error(`Google did not give access (${url.searchParams.get('error')})`));
    } else if (url.searchParams.get('code')) {
      done(200, 'Signed in. You can close this tab and go back to the terminal.');
      settle.resolve(url.searchParams.get('code'));
    } else {
      done(400, 'No code in this answer.');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const timer = setTimeout(() => settle.reject(new Error('no answer from the browser in 5 minutes')), waitMs);
  const close = () => {
    clearTimeout(timer);
    server.close();
  };
  code.then(close, close);
  return { redirectUri: `http://127.0.0.1:${server.address().port}`, code };
}

/** Exchanges the code for tokens. Returns `{ accessToken, refreshToken }`; never puts a token in an error. */
export async function exchange({ code, clientId, clientSecret, redirectUri, verifier }, fetchImpl = globalThis.fetch) {
  const body = new globalThis.URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier });
  const res = await fetchImpl(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  const json = await res.json().catch(() => null);
  if (!res.ok || typeof json?.access_token !== 'string') throw new Error(`Google gave no token (HTTP ${res.status}${typeof json?.error === 'string' ? ` ${json.error}` : ''})`);
  if (typeof json.refresh_token !== 'string') throw new Error('Google gave no refresh token. Remove this app at https://myaccount.google.com/permissions and run the script again');
  return { accessToken: json.access_token, refreshToken: json.refresh_token };
}

/** The title of the channel the sign-in belongs to. */
export async function channelTitle(accessToken, fetchImpl = globalThis.fetch) {
  return (await channelInfo(accessToken, fetchImpl)).title;
}

/** The one channel this sign-in sees: its id and title. A brand-new channel can read back with an empty title. */
export async function channelInfo(accessToken, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(CHANNELS_URL, { headers: { Authorization: `Bearer ${accessToken}` } });
  const json = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(json?.items)) throw new Error(`the channel could not be read (HTTP ${res.status})`);
  if (json.items.length !== 1) throw new Error(`the sign-in sees ${json.items.length} channels; pick the account that owns the channel in Google's chooser`);
  return { id: String(json.items[0]?.id ?? ''), title: String(json.items[0]?.snippet?.title ?? '') };
}

/** `gh secret set NAME --repo REPO`, the value on stdin. Never echoes it. */
export function setSecret(name, value, spawnImpl = spawn) {
  return new Promise((resolve, reject) => {
    const child = spawnImpl('gh', ['secret', 'set', name, '--repo', REPO], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    let err = '';
    child.stderr?.on('data', (d) => {
      err += d;
    });
    child.on('error', (e) => reject(new Error(`gh could not start (${e.code ?? e.message}); is the GitHub CLI installed and signed in?`)));
    child.on('close', (status) => (status === 0 ? resolve() : reject(new Error(`gh secret set ${name} failed (exit ${status}): ${err.split(value).join('[hidden]').trim().slice(0, 200)}`))));
    child.stdin.on('error', () => {}); // gh gone early: its exit status says so
    child.stdin.end(value);
  });
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true, windowsHide: true }).on('error', () => {}).unref();
  } catch {
    // The address is printed as well.
  }
}

/** The whole flow. `deps` replaces the browser, the network and gh in tests. */
export async function run(argv, { fetchImpl = globalThis.fetch, open = openBrowser, set = setSecret, log = console.log, readFile = (p) => readFileSync(p, 'utf8') } = {}) {
  const args = parseArgs(argv);
  const { clientId, clientSecret } = readClient(readFile(args.clientJson));
  const { verifier, challenge, state } = pkce();
  const { redirectUri, code } = await listen({ state });
  const url = authUrl({ clientId, redirectUri, challenge, state });
  log('Opening Google sign-in in your browser. If it does not open, open this address:');
  log(url);
  log('Pick the Google account (or Brand Account) that owns the channel, then allow access.');
  if (!args.noOpen) open(url);
  const tokens = await exchange({ code: await code, clientId, clientSecret, redirectUri, verifier }, fetchImpl);
  const { id, title } = await channelInfo(tokens.accessToken, fetchImpl);
  log(`channel: ${title} (${id})`);
  if (args.channelId) {
    if (id !== args.channelId) throw new Error(`signed in to channel ${id}, not ${args.channelId}. Nothing was stored. Run again and pick the right account`);
  } else {
    const expected = args.channel ?? EXPECTED_CHANNEL;
    if (title !== expected) throw new Error(`signed in to "${title}", not "${expected}". Nothing was stored. Run again and pick the right account, or pass --channel "${title}" if that is the right one`);
  }
  for (const [name, value] of [['YOUTUBE_CLIENT_ID', clientId], ['YOUTUBE_CLIENT_SECRET', clientSecret], ['YOUTUBE_REFRESH_TOKEN', tokens.refreshToken]]) {
    try {
      await set(name, value);
    } catch (err) {
      throw new Error(`${err.message}. The secrets may now be mixed old and new: run this script again`, { cause: err });
    }
    log(`set ${name}`);
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) runMain(() => run(process.argv.slice(2)), { name: 'youtube-auth' });
