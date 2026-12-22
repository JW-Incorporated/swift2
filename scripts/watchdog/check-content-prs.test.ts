import { describe, expect, it } from 'vitest';
import { alertBody, blockers, buildState, isContentPr, stuckContentPrs } from './check-content-prs.mjs';

const NOW = Date.parse('2026-12-21T18:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const build = (conclusion: string, at = hoursAgo(1)) => ({ name: 'build', conclusion, completedAt: at });

function pr(over: Record<string, unknown> = {}) {
  return {
    number: 1,
    headRefName: 'vault/2026-12-17',
    baseRefName: 'main',
    isDraft: false,
    createdAt: hoursAgo(13),
    updatedAt: hoursAgo(2),
    labels: [{ name: 'automerge:content' }],
    mergeable: 'MERGEABLE',
    mergeStateStatus: 'CLEAN',
    autoMergeRequest: { enabledAt: hoursAgo(13) },
    statusCheckRollup: [build('SUCCESS')],
    ...over,
  };
}

describe('isContentPr', () => {
  it('takes a PR the gate labelled, and any Vault Run branch', () => {
    expect(isContentPr(pr({ headRefName: 'merch-official-sync/1' }))).toBe(true);
    expect(isContentPr(pr({ labels: [] }))).toBe(true);
    expect(isContentPr(pr({ labels: [], headRefName: 'fix/something' }))).toBe(false);
  });
  it('leaves out other bases and social drafts, but not a GitHub draft', () => {
    expect(isContentPr(pr({ isDraft: true }))).toBe(true);
    expect(isContentPr(pr({ baseRefName: 'release' }))).toBe(false);
    expect(isContentPr(pr({ labels: ['automerge:content', 'social-draft'] }))).toBe(false);
    expect(isContentPr(pr({ headRefName: 'tree/draft/reel-1' }))).toBe(false);
  });
});

describe('buildState', () => {
  it('reads the newest build, whatever order the list has', () => {
    expect(buildState(pr({ statusCheckRollup: [build('SUCCESS', hoursAgo(1)), build('FAILURE', hoursAgo(5))] }))).toBe('green');
    expect(buildState(pr({ statusCheckRollup: [build('SUCCESS', hoursAgo(5)), build('FAILURE', hoursAgo(1))] }))).toBe('red');
  });
  it('tells a missing build from a running one', () => {
    expect(buildState(pr({ statusCheckRollup: [{ name: 'enable', conclusion: 'FAILURE' }] }))).toBe('missing');
    expect(buildState(pr({ statusCheckRollup: [{ name: 'build', status: 'IN_PROGRESS', conclusion: '', startedAt: hoursAgo(0) }] }))).toBe('running');
  });
});

describe('stuckContentPrs', () => {
  it('says nothing about a healthy PR, however old', () => {
    expect(stuckContentPrs([pr({ createdAt: hoursAgo(200) })], NOW)).toEqual([]);
  });
  it('finds a conflict even though every check is green (the December 2026 miss)', () => {
    const [found] = stuckContentPrs([pr({ number: 7905, mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' })], NOW);
    expect(found).toMatchObject({ number: 7905, why: ['conflicts with main'], hours: 13, armed: true });
  });
  it('finds a PR that is ready, green and mergeable but parked, which is what a failed adoption leaves', () => {
    const parked = pr({ labels: ['automerge:content', 'founder-decision'], autoMergeRequest: null });
    expect(stuckContentPrs([parked], NOW)[0]).toMatchObject({ why: ['parked with `founder-decision`, so auto-merge is off'], armed: false });
    expect(blockers(pr({ labels: [{ name: 'hold' }] }), NOW)).toEqual(['parked with `hold`, so auto-merge is off']);
  });
  it('finds a PR whose auto-merge was turned off and never back on', () => {
    expect(stuckContentPrs([pr({ autoMergeRequest: null })], NOW)[0].why).toEqual(['auto-merge is off']);
    // A draft is already named as one; it has no auto-merge to speak of.
    expect(blockers(pr({ isDraft: true, autoMergeRequest: null }), NOW)).toEqual(['still a draft, so nothing will merge it']);
  });
  it('finds a red build, and a build that never ran', () => {
    expect(stuckContentPrs([pr({ statusCheckRollup: [build('FAILURE')] })], NOW)[0].why).toEqual(['`build` is red']);
    expect(stuckContentPrs([pr({ statusCheckRollup: [] })], NOW)[0].why).toEqual(['no `build` check ran on its last commit']);
  });
  it('finds a PR turned back into a draft, which nothing else looks at (#7886)', () => {
    expect(stuckContentPrs([pr({ isDraft: true, autoMergeRequest: null })], NOW)[0]).toMatchObject({ why: ['still a draft, so nothing will merge it'], armed: false });
  });
  it('waits an hour for the checks of a fresh push before calling the build missing', () => {
    expect(stuckContentPrs([pr({ statusCheckRollup: [], updatedAt: hoursAgo(0.5) })], NOW)).toEqual([]);
  });
  it('gives a PR its first 12 hours', () => {
    const young = pr({ createdAt: hoursAgo(11), mergeable: 'CONFLICTING' });
    expect(stuckContentPrs([young], NOW)).toEqual([]);
    expect(stuckContentPrs([young], NOW + 3_600_000)).toHaveLength(1);
  });
  it('is not silenced by a parking label, and shows it', () => {
    const parked = pr({ labels: ['automerge:content', 'founder-decision'], statusCheckRollup: [build('FAILURE')] });
    expect(stuckContentPrs([parked], NOW)[0].labels).toEqual(['founder-decision']);
  });
  it('does not call an unknown merge state a conflict', () => {
    expect(blockers(pr({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }), NOW)).toEqual([]);
  });
  it('lists the oldest first and ignores what is not content', () => {
    const list = [
      pr({ number: 2, createdAt: hoursAgo(20), mergeable: 'CONFLICTING' }),
      pr({ number: 3, createdAt: hoursAgo(90), mergeable: 'CONFLICTING' }),
      pr({ number: 4, createdAt: hoursAgo(90), mergeable: 'CONFLICTING', labels: [], headRefName: 'fix/x' }),
    ];
    expect(stuckContentPrs(list, NOW).map((p) => p.number)).toEqual([3, 2]);
  });
});

describe('alertBody', () => {
  it('names each PR, why it is stuck and where the repair is written down', () => {
    const body = alertBody(stuckContentPrs([pr({ number: 7857, createdAt: hoursAgo(100), mergeable: 'CONFLICTING', statusCheckRollup: [build('FAILURE')], labels: ['automerge:content', 'founder-decision'], autoMergeRequest: null })], NOW));
    expect(body).toContain('#7857 (`vault/2026-12-17`, open 4 days): parked with `founder-decision`, so auto-merge is off, conflicts with main, `build` is red. Auto-merge off, labels: founder-decision.');
    expect(body).toContain('docs/agents/content-stuck-prs.md');
    expect(body).toContain('open the Swift2 project in Claude Code and paste');
  });
});
