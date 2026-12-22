// machinery-commits: which commits on a draft branch are this pipeline's own, and how many approval attempts in a
// row ended with the stamp taken back. Shared by judge-target.mjs (the judge's gate and the sweep) and
// approve-retry.mjs, so both read one rule. No I/O.

// The judge's own skip rule (social-draft-judge.yml, "Fetch the PR head as data"): a head commit
// by github-actions[bot] whose subject is a judge commit, a rewrite commit or the tree-auto stamp.
// social-draft-judge-workflow.test.ts pins this against the workflow text.
export const MACHINERY_EMAIL = '41898282+github-actions[bot]@users.noreply.github.com';
export const MACHINERY_SUBJECT_RE = /^social: (independent judge scores|judge rewrite|tree-auto approval stamp) /;
// social-approval-poll.mjs's ✅ stamp commit (PR #7853: a judge run on it rewrote the record the stamp had just
// signed, so the poster refused the item as edited after approval). That script commits as this plainer address.
export const POLL_STAMP_EMAIL = 'github-actions[bot]@users.noreply.github.com';
export const POLL_STAMP_SUBJECT_RE = /^social-approval: stamp /;
// social-tree-approve.yml's `git revert` of its own stamp after a failed run. The judge record under it is still the
// signed one, so it is never judged again (PR #7964 looped on it); approve-retry.mjs bounds the approval re-sends.
export const STAMP_REVERT_SUBJECT_RE = /^Revert "social: tree-auto approval stamp /;
export function isMachineryCommit({ email, subject }) {
  const s = String(subject ?? '');
  return (email === MACHINERY_EMAIL && (MACHINERY_SUBJECT_RE.test(s) || STAMP_REVERT_SUBJECT_RE.test(s))) || (email === POLL_STAMP_EMAIL && POLL_STAMP_SUBJECT_RE.test(s));
}

/** Approval attempts in a row that may fail after stamping before the draft is held. */
export const MAX_APPROVE_ATTEMPTS = 3;
const STAMP_SUBJECT_RE = /^social: tree-auto approval stamp /;

// `c` = a commit as the GitHub API gives it (`{ commit: { message, author: { email } } }`).
const subjectOf = (c) => String(c?.commit?.message ?? '').split('\n')[0];
const ours = (c) => c?.commit?.author?.email === MACHINERY_EMAIL;
export const isStampRevert = (c) => ours(c) && STAMP_REVERT_SUBJECT_RE.test(subjectOf(c));
const isStamp = (c) => ours(c) && STAMP_SUBJECT_RE.test(subjectOf(c));

/**
 * How many approval attempts in a row ended with the stamp taken back: the reverts at the tip of the branch,
 * counted back to the first commit that is neither a stamp nor its revert. A new draft commit or a new judge
 * record in between starts the count again. `commits` = the PR's commits, oldest first.
 */
export function failedAttempts(commits) {
  let n = 0;
  for (let i = commits.length - 1; i >= 0; i -= 1) {
    if (isStampRevert(commits[i])) n += 1;
    else if (!isStamp(commits[i])) break;
  }
  return n;
}
