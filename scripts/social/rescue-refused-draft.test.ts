// Same-day rescue (docs/decisions.md 2026-12-02): eligibility, the once-per-UTC-day budget, the
// freeze/cut-off/switch bounds, "judge failed to run" is not a refusal, the exact gh writes, and the
// `refusedToday` input read back from the close comment.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CUTOFF_HOUR_UTC, closeComment, freezeActive, reasonsByFile, reelPlan, refusedItems, rescue } from './rescue-refused-draft.mjs';
import { REFUSED_TEXT_CAP, refusedToday, replaceMarker, replacedOn, rescueMarker, sanitize } from './lib/rescue-marker.mjs';
import { judgedContent } from './lib/reel-item.mjs';
import { reelItem } from './lib/reel-test-item.ts';
import { bodyHash, JUDGE_MODEL } from './lib/judge-rubric.mjs';
import { buildDraftInputs } from './lib/draft-inputs.mjs';

const NOW = Date.parse('2026-12-02T13:00:00Z');
const REPO = 'JW-Incorporated/swift2';
const BODY = 'a caption';
const judge = (scores: Record<string, number>, over: Record<string, unknown> = {}) => ({ model: JUDGE_MODEL, scores, at: '2026-12-02T12:00:00Z', bodyHash: bodyHash(BODY), sig: 'x', ...over });
const REFUSING = { onVoice: 5, specific: 3, formula: 4, notEmbarrassed: 4 };
const queueItem = (over: Record<string, unknown> = {}) => ({ platform: 'instagram', campaign: 'on-this-day:x', scheduledAt: '2026-12-02T23:00:00Z', body: BODY, critique: { judge: judge(REFUSING) }, ...over });
const comment = (body: string, login = 'sffan15-sys') => ({ author: { login }, body });
const closedPr = (over: Record<string, unknown> = {}) => ({ number: 7272, closedAt: '2026-12-02T12:30:00Z', headRefName: 'tree/draft/2026-12-02', comments: [comment(`${rescueMarker('2026-12-02')}\ntext`)], ...over });

function fakeGh(o: { pr?: Record<string, unknown>; item?: unknown; closed?: unknown[]; comments?: unknown[]; runs?: Record<string, unknown>; headAfter?: string; failClose?: boolean; failDelete?: boolean; failDispatch?: boolean; refGone?: boolean } = {}) {
  const calls: string[][] = [];
  let views = 0;
  const run = (args: string[]) => {
    calls.push(args);
    if (o.failClose && args[0] === 'pr' && args[1] === 'close') throw new Error('close boom');
    if (args[0] === 'api' && args[1] === '--method') {
      if (o.failDelete) throw new Error('delete boom');
      return '';
    }
    if (args[0] === 'api' && args[1].includes('/git/ref/heads/')) {
      if (o.refGone) throw new Error('gh: Not Found (HTTP 404)');
      return '{}';
    }
    if (o.failDispatch && args[0] === 'workflow') throw new Error('dispatch boom');
    if (args[0] === 'api' && args[1].endsWith('/pulls/7291')) {
      views += 1;
      const pr = { number: 7291, state: 'open', merged: false, head: { sha: views > 1 && o.headAfter ? o.headAfter : 'sha1', ref: 'tree/draft/2026-12-02', repo: { full_name: REPO } }, base: { repo: { full_name: REPO } }, user: { login: 'claude[bot]' }, labels: [{ name: 'tree' }, { name: 'social-draft' }], ...o.pr };
      return JSON.stringify(pr);
    }
    if (args[0] === 'api' && args[1].includes('/pulls/7291/files')) return JSON.stringify([{ filename: 'social/queue/a.json' }, { filename: 'apps/web/public/x.jpg' }]);
    if (args[0] === 'api' && args[1].includes('/issues/7291/comments')) return JSON.stringify(o.comments ?? []);
    if (args[0] === 'api' && args[1].includes('/actions/runs/')) {
      const found = o.runs?.[args[1].split('/').at(-1) as string];
      if (!found) throw new Error('gh: Not Found (HTTP 404)');
      return JSON.stringify(found);
    }
    if (args[0] === 'api' && args[1].includes('/contents/')) return JSON.stringify({ content: Buffer.from(JSON.stringify(o.item ?? queueItem())).toString('base64') });
    if (args[0] === 'pr' && args[1] === 'list') return JSON.stringify(o.closed ?? []);
    return '';
  };
  return { run, calls };
}
const go = (g: ReturnType<typeof fakeGh>, over: Record<string, unknown> = {}) => rescue(g.run, { repo: REPO, pr: 7291, nowMs: NOW, ...over });
const writes = (g: ReturnType<typeof fakeGh>) => g.calls.filter((c) => !((c[0] === 'api' && c[1] !== '--method') || (c[0] === 'pr' && c[1] === 'list')));

describe('eligibility', () => {
  it('rescues an open Tree-authored social-draft PR on a tree/draft branch with a below-bar score', () => {
    expect(go(fakeGh()).action).toBe('rescue');
  });
  it.each([
    ['an event draft branch', { head: { sha: 'sha1', ref: 'tree/draft/2026-12-02-event-7291', repo: { full_name: REPO } } }, /daily tree\/draft\/<date> branch \(event drafts are never rescued\)/],
    ['a non tree/draft branch', { head: { sha: 'sha1', ref: 'feature/x', repo: { full_name: REPO } } }, /not a daily tree\/draft/],
    ['a missing social-draft label', { labels: [{ name: 'tree' }] }, /label/],
    ['a hold label', { labels: [{ name: 'social-draft' }, { name: 'hold' }] }, /hold/],
    ['a non-Tree author', { user: { login: 'someone' } }, /not a Tree identity/],
    ['a closed PR', { state: 'closed' }, /not open/],
    ['a merged PR', { merged: true }, /not open/],
    ['a fork head', { head: { sha: 'sha1', ref: 'tree/draft/2026-12-02', repo: { full_name: 'fork/swift2' } } }, /not in this repository/],
  ])('refuses %s', (_name, pr, why) => {
    const r = go(fakeGh({ pr }));
    expect(r.action).toBe('refuse');
    expect(r.reason).toMatch(why);
  });
  it('accepts either Tree author identity', () => {
    expect(go(fakeGh({ pr: { user: { login: 'sffan15-sys' } } })).action).toBe('rescue');
  });
});

describe('a judge that did not finish is not a refusal', () => {
  it.each([
    ['no judge record at all', queueItem({ critique: {} })],
    ['every score at the bar', queueItem({ critique: { judge: judge({ onVoice: 4, specific: 4, formula: 5, notEmbarrassed: 4 }) } })],
    ['a record for an earlier body', queueItem({ critique: { judge: judge(REFUSING, { bodyHash: 'stale' }) } })],
    ['an unsigned record (no SOCIAL_JUDGE_KEY)', queueItem({ critique: { judge: judge(REFUSING, { sig: undefined }) } })],
    ['an empty signature', queueItem({ critique: { judge: judge(REFUSING, { sig: '' }) } })],
    ['a record from another model', queueItem({ critique: { judge: judge(REFUSING, { model: 'other' }) } })],
    ['malformed scores', queueItem({ critique: { judge: judge({ onVoice: 'x' } as never) } })],
  ])('leaves the PR alone: %s', (_name, item) => {
    const g = fakeGh({ item });
    const r = go(g, { apply: true });
    expect(r.action).toBe('refuse');
    expect(r.reason).toMatch(/did not finish/);
    expect(writes(g)).toEqual([]);
  });
  it('reads the failing dimensions off the record', () => {
    expect(refusedItems([{ path: 'social/queue/a.json', data: queueItem() }])).toEqual([{ file: 'a.json', campaign: 'on-this-day:x', platform: 'instagram', scheduledAt: '2026-12-02T23:00:00Z', below: ['specific 3'] }]);
  });
});

describe('the one-rescue-per-UTC-day budget', () => {
  it('refuses when a trusted close comment carries today\'s marker', () => {
    const r = go(fakeGh({ closed: [closedPr()] }));
    expect(r.action).toBe('refuse');
    expect(r.reason).toMatch(/already spent \(PR #7272\)/);
  });
  it('allows it when the marker is yesterday\'s', () => {
    expect(go(fakeGh({ closed: [closedPr({ comments: [comment(`${rescueMarker('2026-12-01')}\ntext`)] })] })).action).toBe('rescue');
  });
  it('ignores a hand-closed `retired:` comment without the marker, a marker from an untrusted commenter, and a non-draft branch', () => {
    const closed = [
      closedPr({ comments: [comment('retired: judge refused, closed by hand')] }),
      closedPr({ comments: [comment(`${rescueMarker('2026-12-02')}`, 'random-user')] }),
      closedPr({ headRefName: 'feature/x' }),
      closedPr({ headRefName: 'tree/draft/2026-12-02-event-7' }),
    ];
    expect(go(fakeGh({ closed })).action).toBe('rescue');
  });
  it('lists today\'s closed unmerged social-draft PRs read-only', () => {
    const g = fakeGh();
    go(g);
    const list = g.calls.find((c) => c[0] === 'pr' && c[1] === 'list')!;
    expect(list).toContain('is:unmerged closed:>=2026-12-02');
    expect(list).toContain('social-draft');
  });
});

describe('bounds: freeze, switch, cut-off, scheduledAt', () => {
  it('mirrors social-tree-approve on SOCIAL_FREEZE', () => {
    expect([freezeActive(''), freezeActive('false'), freezeActive('0'), freezeActive('true'), freezeActive('1')]).toEqual([false, false, false, true, true]);
    expect(go(fakeGh(), { freeze: 'true' }).reason).toMatch(/SOCIAL_FREEZE/);
    expect(go(fakeGh(), { freeze: 'false' }).action).toBe('rescue');
  });
  it('is on unless SOCIAL_RESCUE_ENABLED is exactly "false"', () => {
    expect(go(fakeGh(), { enabled: 'false' }).reason).toMatch(/SOCIAL_RESCUE_ENABLED/);
    for (const v of ['', 'true', 'FALSE', '0']) expect(go(fakeGh(), { enabled: v }).action).toBe('rescue');
  });
  it(`refuses at ${CUTOFF_HOUR_UTC}:00Z and allows the minute before`, () => {
    expect(go(fakeGh(), { nowMs: Date.parse('2026-12-02T21:00:00Z') }).reason).toMatch(/cut-off/);
    expect(go(fakeGh(), { nowMs: Date.parse('2026-12-02T20:59:00Z') }).action).toBe('rescue');
  });
  it('requires scheduledAt today or tomorrow', () => {
    const at = (scheduledAt: string | undefined) => go(fakeGh({ item: queueItem({ scheduledAt }) }));
    expect(at('2026-12-03T15:00:00Z').action).toBe('rescue');
    expect(at('2026-12-04T15:00:00Z').reason).toMatch(/not today or tomorrow/);
    expect(at('2026-12-01T15:00:00Z').action).toBe('refuse');
    expect(at('not a date').action).toBe('refuse');
    expect(at(undefined).action).toBe('refuse');
  });
});

describe('what apply does', () => {
  it('dry run (the default) makes no write', () => {
    const g = fakeGh();
    const r = go(g);
    expect(r.applied).toBe(false);
    expect(writes(g)).toEqual([]);
  });
  it('closes unmerged with the marker comment, deletes the branch, dispatches Tree once, and nothing else', () => {
    const g = fakeGh();
    const r = go(g, { apply: true });
    expect(r.applied).toBe(true);
    const w = writes(g);
    expect(w).toEqual([
      ['pr', 'close', '7291', '--repo', REPO, '--comment', r.body],
      ['api', '--method', 'DELETE', `repos/${REPO}/git/refs/heads/tree/draft/2026-12-02`],
      ['workflow', 'run', 'routine-tree-daily-draft.yml', '--repo', REPO, '--ref', 'main'],
    ]);
    const flat = g.calls.filter((c) => c[1] !== '--method').map((c) => c.filter((a) => a !== r.body)).flat().join(' ');
    expect(g.calls.some((c) => c[0] === 'pr' && c[1] === 'merge')).toBe(false);
    expect(flat).not.toMatch(/social-poster|social-tree-approve|--method|-X |-f /);
    expect(r.body!.split('\n')[0]).toBe('retired: judge refused after one rewrite (rescue 2026-12-02)');
  });
  it('closes without --delete-branch, then deletes the branch, then dispatches (a leftover branch would block the redraft)', () => {
    const g = fakeGh();
    go(g, { apply: true });
    const at = (m: (c: string[]) => boolean) => g.calls.findIndex(m);
    const close = at((c) => c[0] === 'pr' && c[1] === 'close');
    const del = at((c) => c[1] === '--method');
    const dispatch = at((c) => c[0] === 'workflow');
    expect(g.calls[close]).not.toContain('--delete-branch');
    expect(close).toBeLessThan(del);
    expect(del).toBeLessThan(dispatch);
  });
  it('a failed close stops everything: no delete, no dispatch', () => {
    const g = fakeGh({ failClose: true });
    expect(() => go(g, { apply: true })).toThrow(/close boom/);
    expect(g.calls.some((c) => c[0] === 'workflow' || c[1] === '--method')).toBe(false);
  });
  it('a failed dispatch after a successful close says so explicitly', () => {
    const g = fakeGh({ failDispatch: true });
    expect(() => go(g, { apply: true })).toThrow(/PR #7291 closed, Tree NOT dispatched — dispatch routine-tree-daily-draft\.yml manually/);
  });
  it('a failed branch delete that left the branch gone is a warning and the dispatch still runs', () => {
    const g = fakeGh({ failDelete: true, refGone: true });
    const r = go(g, { apply: true });
    expect(r.warnings).toHaveLength(1);
    expect(g.calls.some((c) => c[0] === 'workflow')).toBe(true);
  });
  it('a failed branch delete that left the branch in place does not dispatch (the redraft would collide with it)', () => {
    const g = fakeGh({ failDelete: true });
    expect(() => go(g, { apply: true })).toThrow(/closed, branch tree\/draft\/2026-12-02 NOT deleted.*Tree NOT dispatched/);
    expect(g.calls.some((c) => c[0] === 'workflow')).toBe(false);
  });
  it('--apply with an empty GH_TOKEN fails loudly before any gh call', () => {
    const r = spawnSync(process.execPath, [join(__dirname, 'rescue-refused-draft.mjs'), '--apply', '--pr', '1', '--repo', 'o/r'], { env: { ...process.env, GH_TOKEN: '' }, encoding: 'utf8' });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('GH_TOKEN');
  });
  it('re-reads the PR before closing and leaves it if its head moved', () => {
    const g = fakeGh({ headAfter: 'sha2' });
    const r = go(g, { apply: true });
    expect(r.reason).toMatch(/changed while/);
    expect(writes(g)).toEqual([]);
  });
  it('writes nothing under a freeze even with apply', () => {
    const g = fakeGh();
    go(g, { apply: true, freeze: 'true' });
    expect(g.calls).toEqual([]);
  });
});

describe('the close comment', () => {
  const summary = '## Independent social judge\n\n- `a.json`: onVoice 5, specific 3\n  - below 4 — specific: no concrete fact @someone <b>x</b>\n- `b.json`: onVoice 5\n';
  it('parses the below-4 reasons per file, later passes winning', () => {
    const m = reasonsByFile([summary, '- `a.json`: already judged\n', '- `a.json`: x\n  - below 4 — formula: later']);
    expect(m.get('a.json')).toBe('formula: later');
    expect(m.has('b.json')).toBe(false);
  });
  it('is public-safe: no mentions or markup, reasons capped', () => {
    const refused = [{ file: 'a.json', campaign: 'c', platform: 'x', scheduledAt: '2026-12-02T15:00:00Z', below: ['specific 3'] }];
    const body = closeComment('2026-12-02', refused, reasonsByFile([summary]));
    expect(body).not.toMatch(/@|<b>/);
    expect(body).toContain('- campaign c (x, scheduledAt 2026-12-02T15:00:00Z) — below 4: specific 3. Judge: specific: no concrete fact someone x');
    expect(sanitize('y'.repeat(900), 300)).toHaveLength(300);
  });
});

describe('refusedToday', () => {
  const body = `${rescueMarker('2026-12-02')}\nintro line\n- campaign a (x, scheduledAt t) — below 4: specific 3. Judge: [bad](http://evil) <script>x</script> *no* fact\n- campaign b (instagram) — formula 2`;
  it('reads the beat and reasons back from a trusted close comment, stripped of markup', () => {
    const out = refusedToday([closedPr({ number: 7291, comments: [comment(body)] })], NOW);
    expect(out).toHaveLength(1);
    expect(out[0].pr).toBe(7291);
    expect(out[0].refused[0]).toBe('campaign a (x, scheduledAt t) — below 4: specific 3. Judge: bad x no fact');
    expect(out[0].refused[1]).toBe('campaign b (instagram) — formula 2');
  });
  it('caps the text', () => {
    const long = `${rescueMarker('2026-12-02')}\n${Array.from({ length: 10 }, (_, i) => `- ${'z'.repeat(300)}${i}`).join('\n')}`;
    const [entry] = refusedToday([closedPr({ comments: [comment(long)] })], NOW);
    expect(entry.refused.join('').length).toBeLessThanOrEqual(REFUSED_TEXT_CAP);
  });
  it('excludes other days, untrusted commenters and non-draft branches', () => {
    expect(refusedToday([closedPr({ comments: [comment(`${rescueMarker('2026-12-01')}\n- a`)] })], NOW)).toEqual([]);
    expect(refusedToday([closedPr({ comments: [comment(body, 'random-user')] })], NOW)).toEqual([]);
    expect(refusedToday([closedPr({ headRefName: 'feature/x', comments: [comment(body)] })], NOW)).toEqual([]);
    expect(refusedToday(undefined, NOW)).toEqual([]);
  });
  it('is handed to Tree as inputs.refusedToday', () => {
    const inputs = buildDraftInputs({ now: '2026-12-02T11:00:00Z', library: [], calendarMd: '', lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [closedPr({ comments: [comment(body)] })], intents: [], intakeIssues: [], eventStatus: null, warnings: [] });
    expect(inputs.refusedToday).toHaveLength(1);
  });
});

describe('social-draft-judge.yml wiring', () => {
  const raw = readFileSync(join(__dirname, '..', '..', '.github', 'workflows', 'social-draft-judge.yml'), 'utf8');
  const job = raw.slice(raw.indexOf('\n  rescue:'), raw.indexOf('\n  calibrate:'));
  const verdict = raw.slice(raw.indexOf('name: Record that the judge refused'), raw.indexOf('name: Upload the judge summaries'));
  it('runs as its own serialised job gated on the verdict and the switch', () => {
    expect(job).toContain('needs: judge');
    expect(job).toContain("needs.judge.outputs.refused == 'true'");
    expect(job).toContain("vars.SOCIAL_RESCUE_ENABLED != 'false'");
    expect(job).toContain('group: social-same-day-rescue');
    expect(job).toContain('cancel-in-progress: false');
  });
  it('only a run that really signed the records can set the verdict', () => {
    const sign = raw.slice(raw.indexOf('name: Sign the judge records'), raw.indexOf('name: Commit the judge records'));
    expect(sign).toContain('id: sign');
    expect(sign).toContain('if [ -n "${SOCIAL_JUDGE_KEY:-}" ]; then echo "signed=true" >> "$GITHUB_OUTPUT"; fi');
    expect(verdict).toContain("steps.sign.outputs.signed == 'true'");
  });
  it('only the refusal case sets the verdict: judge errors fail their step, which skips it', () => {
    expect(verdict).toContain("steps.judge2.outcome == 'success' && steps.judge2.outputs.all_pass == 'false'");
    expect(verdict).toContain("steps.judge2.outcome == 'skipped' && steps.judge.outputs.all_pass == 'false'");
    expect(verdict).not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
  });
  it('interpolates no expression into a run script and never merges or dispatches the poster', () => {
    const runLines = job.split('\n').filter((l) => /^\s+run:/.test(l));
    expect(runLines.length).toBeGreaterThan(0);
    for (const l of runLines) expect(l).not.toContain('${{');
    expect(job).not.toMatch(/gh pr merge|social-poster|social-tree-approve|secrets\.(?!SOCIAL_POSTER_PAT)/);
  });
});

// docs/decisions.md 2026-12-23: the last step of the same-day rescue. A hold that new words cannot mend gets another
// piece where the lane has a maker; everywhere else the job says, with the reason, that the draft stays held.
describe('another piece when new words cannot mend the hold (docs/decisions.md 2026-12-23)', () => {
  const REEL_REF = 'tree/draft/reel-clue-fearless-vault-scramble-2026';
  const reelPr = (ref = REEL_REF) => ({ head: { sha: 'sha1', ref, repo: { full_name: REPO } }, user: { login: 'sffan15-sys' }, labels: [{ name: 'social-draft' }] });
  const rev = (over: Record<string, unknown> = {}) => ({ v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {}, ...over });
  const REPEAT = rev({ duplicateHit: 'same story as posted reel of 2026-12-20', sameAsPast: null, engaging: null, voice: null, speaksAsTaylor: null });
  /** A planner's reel with the judge's signed verdict on exactly these words. */
  const reel = (over: Record<string, unknown> = {}, scores: Record<string, number> = {}, review: Record<string, unknown> = rev()) => {
    const item = { ...reelItem({ reelId: 'clue-fearless-vault-scramble-2026', scheduledAt: '2026-12-02T20:00:00Z', madeBy: 'planner' }), ...over } as Record<string, unknown> & { body: string };
    const withNote = { ...item, captionBy: { model: 'm', bodyHash: bodyHash(item.body), ...(over.captionBy as object) } };
    return { ...withNote, critique: { judge: { model: JUDGE_MODEL, sig: 'x', at: '2026-12-02T12:00:00Z', bodyHash: bodyHash(judgedContent(withNote as never)), scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4, ...scores }, review } } };
  };
  const SUMMARY = '## Independent social judge (m) — judge pass 1\n\n- `a.json`: onVoice 4, specific 4, formula 4, notEmbarrassed 1\n  - below 4 — notEmbarrassed: framesReadable failed: the last card is cut off\n';
  const spentReel = () => reel({ captionBy: { afterJudge: { round: 2 } } }, { formula: 3 });

  it('a planner\'s reel held as a repeat is closed with the replacement marker and the reel planner is started once', () => {
    const g = fakeGh({ pr: reelPr(), item: reel({}, {}, REPEAT) });
    const r = go(g, { apply: true });
    expect(r).toMatchObject({ action: 'rescue', applied: true, started: 'social-reel-planner.yml' });
    expect(writes(g)).toEqual([
      ['pr', 'close', '7291', '--repo', REPO, '--comment', r.body],
      ['api', '--method', 'DELETE', `repos/${REPO}/git/refs/heads/${REEL_REF}`],
      ['workflow', 'run', 'social-reel-planner.yml', '--repo', REPO, '--ref', 'main', '-f', 'mode=make'],
    ]);
    const [marker, , line] = r.body!.split('\n');
    expect(marker).toBe('replaced: held reel closed for another piece (rescue 2026-12-02)');
    expect(line).toBe('- clue-fearless-vault-scramble-2026: duplicate. Judge: same story as posted reel of 2026-12-20');
    // Not `retired:`: the piece gives its place back, gets no second try with the same film, and Tree never reads it.
    expect(marker.startsWith('retired:')).toBe(false);
    expect(refusedToday([{ number: 7291, closedAt: '2026-12-02T13:00:00Z', headRefName: REEL_REF, comments: [comment(r.body!)] }], NOW)).toEqual([]);
    const all = g.calls.flat().join(' ');
    expect(all).not.toMatch(/social-poster|social-tree-approve|pr merge|"approval"/);
  });

  it('the film itself (the judge\'s own reason says so) and rewrites that are all spent get another piece too', () => {
    const film = go(fakeGh({ pr: reelPr(), item: reel({}, { notEmbarrassed: 1 }) }), { summaries: [SUMMARY] });
    expect(film.action).toBe('rescue');
    expect(film.body).toContain('- clue-fearless-vault-scramble-2026: pictures. Judge: framesReadable failed: the last card is cut off');
    // A run that picked the held draft up again has no reason of its own: the judge's earlier comment has it. Only a
    // comment of the judge workflow counts: by the bot, naming a run that GitHub says is a run of that workflow and
    // that was running when the comment was written (rescue-state.mjs judgeOwn).
    const RUN = { path: '.github/workflows/social-draft-judge.yml', status: 'completed', created_at: '2026-12-02T12:00:00Z', updated_at: '2026-12-02T12:10:00Z' };
    const bot = (login: string, body = `${SUMMARY}\n<!-- social-draft-judge run 501 -->`, created_at = '2026-12-02T12:08:00Z') => [{ user: { login }, body, created_at }];
    const filmHeld = (comments: unknown[], runs: Record<string, unknown> = { 501: RUN }) => go(fakeGh({ pr: reelPr(), item: reel({}, { notEmbarrassed: 1 }), comments, runs }));
    expect(filmHeld(bot('github-actions[bot]')).body).toContain('pictures. Judge: framesReadable failed');
    expect(filmHeld(bot('mallory')).reason).toMatch(/a rewrite can still answer the hold/);
    // A draft with no run line on it at all was judged before the run line existed: its comment is read as it always was.
    expect(filmHeld(bot('github-actions[bot]', SUMMARY, '2026-12-02T12:08:00Z')).body).toContain('pictures. Judge: framesReadable failed');
    // Once the PR has a run line, a comment without one that comes after it is not the workflow's.
    const first = bot('github-actions[bot]', '## Independent social judge (m) — judge pass 1\n\n- `other.json`: already judged\n<!-- social-draft-judge run 501 -->');
    expect(filmHeld([...first, ...bot('github-actions[bot]', SUMMARY, '2026-12-02T12:30:00Z')]).reason).toMatch(/a rewrite can still answer the hold/);
    // Another workflow's comment as the same bot: a run of another workflow, or written when no judge run was on.
    expect(filmHeld(bot('github-actions[bot]'), { 501: { ...RUN, path: '.github/workflows/check-drafts.yml' } }).reason).toMatch(/a rewrite can still answer the hold/);
    expect(filmHeld(bot('github-actions[bot]', undefined, '2026-12-02T15:00:00Z')).reason).toMatch(/a rewrite can still answer the hold/);
    expect(filmHeld(bot('github-actions[bot]'), {}).reason).toMatch(/a rewrite can still answer the hold/);
    const spent = go(fakeGh({ pr: reelPr(), item: spentReel() }));
    expect(spent.body).toContain('- clue-fearless-vault-scramble-2026: rewrites-spent. Judge: still held after 2 tries at a rewrite');
    expect(reelPlan([{ path: 'social/queue/a.json', data: spentReel() }]).held).toHaveLength(1);
    expect(reelPlan([{ path: 'social/queue/a.json', data: null }]).refuse).toMatch(/cannot be read/);
    expect(reelPlan([]).refuse).toMatch(/cannot be read/);
  });

  it('a reel a rewrite can still answer is left to the sweep, and a pass or an unsigned record is no hold', () => {
    const g = fakeGh({ pr: reelPr(), item: reel({}, { formula: 3 }) });
    expect(go(g, { apply: true })).toMatchObject({ action: 'refuse', reason: expect.stringContaining('a rewrite can still answer the hold') });
    expect(writes(g)).toEqual([]);
    // But not for ever. The run that picked the held reel up again and pushed nothing (--last: the model did not answer)
    // is the last one for that commit, so the reel is replaced instead of waiting held until its deadline.
    const end = fakeGh({ pr: reelPr(), item: reel({}, { formula: 3 }) });
    const r = go(end, { apply: true, last: true });
    expect(r).toMatchObject({ action: 'rescue', applied: true, started: 'social-reel-planner.yml' });
    expect(r.body).toContain('- clue-fearless-vault-scramble-2026: no-rewrite-made. Judge: no rewrite could be made (formula 3)');
    expect(reelPlan([{ path: 'social/queue/a.json', data: reel({}, { formula: 3 }) }], [], { last: true }).held).toMatchObject([{ remedy: 'replace', cause: 'no-rewrite-made' }]);
    // A pass stays a pass and a reel made by hand stays held, whatever the flag says.
    expect(go(fakeGh({ pr: reelPr(), item: reel() }), { last: true }).reason).toMatch(/no signed judge record on the PR head holds this reel/);
    const hand = reel({ madeBy: undefined, captionBy: undefined }, { formula: 3 });
    expect(go(fakeGh({ pr: reelPr('tree/draft/reel-blank-spaces-single-2011-2026-12-23'), item: hand }), { last: true }).reason).toMatch(/made by hand/);
    expect(go(fakeGh({ pr: reelPr(), item: reel() })).reason).toMatch(/no signed judge record on the PR head holds this reel/);
    const unsigned = reel({}, {}, REPEAT);
    (unsigned.critique.judge as Record<string, unknown>).sig = '';
    expect(go(fakeGh({ pr: reelPr(), item: unsigned })).reason).toMatch(/no signed judge record/);
  });

  it('a reel made by hand (the series) has no maker: it stays held, and the job says why', () => {
    const byHand = reel({ madeBy: undefined, captionBy: undefined }, {}, REPEAT);
    const g = fakeGh({ pr: reelPr('tree/draft/reel-blank-spaces-single-2011-2026-12-23'), item: byHand });
    expect(go(g, { apply: true })).toMatchObject({ action: 'refuse', reason: expect.stringMatching(/made by hand \(the series\).*stays held/) });
    expect(writes(g)).toEqual([]);
    // While a rewrite can still answer its hold, that is what the job says: the sweep mends it.
    const words = reel({ madeBy: undefined, captionBy: undefined, critique: {} }, { formula: 3 });
    expect(go(fakeGh({ pr: reelPr('tree/draft/reel-blank-spaces-single-2011-2026-12-23'), item: words })).reason).toMatch(/a rewrite can still answer the hold/);
  });

  it.each([
    ['an event pair', 'tree/draft/2026-12-02-event-8051'],
    ['a planner\'s carousel', 'tree/draft/carousel-eras-tour-outfits-2026-12-24'],
    ['a daily story', 'tree/draft/story-2026-12-02'],
  ])('%s has no maker that can replace it the same day: it stays held, loudly, and nothing is written', (_name, ref) => {
    const g = fakeGh({ pr: reelPr(ref), item: reel({}, {}, REPEAT) });
    const r = go(g, { apply: true });
    expect(r).toMatchObject({ action: 'refuse', reason: expect.stringContaining('nothing can make another one the same day, so it stays held') });
    expect(writes(g)).toEqual([]);
  });

  it('one replacement per UTC day for the reel lane, counted apart from Tree\'s daily rescue', () => {
    const marked = (headRefName: string, body: string, login = 'sffan15-sys') => ({ number: 8055, closedAt: '2026-12-02T12:30:00Z', headRefName, comments: [comment(body, login)] });
    const today = marked(REEL_REF, `${replaceMarker('2026-12-02')}\ntext`);
    const held = () => fakeGh({ pr: reelPr(), item: reel({}, {}, REPEAT), closed: [today] });
    expect(go(held()).reason).toContain("today's rescue is already spent (PR #8055)");
    // Yesterday's marker, an untrusted commenter's, and Tree's own daily marker leave the reel lane's budget whole.
    for (const other of [marked(REEL_REF, `${replaceMarker('2026-12-01')}\ntext`), marked(REEL_REF, `${replaceMarker('2026-12-02')}\ntext`, 'mallory'), closedPr()]) {
      expect(go(fakeGh({ pr: reelPr(), item: reel({}, {}, REPEAT), closed: [other] })).action).toBe('rescue');
    }
    // And a replaced reel does not spend Tree's daily rescue.
    expect(go(fakeGh({ closed: [today] })).action).toBe('rescue');
    expect(replacedOn([today], '2026-12-02')).toHaveLength(1);
  });

  it('keeps every bound of the daily rescue: the switch, a freeze and the 21:00Z cut-off', () => {
    const g = () => fakeGh({ pr: reelPr(), item: reel({}, {}, REPEAT) });
    expect(go(g(), { enabled: 'false' }).reason).toMatch(/SOCIAL_RESCUE_ENABLED is false/);
    expect(go(g(), { freeze: 'true' }).reason).toMatch(/SOCIAL_FREEZE/);
    expect(go(g(), { nowMs: Date.parse('2026-12-02T21:00:00Z') }).reason).toMatch(/cut-off/);
  });

  it('Tree\'s daily pair held as a repeat is redrafted, and Tree is told to take another story', () => {
    const item = queueItem({ critique: { judge: { ...judge({ onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }), review: REPEAT } } });
    const g = fakeGh({ item });
    const r = go(g, { apply: true });
    expect(r).toMatchObject({ action: 'rescue', applied: true, started: 'routine-tree-daily-draft.yml' });
    expect(r.body).toContain('below 4: peer review duplicate (take another story).');
    expect(refusedToday([{ number: 7291, closedAt: '2026-12-02T13:00:00Z', headRefName: 'tree/draft/2026-12-02', comments: [comment(r.body!)] }], NOW)[0].refused[0]).toContain('peer review duplicate (take another story)');
  });
});
