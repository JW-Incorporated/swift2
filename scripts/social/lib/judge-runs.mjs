// Which runs of social-draft-judge.yml count for a PR's head commit (the two-runs-per-head cap of judge-target.mjs).
// Moved out of judge-target.mjs unchanged (2026-12-23), which re-exports both. Pure: no imports.
/** The run-name social-draft-judge.yml gives a dispatched judge run (pinned against the workflow text). */
export function judgeRunTitle(pr) {
  return `social-draft-judge pr=${pr}`;
}

/**
 * The judge runs that count for this PR's head: created after the head commit, not a
 * pull_request_target `startup_failure` (the blocked start, #7355), and either a dispatch titled
 * for this PR or a pull_request_target run on this PR's head branch. Calibration runs and runs
 * for other PRs never count. A dispatched run that fails to start counts as a failed attempt,
 * so the two-runs-per-head cap holds.
 */
export function runsForHead(judgeRuns, { pr, headRef, committedAt }) {
  return judgeRuns.filter(
    (run) =>
      !(run?.event === 'pull_request_target' && run?.conclusion === 'startup_failure') &&
      Date.parse(run?.created_at ?? '') > committedAt &&
      ((run?.event === 'workflow_dispatch' && run?.display_title === judgeRunTitle(pr)) ||
        (run?.event === 'pull_request_target' && run?.head_branch === headRef)),
  );
}
