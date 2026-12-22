import { describe, expect, it } from 'vitest';
import {
  OVERLAP_HOLD_MINUTES,
  PARKED_LABELS,
  isRefreshCandidate,
  normalizeAuthorLogin,
  overlapHold,
  parseLive,
  selectRefreshCandidates,
} from './automerge-keepup.mjs';

const basePr = (over = {}) => ({
  number: 1,
  headRefName: 'vault/2026-09-06',
  baseRefName: 'main',
  isDraft: false,
  mergeStateStatus: 'BEHIND',
  labels: [],
  author: { login: 'sffan15-sys' },
  createdAt: '2026-09-06T00:00:00Z',
  ...over,
});

describe('isRefreshCandidate', () => {
  it('accepts a clean content-lane PR that is behind main', () => {
    expect(isRefreshCandidate(basePr())).toBe(true);
  });

  it('rejects a draft PR', () => {
    expect(isRefreshCandidate(basePr({ isDraft: true }))).toBe(false);
  });

  it('rejects a PR not targeting main', () => {
    expect(isRefreshCandidate(basePr({ baseRefName: 'release' }))).toBe(false);
  });

  it('rejects a PR that is not behind (already fresh, or in real conflict)', () => {
    expect(isRefreshCandidate(basePr({ mergeStateStatus: 'CLEAN' }))).toBe(false);
    expect(isRefreshCandidate(basePr({ mergeStateStatus: 'DIRTY' }))).toBe(false);
  });

  it('accepts BLOCKED (stale-and-failing-checks, not a real conflict) same as BEHIND', () => {
    // #3892 (t_159a1105, 2026-09-07) was exactly this: MERGEABLE (no
    // conflicts) but mergeStateStatus BLOCKED because `build` failed on a
    // stale base. Restricting to BEHIND made this job permanently blind to
    // any PR whose CI had ever failed once — the opposite of the intent.
    expect(isRefreshCandidate(basePr({ mergeStateStatus: 'BLOCKED' }))).toBe(true);
  });

  it('rejects every parked label', () => {
    for (const label of PARKED_LABELS) {
      expect(isRefreshCandidate(basePr({ labels: [{ name: label }] }))).toBe(false);
      // string-shaped labels (some gh outputs) are also honoured
      expect(isRefreshCandidate(basePr({ labels: [label] }))).toBe(false);
    }
  });

  it('rejects a branch/author that does not pass the content-lane gate', () => {
    expect(isRefreshCandidate(basePr({ headRefName: 'feature/looks-like-content' }))).toBe(false);
    expect(isRefreshCandidate(basePr({ author: { login: 'some-random-user' } }))).toBe(false);
  });
});

describe('normalizeAuthorLogin', () => {
  it('maps gh\'s app/claude to claude[bot] and leaves others alone', () => {
    expect(normalizeAuthorLogin('app/claude')).toBe('claude[bot]');
    expect(normalizeAuthorLogin('sffan15-sys')).toBe('sffan15-sys');
    expect(normalizeAuthorLogin('app/other')).toBe('app/other');
    expect(normalizeAuthorLogin(undefined)).toBeUndefined();
  });
});

describe('isRefreshCandidate — app/claude and armed PRs', () => {
  const armed = { enabledBy: { login: 'sffan15-sys' }, mergeMethod: 'SQUASH' };

  it('selects a content-lane PR authored by app/claude', () => {
    expect(isRefreshCandidate(basePr({ author: { login: 'app/claude' } }))).toBe(true);
  });

  it('selects an armed ops-fix/ PR by app/claude and an armed fix/ PR by a founder', () => {
    expect(
      isRefreshCandidate(
        basePr({ headRefName: 'ops-fix/thing', author: { login: 'app/claude' }, autoMergeRequest: armed }),
      ),
    ).toBe(true);
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/thing', autoMergeRequest: armed }))).toBe(true);
  });

  it('rejects an UNARMED fix/ PR', () => {
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/thing', autoMergeRequest: null }))).toBe(false);
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/thing' }))).toBe(false);
  });

  it('rejects an armed PR by an unknown author', () => {
    expect(
      isRefreshCandidate(
        basePr({ headRefName: 'fix/thing', author: { login: 'some-random-user' }, autoMergeRequest: armed }),
      ),
    ).toBe(false);
  });

  it('never selects a tree/draft/ or social-draft PR on either path', () => {
    expect(isRefreshCandidate(basePr({ headRefName: 'tree/draft/2026-12-02', author: { login: 'app/claude' } }))).toBe(false);
    expect(
      isRefreshCandidate(basePr({ headRefName: 'tree/inbox/2026-12-02', author: { login: 'app/claude' } })),
    ).toBe(true);
    expect(
      isRefreshCandidate(basePr({ headRefName: 'tree/draft/2026-12-02', autoMergeRequest: armed, author: { login: 'tree-bot' } })),
    ).toBe(false);
    expect(
      isRefreshCandidate(
        basePr({ headRefName: 'fix/thing', autoMergeRequest: armed, labels: [{ name: 'social-draft' }] }),
      ),
    ).toBe(false);
  });

  it('still excludes drafts, non-main bases, and parked labels on the armed path', () => {
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/x', autoMergeRequest: armed, isDraft: true }))).toBe(false);
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/x', autoMergeRequest: armed, baseRefName: 'dev' }))).toBe(false);
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/x', autoMergeRequest: armed, labels: ['hold'] }))).toBe(false);
    expect(isRefreshCandidate(basePr({ headRefName: 'fix/x', autoMergeRequest: armed, mergeStateStatus: 'CLEAN' }))).toBe(false);
  });
});

describe('selectRefreshCandidates', () => {
  it('returns only eligible PRs, oldest first', () => {
    const prs = [
      basePr({ number: 3, createdAt: '2026-09-06T12:00:00Z' }),
      basePr({ number: 1, createdAt: '2026-09-04T00:00:00Z' }),
      basePr({ number: 2, isDraft: true, createdAt: '2026-09-05T00:00:00Z' }), // excluded
    ];
    expect(selectRefreshCandidates(prs)).toEqual([
      { number: 1, headRefName: 'vault/2026-09-06' },
      { number: 3, headRefName: 'vault/2026-09-06' },
    ]);
  });

  it('bounds the result to maxCount', () => {
    const prs = Array.from({ length: 20 }, (_, i) =>
      basePr({ number: i, createdAt: `2026-09-06T00:${String(i).padStart(2, '0')}:00Z` }),
    );
    expect(selectRefreshCandidates(prs, { maxCount: 5 })).toHaveLength(5);
  });

  it('defaults maxCount to 8', () => {
    const prs = Array.from({ length: 20 }, (_, i) =>
      basePr({ number: i, createdAt: `2026-09-06T00:${String(i).padStart(2, '0')}:00Z` }),
    );
    expect(selectRefreshCandidates(prs)).toHaveLength(8);
  });

  it('handles an empty/missing list', () => {
    expect(selectRefreshCandidates([])).toEqual([]);
    expect(selectRefreshCandidates(undefined)).toEqual([]);
  });
});

describe('overlapHold (two PRs that change one file are never re-checked at once)', () => {
  const live = parseLive('7981\t.github/workflows/routine-tree-weekly-plan.yml\n7981\tscripts/ops/clock-table.json\n');

  it('reads the workflow\'s "number<tab>path" lines, paths with spaces included', () => {
    expect(live).toEqual([
      { number: 7981, path: '.github/workflows/routine-tree-weekly-plan.yml' },
      { number: 7981, path: 'scripts/ops/clock-table.json' },
    ]);
    expect(parseLive('5\tdocs/a b.md\n\n')).toEqual([{ number: 5, path: 'docs/a b.md' }]);
    expect(parseLive('')).toEqual([]);
  });

  it('holds the younger PR of the 2026-12-22 pair: both changed routine-tree-weekly-plan.yml', () => {
    expect(overlapHold(['.github/workflows/routine-tree-weekly-plan.yml', ''], live)).toEqual({
      number: 7981,
      path: '.github/workflows/routine-tree-weekly-plan.yml',
    });
  });

  it('lets a PR through that shares no file, and one with nothing live before it', () => {
    expect(overlapHold(['docs/decisions.md'], live)).toBeNull();
    expect(overlapHold(['.github/workflows/routine-tree-weekly-plan.yml'], [])).toBeNull();
    expect(overlapHold([], live)).toBeNull();
  });

  it('keeps the hold longer than a CI run and shorter than an afternoon', () => {
    expect(OVERLAP_HOLD_MINUTES).toBeGreaterThanOrEqual(30);
    expect(OVERLAP_HOLD_MINUTES).toBeLessThanOrEqual(90);
  });
});
