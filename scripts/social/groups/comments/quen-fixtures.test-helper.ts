// A Quen and a Chrome as far as the tests know them. Invented names; nothing here was ever on Facebook.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import { OFF } from '../switches.mjs';
import type { Loose } from '../fixtures.test-helper';
import { home, model, NOW, post, writer } from './fixtures.test-helper';
import { makeDay } from './make.mjs';
import { readDay } from './phone.mjs';
import { quenDay } from './quen.mjs';

export const DAY = '2026-12-16';
export const WORD = 'd00rw0rd';
export const ME = 'Example Person';
export type Home = ReturnType<typeof home>;
export const only = (groupId: string) => (groupId === 'open-porch' ? [post(1), post(2), post(3), post(4)] : []);
export const makeToday = (at: Home) => makeDay({ groupsDir: at.groupsDir, page: at.page, now: () => NOW, ask: model().ask, claude: writer().claude, switches: () => [OFF], open: vi.fn() });
/** A home whose owner has said which profile is theirs, as quen.json does on the real PC. */
export const quenHome = (posts = only) => { const at = home(posts); writeFileSync(path.join(at.groupsDir, 'quen.json'), JSON.stringify({ expectedProfileName: ME })); return at; };
export const cardsOf = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, url: `https://www.facebook.com/groups/example-open-porch/posts/${100 + i}/`, groupName: 'Example Open Porch', groupId: 'open-porch', rank: i % 3, options: [`comment ${i}`, 'other'] }));
export const oneCard = (id: string, n: number) => [{ ...cardsOf(1)[0], id, url: `https://www.facebook.com/groups/example-open-porch/posts/${n}/` }];
export const at = (offset: number) => NOW + offset * 86_400_000 + 3_000_000;
export const iso = (offset: number) => new Date(at(offset)).toISOString();
export const ids = (where: Home, date = DAY) => readDay(where.dir, date).cards.map(({ id }: Loose) => id);
export const stateOf = (where: Home) => JSON.parse(readFileSync(path.join(where.dir, 'quen', 'state.json'), 'utf8'));

export type Step = { n: number; kind: 'door' | 'post' | 'check'; id: string | null; option: string | null; text: string; file: string };
/** What an honest Quen answers. */
export const honest = ({ n, kind, id, option }: Step): Loose => (kind === 'door' ? { step: n, door: WORD, account: ME }
  : kind === 'post' ? { step: n, id, option, status: 'posted', seen: { by: ME, comment: String(7_000_000 + n) } }
    : { step: n, id, status: 'still-up', reactions: 2, replies: 1 });

/**
 * agent-bridge and the Quen behind it: every line it gets is a step file, which it reads and answers.
 * `quen` may answer a step differently (an object), not at all (null), or as usual (undefined).
 * `delivered` says whether a line arrives.
 */
export function fakeQuen({ session = 'quen-1' as string | null, delivered = (() => true) as (step: Step) => boolean, quen = (() => undefined) as (step: Step) => Loose | null | undefined } = {}) {
  const steps: Step[] = [];
  const bridge = {
    find: async () => session,
    send: async (_id: string, line: string) => {
      const file = /^Read (\S+\.md) and do it\.$/.exec(line)![1];
      const text = readFileSync(file, 'utf8');
      const kind = text.includes('which Chrome, and which name') ? 'door' : text.includes('post one comment') ? 'post' : 'check';
      const step: Step = { n: Number(/-step-(\d+)\.md$/.exec(file)![1]), kind, id: /^id: (.+)$/m.exec(text)?.[1] ?? null, option: /^Option id: (.+)$/m.exec(text)?.[1] ?? null, text, file };
      if (!delivered(step)) return false;
      steps.push(step);
      const answer = quen(step);
      if (answer !== null) writeFileSync(file.replace(/\.md$/, '.json'), typeof answer === 'string' ? answer : JSON.stringify(answer ?? honest(step)));
      return true;
    },
  };
  return { bridge, steps, kinds: () => steps.map(({ kind }) => kind), posts: () => steps.filter(({ kind }) => kind === 'post').map(({ id }) => id) };
}

/** The Chrome profile: usable unless `refusal` names a code; `open` can be made to fail. */
export function fakeChrome({ refusal = null as string | null, fail = null as string | null } = {}) {
  const seen = { opened: 0, closed: 0 };
  return { seen, chrome: { refusal: async () => refusal, open: async () => { if (fail) throw new Error(fail); seen.opened += 1; return { browserId: 'chrome:test-instance', word: WORD, url: 'http://127.0.0.1:9/door', close: async () => { seen.closed += 1; } }; } } };
}

/** One start on day `offset` (0 = the first day), with an honest Quen, a usable Chrome and no waiting unless told otherwise. */
export const start = (where: Home, offset = 0, extra: Loose = {}) => quenDay({ groupsDir: where.groupsDir, now: () => at(offset), switches: () => [OFF], bridge: fakeQuen().bridge, chrome: fakeChrome().chrome, wait: async () => {}, ...extra });
