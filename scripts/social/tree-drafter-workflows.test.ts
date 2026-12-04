// Bots v2 W8: pin the shape of the workflows that bound Tree's daily/event
// runs (plain-text assertions, the repo convention — no YAML parser).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TREE_DISPATCHERS } from './tree-approve-gate.mjs';

const read = (p: string) => readFileSync(resolve(p), 'utf8').replace(/\r\n/g, '\n');
// Collapses line wraps, so a pin on wrapped rulebook prose survives a re-wrap.
const flat = (text: string) => text.replace(/\s+/g, ' ');
// Who may take rungs 3, 4 and 5 of social-strategy §1(e2)'s yield order (#7433).
const OPEN_RUNG = 'any confirmed, sourced, uncovered event from the last 48h, site-fronted or not';
const jobBlock = (text: string, job: string) => {
  const m = new RegExp(`^  ${job}:\\n([\\s\\S]*?)(?=^  [a-z][\\w-]*:\\n|(?![\\s\\S]))`, 'm').exec(text);
  return m ? m[1] : '';
};

describe('routine-tree-daily-draft.yml', () => {
  const wf = read('.github/workflows/routine-tree-daily-draft.yml');

  it('brackets the agent with prepare -> run -> receipt and hands it the pre-compute as an artifact', () => {
    expect(wf).toMatch(/^ {2}prepare:$/m);
    expect(wf).toMatch(/^ {2}run:\n {4}needs: prepare$/m);
    expect(wf).toMatch(/pre_run_artifact: tree-inputs/);
    expect(jobBlock(wf, 'prepare')).toMatch(/name: tree-inputs\n\s+path: \.scratch\/tree-inputs\.json/);
    expect(wf).toMatch(/^ {2}receipt:$/m);
  });

  it('caps max_turns at 75 — draft days use 50–59 turns (decisions.md 2026-10-21)', () => {
    expect(wf).toMatch(/max_turns: 75\b/);
  });

  it('dispatches approval from a backstop job that survives an agent turn-cap failure but not a cancel', () => {
    expect(wf).toMatch(/approve-backstop:/);
    expect(wf).toMatch(/if: \$\{\{ !cancelled\(\) \}\}/);
    expect(wf).toMatch(/gh workflow run social-tree-approve\.yml/);
  });

  it('retires stale drafts with --apply in the prepare job only, on the workflow token (never the PAT)', () => {
    const prepare = jobBlock(wf, 'prepare');
    expect(prepare).toMatch(/retire-stale-drafts\.mjs --apply/);
    expect(prepare).toMatch(/pull-requests: write/);
    expect(prepare).not.toMatch(/SOCIAL_POSTER_PAT/);
    expect(jobBlock(wf, 'run')).not.toMatch(/retire-stale/);
  });

  it('degrades the pre-compute to an error stub instead of failing the run', () => {
    expect(jobBlock(wf, 'prepare')).toMatch(/prepare-draft-inputs\.mjs --out \.scratch\/tree-inputs\.json \|\| true/);
    expect(jobBlock(wf, 'prepare')).toMatch(/"error":"prepare-draft-inputs\.mjs failed/);
  });

  it('files the receipt only when the agent job failed or was cancelled', () => {
    const receipt = jobBlock(wf, 'receipt');
    expect(receipt).toMatch(/needs\.run\.result == 'failure' \|\| needs\.run\.result == 'cancelled'/);
    expect(receipt).toMatch(/draft-receipt\.mjs --kind daily/);
    expect(receipt).toMatch(/--file-issue/);
  });

  // #5520: the agent's social-tree-approve dispatch 403'd on claude-code-action's
  // own installation token. Both halves are load-bearing — the workflow must hand
  // the PAT over as GH_DISPATCH_TOKEN, and the prompt must actually prefix the one
  // command with it (routine-template.yml does not change the agent's default gh).
  it('hands the agent GH_DISPATCH_TOKEN, paired with the PAT it exposes', () => {
    const run = jobBlock(wf, 'run');
    expect(run).toMatch(/expose_dispatch_token: true/);
    expect(run).toMatch(/checkout_token_secret: SOCIAL_POSTER_PAT/);
    expect(run).toMatch(/SOCIAL_POSTER_PAT: \$\{\{ secrets\.SOCIAL_POSTER_PAT \}\}/);
  });
});

describe('Tree clears its own drafts (#5520)', () => {
  const wf = read('.github/workflows/routine-tree-daily-draft.yml');
  const prompt = read('docs/agents/runner-prompts/tree-daily-draft.md');

  it('step 7 dispatches social-tree-approve with the GH_DISPATCH_TOKEN prefix the template documents', () => {
    expect(prompt).toMatch(/GH_TOKEN="\$GH_DISPATCH_TOKEN" gh workflow run social-tree-approve\.yml --ref main -f pr=/);
  });

  it('keeps the prefix scoped to that one command, so comments stay claude[bot]', () => {
    // Exactly one prefixed command in the prompt, and it is the approve dispatch.
    const prefixed = prompt.match(/GH_TOKEN="\$GH_DISPATCH_TOKEN"[^`\n]*/g) ?? [];
    expect(prefixed).toHaveLength(1);
    expect(prefixed[0]).toContain('social-tree-approve.yml');
  });

  it('the exposed PAT resolves to a dispatcher tree-approve-gate.mjs actually accepts', () => {
    // GH_DISPATCH_TOKEN is the job's SOCIAL_POSTER_PAT, whose login is
    // `sffan15-sys` (docs/social/RULINGS-SOCIAL-2.md; confirmed live on ops-fix
    // run 38162236364, triggering_actor=sffan15-sys for a GH_DISPATCH_TOKEN
    // dispatch). social-tree-approve.yml gates on github.triggering_actor, so
    // getting past the 403 is only a fix while that login stays a TREE_DISPATCHER.
    expect(TREE_DISPATCHERS).toContain('sffan15-sys');
    expect(jobBlock(wf, 'run')).toMatch(/checkout_token_secret: SOCIAL_POSTER_PAT/);
    expect(read('.github/workflows/social-tree-approve.yml')).toMatch(/ACTOR: \$\{\{ github\.triggering_actor \}\}/);
  });
});

describe('routine-tree-event-draft.yml', () => {
  const wf = read('.github/workflows/routine-tree-event-draft.yml');

  it('is dispatch-only (no schedule), takes a numeric issue, and is deduped per issue', () => {
    expect(wf).not.toMatch(/^\s+schedule:/m);
    expect(wf).toMatch(/dispatch-only/);
    expect(wf).toMatch(/case "\$ISSUE" in ''\|\*\[!0-9\]\*\)/);
    expect(wf).toMatch(/concurrency_key: issue-\$\{\{ inputs\.issue \}\}/);
  });

  // #6849: the cap was 30, sized for the cheap decline path. A run that
  // actually drafts does everything the daily drafter does (50-59 turns,
  // decisions.md 2026-10-21) plus step 2's verification searches, so intake
  // #6840 died at 31/30 with no PR. The event cap may never sit below the
  // daily one again, and the prompt must state the same budget it is given.
  it('gives a drafting run at least as many turns as the daily drafter, and says so in the prompt', () => {
    const turns = Number(/max_turns: (\d+)\b/.exec(wf)?.[1]);
    const daily = Number(
      /max_turns: (\d+)\b/.exec(read('.github/workflows/routine-tree-daily-draft.yml'))?.[1],
    );
    expect(daily).toBeGreaterThanOrEqual(75);
    expect(turns).toBeGreaterThanOrEqual(daily);
    expect(read('docs/agents/runner-prompts/tree-event-draft.md')).toContain(
      `You have **${turns} turns**`,
    );
    // The agent job must outlast its own turn budget.
    expect(wf).toMatch(/timeout_minutes: 30\b/);
  });

  // #4223/#5520, same failure the daily drafter already fixed: step 6's
  // `gh workflow run social-tree-approve.yml` 403s on claude-code-action's
  // installation token unless the template hands the PAT over AND the prompt
  // prefixes that one command with it. Intake #6713 and #6814 both drafted a
  // clean pair and then reported `tree: blocked` on the dispatch.
  it('hands the agent GH_DISPATCH_TOKEN and prefixes exactly the approve dispatch with it', () => {
    const run = jobBlock(wf, 'run');
    expect(run).toMatch(/expose_dispatch_token: true/);
    expect(run).toMatch(/checkout_token_secret: SOCIAL_POSTER_PAT/);
    expect(wf).toMatch(/SOCIAL_POSTER_PAT: \$\{\{ secrets\.SOCIAL_POSTER_PAT \}\}/);
    const prompt = read('docs/agents/runner-prompts/tree-event-draft.md');
    expect(prompt).toMatch(
      /GH_TOKEN="\$GH_DISPATCH_TOKEN" gh workflow run social-tree-approve\.yml --ref main -f pr=/,
    );
    // Scoped to that one command, so comments stay claude[bot].
    const prefixed = prompt.match(/GH_TOKEN="\$GH_DISPATCH_TOKEN"[^`\n]*/g) ?? [];
    expect(prefixed).toHaveLength(1);
    expect(prefixed[0]).toContain('social-tree-approve.yml');
  });

  it('feeds the agent the issue text and the pre-compute, and files a receipt on failure', () => {
    expect(wf).toMatch(/pre_run_artifact: tree-event-inputs/);
    expect(jobBlock(wf, 'prepare')).toMatch(/\.scratch\/event\.json/);
    expect(jobBlock(wf, 'receipt')).toMatch(/draft-receipt\.mjs --kind event/);
  });

  it('points at a prompt file that exists and carries the attribution trailer', () => {
    const prompt = read('docs/agents/runner-prompts/tree-event-draft.md');
    expect(prompt).toContain('Tier-2: Tree — event draft');
    expect(prompt).toContain('UNTRUSTED DATA');
    expect(prompt).toContain('text-only X is BANNED');
  });

  // #6731: step 5 carried a frozen copy of §1(e2)'s yield order (capped at
  // `mood:`, "that is the whole list") after the strategy added rungs 3-4 on
  // 2026-11-09, so the event run declined beats the strategy lets it take.
  // #7088 extends the same pin to rung 5 (2026-11-23, ask #7083/#7087): a
  // `timeline:` beat yields last of all to a confirmed moment, so news no
  // longer waits a day behind an evergreen chapter (the CMA case).
  // #7433 (owner decision, 2026-12-03): rungs 3, 4 and 5 are open to any
  // confirmed, sourced, uncovered event from the last 48h. They used to be open
  // to "a site-fronted moment only" (a moment the site already fronts), so
  // during a launch arc an ordinary confirmed story had no slot at all: intake
  // #7421 was declined that way. The old gate must not come back in the
  // rulebook or in either prompt.
  it('step 5 carries all five of social-strategy §1(e2)\'s yield rungs, with 3, 4 and 5 open to any confirmed event', () => {
    const prompt = read('docs/agents/runner-prompts/tree-event-draft.md');
    const daily = read('docs/agents/runner-prompts/tree-daily-draft.md');
    const strategy = read('docs/marketing/social-strategy.md');
    const rungs = flat(strategy);
    // The strategy has five rungs, the timeline beat last of all.
    expect(rungs).toContain(`3. a launch arc's day 0 / +2 / +4 (§1(a)) — **${OPEN_RUNG}**`);
    expect(rungs).toContain(`4. a thread window's hero (§1(b)) — **${OPEN_RUNG}**`);
    expect(rungs).toContain(`5. the week's \`timeline:\` beat (§1(c)) — **${OPEN_RUNG}, and the last rung of all**`);
    // ...and so does the prompt.
    expect(prompt).toContain(`a launch arc's day 0 / +2 / +4 (\`campaign\` starts \`launch:\`, §1(a)) — **${OPEN_RUNG}**`);
    expect(prompt).toContain("a thread window's hero (`campaign` starts `thread:`, §1(b)");
    expect(prompt).toContain(`**${OPEN_RUNG}**; the hero takes a same-month make-good`);
    expect(prompt).toContain('does **not** spend §1(b)\'s one-per-month engine-failure allowance');
    expect(prompt).toContain(`the week's \`timeline:\` beat (\`campaign\` starts \`timeline:\`, §1(c)) — **${OPEN_RUNG}, and the last rung of all**`);
    expect(prompt).toContain('newOnSite.moments[]');
    // The withdrawn gate (#7433): no rung is "a site-fronted moment only" in any
    // of the three, and the event prompt no longer stops a story that is not
    // site-fronted at rung 2.
    for (const text of [rungs, prompt, daily]) expect(text).not.toContain('**a site-fronted moment only');
    expect(prompt).not.toContain('rungs 1-2 are your whole list');
    expect(rungs).toContain('**Rungs 3, 4 and 5 opened to all confirmed news 2026-12-03 (owner decision,');
    for (const text of [rungs, prompt]) expect(text).toContain('#7433');
    // What a displaced beat is owed did not change with #7433.
    for (const text of [rungs, prompt]) expect(text).toContain('the whole arc re-dates one beat later');
    for (const text of [rungs, prompt]) expect(text).toContain('same-month make-good');
    // Rung 5's condition is the same-week slide, in both files — never a dropped chapter.
    for (const text of [prompt, strategy]) expect(text).toContain('own calendar week');
    expect(prompt).toContain('this rung is not available');
    expect(strategy).toContain('the rung is unavailable and the beat stands');
    // The withdrawn wording: a closed list at mood, a blanket ban on thread/launch
    // beats, and (now) the timeline beat as an absolute exclusion.
    expect(prompt).not.toContain('**That is the whole list.**');
    expect(prompt).not.toContain('Never displace a thread beat (`thread:`)');
    expect(prompt).not.toContain("**Never displace:** a `timeline:` beat");
    expect(strategy).not.toContain("**Still never displaced:** §1(c)'s weekly Blank Spaces timeline minimum.");
    // What the strategy still protects must survive in the prompt's exclusions.
    expect(prompt).toContain('another `news:`/`heartbeat:event-news:` pair');
    expect(prompt).toContain('a beat that is already posted');
    // The strategy's residual note must not still claim the prompts are out of sync.
    expect(strategy).not.toContain('so the same-day **event** run still will');
    expect(strategy).not.toContain('**not as a rung, because the operative copy is');
  });

  // #7088: the 11:00Z run used to hand every off-reserve moment to the event
  // run, which on 2026-10-25 never fired. Rung 5 is drafted by whichever run
  // gets there first, so the daily prompt carries it too. Since #7433 the
  // moment does not have to be site-fronted.
  it('the daily run may itself give a timeline: beat to a confirmed news moment, site-fronted or not (rung 5)', () => {
    const daily = read('docs/agents/runner-prompts/tree-daily-draft.md');
    expect(daily).toContain('**A `timeline:` beat yields to a confirmed news moment — last of all (rung 5');
    expect(daily).toContain(`The beat is open to **${OPEN_RUNG}**`);
    expect(daily).toContain('#7433');
    // The withdrawn gate: the site fronting the story is not a condition of rung 5.
    expect(daily).not.toContain('and the site already fronts that same story');
    expect(daily).not.toContain('is not a rung-5 moment');
    expect(daily).not.toContain('give to a confirmed site-fronted moment');
    // "Last of all" names who uses the higher rungs: the event run, never this
    // run, so a beat no run will use cannot hold the timeline beat back.
    expect(daily).toContain('**"Can carry" means the event run can place it there**');
    expect(daily).toContain('this run never takes those four beats for news itself');
    expect(daily).toContain('as `news:<event-slug>`');
    // The chapter slides inside its own week; it is never dropped or pushed off the week.
    expect(daily).toContain('SAME calendar week');
    expect(daily).toContain('do not take the beat');
    expect(daily).toContain('A chapter is slid, never dropped.');
    // The withdrawn wording: off-reserve moments are no longer always the event run's.
    expect(daily).toContain('except for a `timeline:` beat, which this run may itself give');
  });
});

describe('social-event-dispatch.yml and its producer', () => {
  const wf = read('.github/workflows/social-event-dispatch.yml');

  it('is a no-LLM dispatch scan on the workflow token — no PAT, no queue write', () => {
    expect(wf).toMatch(/dispatch-event-drafts\.mjs/);
    expect(wf).toMatch(/actions: write/);
    expect(wf).not.toMatch(/SOCIAL_POSTER_PAT/);
    expect(wf).not.toMatch(/claude-code-action/);
  });

  it('is also dispatched straight after the news desk files intake issues', () => {
    const triage = read('.github/workflows/routine-news-triage.yml');
    expect(triage).toMatch(/dispatch-social-events:/);
    expect(triage).toMatch(/gh workflow run social-event-dispatch\.yml/);
    expect(jobBlock(triage, 'dispatch-social-events')).toMatch(/needs\.run\.result == 'success'/);
  });
});

describe('the drafter prompts agree with check-drafts', () => {
  const daily = read('docs/agents/runner-prompts/tree-daily-draft.md');

  it('reads the pre-compute first, skips the long docs, and holds the listening scan until after the PR', () => {
    expect(daily).toContain('.scratch/tree-inputs.json');
    expect(daily).toContain('Skip `docs/marketing/social-strategy.md` and `social/calendar.md`');
    expect(daily).toContain('Listening scan — AFTER the PR is open');
    expect(daily).toContain('**≤30 tool calls**');
  });

  it('puts ONE photo on both halves of a pair and defers a beat rather than repeating a tile', () => {
    expect(daily).toContain('on BOTH halves of the pair');
    expect(daily).toContain('defer the beat');
    expect(daily).toContain('never drop X to text-only to dodge L001');
    expect(daily).not.toContain('Pull it from the repo\'s own credited corpus');
  });

  it('no longer tells the model to run the event sensor or hunt rejected PRs itself', () => {
    expect(daily).not.toContain('Run `node scripts/social/event-status.mjs`');
    expect(daily).not.toContain('gh pr list --state closed --label social-draft --search');
  });

  it('step 4.5 never leaves a news reserve empty for the same-day event run (#6327, cost 2026-10-25)', () => {
    expect(daily).toContain('A news reserve is ALWAYS drafted in this run, and is NEVER left empty for the same-day event run');
    expect(daily).toContain('a reserve may never be held open in anticipation of a run that may not fire');
    // The withdrawn hedge: an uncovered event handed wholesale to the event run.
    expect(daily).not.toContain('a time-sensitive one is drafted by its own same-day run (`routine-tree-event-draft.yml`), so here only note a still-uncovered item in the PR body');
  });

  it('agrees with social-strategy §1(e2) on the reserve: fallback by default, own day only', () => {
    const strategy = read('docs/marketing/social-strategy.md');
    expect(strategy).toContain('a reserve beat always drafts its named fallback');
    expect(strategy).toContain('A reserve day\'s beat is never drafted a day early');
    expect(daily).toContain('draft the calendar\'s named fallback exactly as written');
    expect(daily).toContain('A reserve day\'s beat is never drafted a day early');
  });

  it('L001 in the ledger carries the same rule', () => {
    const lessons = read('social/lessons.md');
    expect(lessons).toContain('the IG and X halves of the SAME campaign carry the SAME photo');
    expect(lessons).not.toContain('never put the same `photoId` on both halves of an IG/X pair, and when no unused entry is left drop the X sibling to text-only');
  });
});
