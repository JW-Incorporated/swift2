// The heads-up is sent by social-tree-approve.yml BEFORE the merge, and a missing or failed one holds the draft
// (docs/decisions.md 2026-12-17; review round 1, blocker 1).
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { ownerWaits, runCli, sendHeadsUp } from './peer-heads-up.mjs';

const SHA = 'a'.repeat(40);
const PASS = { v: 1, duplicateHit: null, sameAsPast: false, engaging: 4, voice: 4, speaksAsTaylor: false, notes: {} };
const judge = (review: unknown = PASS) => ({ model: 'claude-opus-5-5', scores: { onVoice: 4, specific: 4, formula: 4, notEmbarrassed: 4 }, at: '2026-12-17T10:00:00Z', bodyHash: 'sha256:x', review });
const draft = (over: Record<string, unknown> = {}) => ({ platform: 'x', body: 'b', scheduledAt: '2026-12-18T15:00:00Z', campaign: 'c', critique: { judge: judge() }, approval: { v: 4, kind: 'peer-review', pr: 5 }, ...over });
const FILES = ['social/queue/a-x.json'];

function run(items: Record<string, unknown>[], over: Record<string, unknown> = {}) {
  const byFile = Object.fromEntries(items.map((item, i) => [`social/queue/f${i}-x.json`, item]));
  const send = vi.fn(async (messages: unknown[]) => ({ status: 'delivered', delivered: messages.map((_, m) => ({ message: m, messageId: String(m) })), failed: [] }));
  const build = vi.fn((_pr: unknown, drafts: unknown[]) => Object.assign(drafts.map(() => ({ content: 'c', embeds: [] })), { skipped: [] }));
  const r = sendHeadsUp(Object.keys(byFile), {
    pr: 5, headSha: SHA, repo: 'o/n', webhook: 'https://example.invalid/hook', root: '/r',
    readFile: (p: string) => JSON.stringify(byFile[p.replace(/\\/g, '/').replace(/^\/r\//, '')]), build, send, ...over,
  } as never);
  return { r, send, build };
}

describe('sendHeadsUp', () => {
  it('delivers one message per post, bound to the head it is given', async () => {
    const { r, send, build } = run([draft()]);
    expect(await r).toEqual({ ok: true, sent: 1 });
    expect(build.mock.calls[0][2]).toMatchObject({ headSha: SHA, repo: 'o/n' });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('holds when the webhook is missing, Discord refuses a message, a post cannot be built, or a draft did not pass', async () => {
    expect((await run([draft()], { webhook: '' }).r).reason).toMatch(/held: SOCIAL_APPROVAL_WEBHOOK_URL is not set/);
    const refused = vi.fn(async () => ({ status: 'partial', delivered: [], failed: [{ message: 0, error: 'HTTP 500' }] }));
    expect((await run([draft()], { send: refused }).r).reason).toMatch(/Discord took 0 of 1 message\(s\): HTTP 500/);
    const none = vi.fn(() => Object.assign([], { skipped: [{ files: FILES, error: 'x' }] }));
    expect((await run([draft()], { build: none }).r).reason).toMatch(/only 0 of 1 message/);
    const failing = run([draft({ critique: { judge: judge({ ...PASS, voice: 2 }) } })]);
    expect((await failing.r).reason).toMatch(/did not pass peer review/);
    expect(failing.send).not.toHaveBeenCalled();
    expect((await run([draft(), draft({ approval: { v: 4, kind: 'tree-auto', pr: 5 } })]).r).reason).toMatch(/only some of the drafts/);
  });

  it('a tree-auto run (no judge key) needs no heads-up', async () => {
    const { r, send } = run([draft({ approval: { v: 4, kind: 'tree-auto', pr: 5 } })]);
    expect(await r).toMatchObject({ ok: true, sent: 0 });
    expect(send).not.toHaveBeenCalled();
  });

  it('the CLI exits 1 on a hold, so the workflow fails and removes the stamp', async () => {
    const errors: string[] = [];
    const code = await runCli(['--pr', '5', '--head', SHA, '--repo', 'o/n', 'social/queue/a-x.json'], { env: {}, error: (m: string) => void errors.push(m), log: () => {}, sendImpl: async () => ({ ok: false, reason: 'no heads-up, so the draft is held: x' }) } as never);
    expect(code).toBe(1);
    expect(errors[0]).toMatch(/^::error::peer-heads-up: no heads-up/);
  });

  it('says which pieces still wait for the owner himself', () => {
    expect(ownerWaits([{ mediaKind: 'reel', claims: [] }])).toBe(true);
    expect(ownerWaits([{ mediaKind: 'reel', reelId: 'not-an-exception' }, { platform: 'x', claims: [] }])).toBe(false);
  });
});

describe('social-tree-approve.yml: no heads-up, no merge', () => {
  const wf = readFileSync('.github/workflows/social-tree-approve.yml', 'utf8');
  const step = (name: string) => wf.slice(wf.indexOf(`- name: ${name}`), wf.indexOf('\n      - name:', wf.indexOf(`- name: ${name}`) + 1));

  it('sends the heads-up after the last re-check and before the merge, and nothing tolerates its failure', () => {
    const headsUp = wf.indexOf('- name: Send the heads-up with the veto');
    expect(headsUp).toBeGreaterThan(wf.indexOf('- name: Re-check the PR and base immediately before merging'));
    expect(headsUp).toBeLessThan(wf.indexOf('- name: Squash-merge'));
    const s = step('Send the heads-up with the veto');
    expect(s).toContain('node scripts/social/peer-heads-up.mjs --pr "$PR" --head "$STAMP_SHA"');
    expect(s).toContain('SOCIAL_APPROVAL_WEBHOOK_URL: ${{ secrets.DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL }}');
    expect(s).not.toMatch(/continue-on-error|\|\| true/);
  });

  it('a failed heads-up removes the stamp instead of merging', () => {
    expect(step('Remove the stamp if the run failed after pushing it')).toContain("if: failure() && steps.commit.outputs.stamp_sha != '' && steps.merge.conclusion != 'success'");
  });
});
