// The build-desk PR half of the greenlight (#7505): may this PR land, and if
// not, hold it. `sweep` is both the check after Austin (`guard`) and the only
// automated merge of his PRs (`land`), so a merge is never older than its check.
import { parseApprovalComment } from './build-approval.mjs';
import { deskProblems, diffProblems } from './greenlight-fence.mjs';
import { ownerSays, personLiftedHold, timeline } from './greenlight-owner.mjs';
import { HOLD_LABELS, checkTicket, labelsOf, parseGreenlight, plain } from './greenlight.mjs';

const REQUIRED = ['build', 'parity-gate'];
const WAIT_LABELS = [...HOLD_LABELS, 'social-draft'];
const NOTE = "Outside Marjorie's greenlight limits (#7505): ";
const OBJECTION = "the owner commented, so it is the owner's call";
const short = (err) => plain(String(err?.message ?? err)).slice(0, 200);

const isBuildPr = (pr, repo) =>
  pr.head?.repo?.full_name === repo && (/^austin\//.test(pr.head?.ref ?? '') || labelsOf(pr).includes('austin-built') || /^\s*Tier-2: Austin — build runs\s*$/m.test(pr.body ?? ''));

export function linkedIssues(pr, repo) {
  const refs = new Set();
  const branch = /^austin\/issue-(\d+)/.exec(pr.head?.ref ?? '');
  if (branch) refs.add(Number(branch[1]));
  for (const m of String(pr.body ?? '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:#|([\w.-]+\/[\w.-]+)#|https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/)(\d+)\b/gi)) {
    const named = m[1] ?? m[2];
    if (!named || named.toLowerCase() === String(repo).toLowerCase()) refs.add(Number(m[3]));
  }
  return [...refs];
}

function ticketVerdict(api, pr, issue, comments, talk) {
  if (issue.pull_request) return ['is a PR, not a ticket'];
  const names = labelsOf(issue);
  const says = ownerSays(talk, api.roles(talk), pr.created_at);
  if (says.state === 'unknown') return ['could not check who commented'];
  if (says.state === 'approved') return [];
  const greenlit = comments.some(parseGreenlight);
  const hers =
    greenlit ||
    names.includes('marjorie-filed') ||
    /<!-- marjorie-build:/.test(issue.body ?? '') ||
    api.events(issue.number).some((e) => e.event === 'labeled' && e.label?.name === 'marjorie-filed');
  if (!hers) return says.objected ? [OBJECTION] : [];
  const lost = ['marjorie-filed', 'desk:build'].filter((l) => !names.includes(l));
  if (lost.length) return [`lost its label ${lost.join(', ')}`];
  const smallBug = !greenlit && names.includes('bug') && !names.includes('enhancement');
  if (smallBug) return says.objected ? [OBJECTION] : [];
  if (says.state === 'commented') return [OBJECTION];
  // Any routine can post the relay text, so it never widens what a build may touch.
  if (comments.some(parseApprovalComment)) return deskProblems(api.files(pr.number));
  const verdict = checkTicket(api, issue, comments, { ignoreClosed: Boolean(pr.merged_at) });
  return verdict.ok ? diffProblems(api.files(pr.number), api.head(pr.head.sha)) : verdict.problems;
}

/** Why this PR may not land on its own, or []. */
export function prProblems(api, pr) {
  const refs = linkedIssues(pr, api.repo);
  if (!refs.length) return ['no ticket could be tied to this PR'];
  const thread = api.thread(pr.number);
  const until = pr.merged_at;
  return refs.flatMap((n) => {
    const comments = api.comments(n).filter((c) => !until || Date.parse(c.created_at) <= Date.parse(until));
    return ticketVerdict(api, pr, api.issue(n), comments, timeline({ ticket: comments, ...thread }, until)).map((p) => `#${n}: ${p}`);
  });
}

/** Why a PR with no problems is not merged yet, or ''. */
function notReady(api, pr) {
  if (pr.state && pr.state !== 'open') return 'it is closed';
  if (pr.draft) return 'it is a draft';
  const label = labelsOf(pr).find((l) => WAIT_LABELS.includes(l));
  if (label) return `it is labelled ${label}`;
  if (!['clean', 'unstable', 'has_hooks'].includes(pr.mergeable_state)) return `GitHub says it is ${pr.mergeable_state}`;
  const latest = {};
  for (const r of api.thread(pr.number).reviews) if (['APPROVED', 'CHANGES_REQUESTED', 'DISMISSED'].includes(r.state)) latest[r.user?.login] = r.state;
  if (Object.values(latest).includes('CHANGES_REQUESTED')) return 'a reviewer asked for changes';
  const runs = api.checks(pr.head.sha).filter((c) => c.app?.slug === 'github-actions');
  const last = (name) => runs.filter((c) => c.name === name).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).at(-1);
  const bad = REQUIRED.find((name) => last(name)?.conclusion !== 'success');
  return bad ? `${bad} is not green` : '';
}

function attempt(gh, steps, n, say) {
  for (const args of steps) {
    try {
      gh(args);
      say(`PR #${n}: ${args.slice(0, 2).join(' ')} done.`);
    } catch (err) {
      say(`::error::PR #${n}: ${args.slice(0, 2).join(' ')} failed: ${short(err)}`);
    }
  }
}

function hold(api, pr, problems, say) {
  const n = String(pr.number);
  let thread = [];
  let lifted = false;
  try {
    const events = api.events(pr.number);
    lifted = !pr.merged_at && personLiftedHold(events, api.roles(events));
    thread = api.comments(pr.number);
  } catch (err) {
    say(`::warning::PR #${n}: its history could not be read: ${short(err)}`);
  }
  if (lifted) {
    say(`PR #${n}: a person took the hold off, so it stays off and is theirs to merge: ${problems.join('; ')}`);
    return false;
  }
  const noted = thread.some((c) => c.user?.login === 'github-actions[bot]' && String(c.body).startsWith(NOTE));
  const steps = [];
  if (!pr.merged_at && pr.auto_merge) steps.push(['pr', 'merge', n, '--repo', api.repo, '--disable-auto']);
  if (!pr.merged_at && !labelsOf(pr).includes('hold')) steps.push(['pr', 'edit', n, '--repo', api.repo, '--add-label', 'hold']);
  if (!noted) {
    const end = pr.merged_at ? 'This merged before the check ran. Revert it unless the owner wants it.' : 'It is on hold and will not merge by itself. If the owner wants it, the owner merges it.';
    steps.push(['pr', 'comment', n, '--repo', api.repo, '--body', `${NOTE}${plain(problems.join('; ')).replaceAll('@', '(at)').slice(0, 1500)}. ${end}`]);
  }
  if (!steps.length) return false; // already held and already said
  say(`::error::PR #${n}: ${problems.join('; ')}`);
  attempt(api.gh, steps, n, say);
  return true;
}

export function sweep({ api, since, merge, log = console.log }) {
  const say = (line) => log(plain(line));
  const prs = api
    .all('pulls?state=open&per_page=100')
    .concat(JSON.parse(api.gh(['api', `repos/${api.repo}/pulls?state=closed&sort=updated&direction=desc&per_page=50`])).filter((pr) => pr.merged_at && pr.merged_at >= since))
    .filter((pr) => isBuildPr(pr, api.repo));
  let held = 0;
  for (const listed of prs) {
    let pr = listed;
    let problems;
    try {
      if (!pr.merged_at) pr = api.pull(listed.number);
      problems = prProblems(api, pr);
    } catch (err) {
      problems = [`could not be checked: ${short(err)}`];
    }
    if (problems.length) {
      held += hold(api, pr, problems, say) ? 1 : 0;
      continue;
    }
    if (pr.merged_at) continue;
    const n = String(pr.number);
    // An armed PR would merge later without a fresh check.
    if (pr.auto_merge && pr.auto_merge.enabled_by?.type !== 'User') attempt(api.gh, [['pr', 'merge', n, '--repo', api.repo, '--disable-auto']], n, say);
    if (!merge) continue;
    let wait;
    try {
      const now = api.pull(pr.number);
      wait = now.head?.sha === pr.head.sha ? notReady(api, now) : 'a new commit arrived';
    } catch (err) {
      wait = short(err);
    }
    if (wait) say(`PR #${n} is inside the limits but not merged: ${wait}.`);
    else attempt(api.mergeGh, [['pr', 'merge', n, '--repo', api.repo, '--squash', '--delete-branch', '--match-head-commit', pr.head.sha]], n, say);
  }
  say(`greenlight: ${prs.length} build PR(s) checked, ${held} held.`);
  return held ? 1 : 0;
}
