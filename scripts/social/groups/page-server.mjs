// Serves the page of one card on this PC only, and writes the answers into the ledger. It takes
// answers from its own page alone, and ends by itself: some minutes after the answer, or at night.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { clearInterval, setInterval } from 'node:timers';
import { addDays, dayOf } from './days.mjs';
import { readLedger } from './ledger.mjs';
import { pageHtml } from './page.mjs';
import { groupById } from './registry.mjs';

const HOUR_MS = 3_600_000;
/** How far back the page asks about cards, and lets a removal be reported. */
const LOOK_BACK_DAYS = 14;
const ANSWERS = ['posted', 'pending', 'skipped', 'unused', 'unanswered', 'pressing'];
const CLOSED = new Set(['posted', 'pending', 'skipped', 'unused', 'removed', 'warning']);

/** What became of a card: the last word about it, or about its group since it went out. */
export function stateOf(events, offer) {
  const since = events.slice(events.findIndex(({ event, postId }) => event === 'offered' && postId === offer.postId));
  const last = since.findLast(({ event, postId, groupId }) => (postId === offer.postId && ANSWERS.includes(event)) || (groupId === offer.groupId && ['removed', 'warning'].includes(event)));
  return last?.event ?? 'open';
}

/** The commands of ./cli.mjs behind an answer, or null when it does not fit the state of the card. */
export function commandFor(answer, offer, state) {
  const card = ['--card', offer.postId];
  if (answer === 'removed') return ['record', 'removed', '--group', offer.groupId];
  if (answer === 'warning') return ['record', 'warning', '--group', offer.groupId, '--note', 'reported on the page'];
  if (answer === 'posted' && ['open', 'pressing', 'unanswered', 'pending'].includes(state)) return ['record', 'posted', ...card];
  if (answer === 'pending' && ['open', 'pressing', 'unanswered'].includes(state)) return ['record', 'pending', ...card];
  // Only the person can know that nothing went out, so this frees the card after a copy as well.
  if (answer === 'no' && ['open', 'pressing', 'unanswered'].includes(state)) return ['record', 'unused', ...card];
  return null;
}

async function bodyOf(req) {
  let text = '';
  for await (const part of req) if ((text += part).length > 4_000) throw new Error('too long');
  return JSON.parse(text);
}

/**
 * Starts the page for `post`. `command(args)` runs the command line and gives `{ code, lines }`,
 * `refresh()` brings the stories up to date. Gives `{ url, done }`; `done` ends with the server.
 */
export async function serveCard({ dir, post, groups, command, refresh = () => {}, now = Date.now, graceMs = 10 * 60_000, tickMs = 30_000 }) {
  const secret = `/${randomBytes(24).toString('hex')}`;
  const group = groupById(post.groupId, groups);
  let answeredAt = null;
  let origin;

  const look = () => {
    const events = readLedger(dir);
    const offers = events.filter(({ event, day }) => event === 'offered' && day > addDays(post.day, -LOOK_BACK_DAYS));
    return { events, offers, state: stateOf(events, post) };
  };
  const page = (nonce) => {
    const { events, offers, state } = look();
    const older = offers.filter(({ postId }) => postId !== post.postId).map((offer) => ({ offer, state: stateOf(events, offer) })).filter(({ state: was }) => ['open', 'pressing', 'unanswered', 'pending', 'posted'].includes(was));
    return pageHtml({ today: { post, state }, group, older, name: (id) => groupById(id, groups)?.name ?? id, nonce });
  };

  async function handle(req) {
    if (req.headers.host !== origin.slice('http://'.length)) return [403];
    if (req.method === 'GET' && req.url === secret) {
      const nonce = randomBytes(16).toString('hex');
      return [200, page(nonce), { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` }];
    }
    if (req.method !== 'POST' || ![`${secret}/go`, `${secret}/answer`].includes(req.url)) return [404];
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return [403];
    const { card, answer } = await bodyOf(req);
    const { events, offers } = look();
    const offer = offers.find(({ postId }) => postId === card);
    let args = null;
    if (offer && req.url.endsWith('/go') && card === post.postId) {
      try {
        await refresh();
      } catch (error) {
        return [200, JSON.stringify({ ok: false, reasons: [error.message] })];
      }
      args = ['record', 'pressing', '--actor', 'person', '--card', card];
    } else if (offer && req.url.endsWith('/answer')) args = commandFor(answer, offer, stateOf(events, offer));
    if (!args) return [200, JSON.stringify({ ok: false, reasons: ['this does not fit what is already noted'] })];
    const { code, lines } = await command(args);
    if (CLOSED.has(look().state)) answeredAt ??= now();
    return [200, JSON.stringify({ ok: code === 0, reasons: code === 0 ? [] : lines.filter((line) => line.startsWith('- ')).map((line) => line.slice(2)) })];
  }

  const server = createServer((req, res) => {
    handle(req).catch(() => [500]).then(([status, body = '', headers = {}]) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', ...headers });
      res.end(body);
    });
  });
  // Port 0: Windows gives a free one, so a taken port cannot stop the page.
  await new Promise((ready, fail) => { server.once('error', fail).listen(0, '127.0.0.1', ready); });
  origin = `http://127.0.0.1:${server.address().port}`;

  const done = new Promise((end) => {
    // Looks at the clock instead of setting one long timer: a PC that sleeps would be late.
    const timer = setInterval(() => {
      // An hour after the day of the card, so a post from the last minutes can still be answered.
      const over = dayOf(now() - HOUR_MS) > post.day;
      if (!over && !(answeredAt !== null && now() - answeredAt >= graceMs)) return;
      clearInterval(timer);
      server.close(() => end(over ? 'end of the day' : 'answered'));
      server.closeAllConnections();
    }, tickMs);
  });
  return { url: `${origin}${secret}`, done };
}
