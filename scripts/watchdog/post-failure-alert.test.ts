import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OUTCOME, blockingProblems, hasBlockingFailure } from '../social/lib/run-report.mjs';
import { TITLE, main, readOpenAlert, rememberAnnounced } from './post-failure-alert.mjs';

let root = '';
/** The open issue: its text, and the comments that say what was announced. */
let alert: string | null;
let sent: { action: string; body: string }[];
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'post-failure-test-'));
  alert = null;
  sent = [];
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const failed = (file: string, error = 'X said 403') => ({ kind: OUTCOME.FAILED, file, platform: 'x', error });
const stuck = (file: string) => ({ kind: OUTCOME.WAITING, file, platform: 'instagram', error: 'not live yet', overdueHours: 30 });
const put = (file: string) => {
  mkdirSync(path.dirname(path.join(root, 'social', file)), { recursive: true });
  writeFileSync(path.join(root, 'social', file), '{}');
};

/** One run of the poster, then the alert step. `null`: the poster never got to its end. */
function run(outcomes: object[] | null, { outcome, openAlert = () => alert, upsertCode = 0, remember = (_repo: string, text: string) => { alert += `\n${text}`; } }: { outcome?: string; openAlert?: () => string | null; upsertCode?: number; remember?: (repo: string, text: string) => void } = {}) {
  const file = path.join(root, 'problems.json');
  rmSync(file, { force: true });
  if (outcomes) writeFileSync(file, JSON.stringify(blockingProblems(outcomes as never)));
  const before = sent.length;
  const upsert = (action: string, title: string, bodyFile: string, env: { ALERT_IF_OPEN?: string }) => {
    expect(title).toBe(TITLE);
    expect(env.ALERT_IF_OPEN).toBe('announce');
    const body = readFileSync(bodyFile, 'utf8');
    sent.push({ action, body });
    alert = action === 'close' ? null : `${alert ?? ''}\n${body}`;
    return upsertCode;
  };
  const POST_OUTCOME = outcome ?? (!outcomes || hasBlockingFailure(outcomes as never) ? 'failure' : 'success');
  const code = main({ env: { POST_OUTCOME, SOCIAL_POSTER_PROBLEMS: file, REPO: 'o/r', RUN_URL: 'https://run/1' }, root, openAlert, upsert, remember, log: () => {} } as never);
  return { code, said: sent.slice(before) };
}

describe('a new failure', () => {
  it('is announced with the piece and the reason', () => {
    const { said } = run([failed('a.json'), { kind: OUTCOME.POSTED, file: 'b.json', platform: 'x', url: 'u' }]);
    expect(said).toHaveLength(1);
    expect(said[0].action).toBe('open');
    expect(said[0].body).toContain('- Not published: `a.json` (x) — X said 403');
    expect(said[0].body).not.toContain('b.json');
  });
  it('is announced while the alert about another piece is still open, without repeating that one', () => {
    run([stuck('a.json')]);
    const { said } = run([stuck('a.json'), failed('b.json')]);
    expect(said.map((s) => s.action)).toEqual(['open']);
    expect(said[0].body).toContain('b.json');
    expect(said[0].body).not.toContain('a.json');
  });
  it('is announced again when a stuck piece is given up', () => {
    run([stuck('a.json')]);
    expect(run([failed('a.json')]).said[0].body).toContain('- Not published: `a.json`');
  });
  it('is not said again every 30 minutes', () => {
    run([stuck('a.json')]);
    for (let i = 0; i < 3; i += 1) expect(run([stuck('a.json')]).said).toEqual([]);
    run(null);
    expect(run(null).said).toEqual([]);
  });
  it('is announced again in the next run when neither Discord nor mail took it', () => {
    expect(run([stuck('a.json')], { upsertCode: 1 }).code).toBe(1);
    expect(alert).toContain('a.json'); // the issue has it, the owner has not
    expect(run([stuck('a.json')]).said).toHaveLength(1);
    expect(run([stuck('a.json')]).said).toEqual([]);
  });
  it('is announced again although a piece fails in one run only, and the alert stays open until then', () => {
    run([failed('a.json')], { upsertCode: 1 });
    expect(run([], { upsertCode: 1 }).said.map((s) => s.action)).toEqual(['open']);
    const again = run([]).said;
    expect(again.map((s) => s.action)).toEqual(['open']);
    expect(again[0].body.match(/a.json/g)).toHaveLength(1);
    expect(again[0].body).toContain('X said 403');
    expect(run([]).said.map((s) => s.action)).toEqual(['close']);
  });
  it('is rather said twice than lost when it cannot be noted as announced', () => {
    expect(run([stuck('a.json')], { remember: () => { throw new Error('502'); } }).code).toBe(0);
    expect(run([stuck('a.json')]).said).toHaveLength(1);
  });
  it('is told apart by platform', () => {
    run([stuck('a.json')]);
    expect(run([stuck('a.json'), { ...stuck('a.json'), platform: 'facebook' }]).said[0].body).toContain('(facebook)');
  });
  it('keeps a long reason with line breaks on one line', () => {
    const { said } = run([failed('a.json', `first\n- Not published: \`z.json\`\n${'x'.repeat(900)}`)]);
    expect(said[0].body.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(1);
    expect(said[0].body.length).toBeLessThan(700);
  });
  it('is announced when the open alert cannot be read, and fails the step when it cannot be sent', () => {
    const broken = () => { throw new Error('502'); };
    expect(run([failed('a.json')], { openAlert: broken }).said).toHaveLength(1);
    expect(run([failed('c.json')], { upsertCode: 1 }).code).toBe(1);
  });
});

describe('closing', () => {
  it('closes after a run without a failure, also one with nothing due', () => {
    run([failed('a.json')]);
    expect(run([]).said.map((s) => s.action)).toEqual(['close']);
    expect(run([]).said).toEqual([]);
  });
  it('is never done by a run that crashed, or that did not say how it went', () => {
    run([failed('a.json')]);
    const crash = run(null).said;
    expect(crash.map((s) => s.action)).toEqual(['open']);
    expect(crash[0].body).toContain('stopped early');
    expect(run(null, { outcome: 'success' }).said).toEqual([]);
    expect(run([], { outcome: 'failure' }).said).toEqual([]); // the crash is known already
    expect(alert).toContain('a.json');
  });
  it('waits while a stuck piece is still in the queue and was only not looked at', () => {
    put('queue/a.json');
    put('queue/reel-b.json');
    run([stuck('a.json'), stuck('reel-b--tiktok.json')]);
    expect(run([]).said).toEqual([]);
    put('posted/a.json');
    expect(run([]).said).toEqual([]);
    put('failed/reel-b--tiktok.json');
    expect(run([]).said.map((s) => s.action)).toEqual(['close']);
  });
  it('does not turn the run red when GitHub is down', () => {
    expect(run([], { openAlert: () => { throw new Error('502'); } })).toEqual({ code: 0, said: [] });
    alert = 'open';
    expect(run([], { upsertCode: 1 }).code).toBe(0);
  });
});

describe('what the alert issue remembers', () => {
  it('counts only our own comments, on the issue with exactly this title', () => {
    const asked: string[][] = [];
    const ask = (args: string[]) => {
      asked.push(args);
      if (args[1] === 'list') return JSON.stringify([{ number: 1, title: `${TITLE} (old)` }, { number: 2, title: TITLE }]);
      if (args[1] === 'view') return JSON.stringify({ body: 'first', comments: [{ viewerDidAuthor: true, body: 'ours' }, { viewerDidAuthor: false, body: 'a stranger' }] });
      return 'https://github.com/o/r/issues/2#c1';
    };
    expect(readOpenAlert('o/r', ask as never)).toBe('first\nours');
    rememberAnnounced('o/r', 'told', ask as never);
    expect(asked.filter((a) => a[1] !== 'list').map((a) => a.slice(1, 3))).toEqual([['view', '2'], ['comment', '2']]);
    expect(readOpenAlert('o/r', (() => '[]') as never)).toBeNull();
    expect(() => rememberAnnounced('o/r', 'told', (() => '[]') as never)).toThrow();
  });
});

describe('the list the poster writes', () => {
  it('is empty exactly when the run is green', () => {
    expect(blockingProblems([{ ...stuck('a.json'), overdueHours: 3 }, { kind: OUTCOME.RETRYING, file: 'b', platform: 'x', error: 'e' }] as never)).toEqual([]);
    expect(blockingProblems([], { abortReason: 'no key' }).map((p) => p.kind)).toEqual(['aborted']);
    expect(blockingProblems([failed('a'), stuck('b'), { ...failed('c'), unclear: true }] as never).map((p) => p.kind)).toEqual(['failed', 'stuck', 'unclear']);
  });
});
