import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const status = read('.github/workflows/marjorie-status.yml');
const brief = read('.github/workflows/routine-marjorie-brief.yml');
const job = (text: string, name: string, next: string) => text.slice(text.indexOf(`\n  ${name}:`), next ? text.indexOf(`\n  ${next}:`) : undefined);

describe('marjorie-status.yml', () => {
  it('fires hourly, on HA/social pushes to main, on demand, and on issue comments', () => {
    expect(status).toContain('cron: "7 * * * *"');
    expect(status).toMatch(/push:\n {4}branches: \[main\]\n {4}paths:\n {6}- HUMAN-ACTIONS\.md\n {6}- "social\/\*\*"/);
    expect(status).toContain('workflow_dispatch');
    expect(status).toMatch(/issue_comment:\n {4}types: \[created\]/);
  });
  it('starts with no permissions and grants each job only what it needs', () => {
    expect(status).toMatch(/\npermissions: \{\}\n/);
    const render = job(status, 'render', 'heal');
    // actions: read lets the pipeline-health verdict list workflow runs for its W1 (workflows start) check.
    expect(render).toMatch(/permissions:\n {6}actions: read\n {6}contents: read\n {6}issues: write\n {6}pull-requests: read/);
    // Three secrets. The traffic token is visible to one step; the channel webhook to the two that post:
    // the watchdog heartbeat (check-cadence.mjs --only watchdog.yml) and the change ping. The heartbeat
    // alone also gets the mail password, its fallback when Discord cannot be reached (as in watchdog.yml).
    expect(render.match(/secrets\.[A-Z_]+/g)).toEqual(['secrets.GMAIL_APP_PASSWORD', 'secrets.DISCORD_MARJORIE_WEBHOOK_URL', 'secrets.VERCEL_TOKEN', 'secrets.DISCORD_MARJORIE_WEBHOOK_URL']);
    const heartbeat = render.split('      - name: ').find((step) => step.startsWith('The watchdog itself still runs'));
    expect(heartbeat).toContain('check-cadence.mjs --only watchdog.yml --alerts');
    expect(heartbeat).toContain('continue-on-error: true');
    // (The comment above the next step names the token; the heartbeat's own env does not get it.)
    expect(heartbeat).not.toContain('secrets.VERCEL_TOKEN');
    expect(heartbeat).toContain('MARJORIE_EMAIL: ${{ vars.MARJORIE_EMAIL }}');
    expect(heartbeat).toContain('GMAIL_APP_PASSWORD: ${{ secrets.GMAIL_APP_PASSWORD }}');
    const [traffic, rewrite] = render.split('      - name: ').slice(-2);
    expect(traffic).toContain('status-traffic.mjs');
    expect(traffic).toContain('VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}');
    expect(traffic).not.toContain('DISCORD');
    expect(traffic).not.toContain('GMAIL');
    // The comment that says so sits on the step it is about.
    expect(render).toMatch(/# The only step that sees VERCEL_TOKEN\.[^\n]*\n[^\n]*\n {6}- name: Cache the daily site-usage numbers/);
    expect(rewrite).toContain('status-page.mjs --apply --notify');
    expect(rewrite).toContain('DISCORD_MARJORIE_WEBHOOK_URL: ${{ secrets.DISCORD_MARJORIE_WEBHOOK_URL }}');
    expect(rewrite).not.toContain('VERCEL');
    expect(render).toContain('environment: ops');
    expect(render).toMatch(/- uses: actions\/checkout@v7\n {8}with:\n {10}ref: main/);
    expect(render).toMatch(/concurrency:\n(?: {6}#[^\n]*\n)* {6}group: marjorie-status-render\n(?: {6}#[^\n]*\n)* {6}cancel-in-progress: true/);
    expect(render).toContain("if: github.event_name != 'issue_comment' && github.ref == 'refs/heads/main'");
  });
  it('auto-closes verified human actions hourly on the heal lane, through the rolling close PR', () => {
    const auto = job(status, 'autoclose', 'reply');
    expect(auto).toContain("github.event_name != 'push'");
    expect(auto).toMatch(/group: marjorie-status-heal\n {6}cancel-in-progress: false/);
    expect(auto).toContain('token: ${{ secrets.SOCIAL_POSTER_PAT }}');
    expect(auto).toContain('node scripts/human-actions/auto-close.mjs');
  });
  it('keeps the rolling close PR mergeable: a heal job on its own lane, never in the reply group', () => {
    const heal = job(status, 'heal', 'reply');
    expect(heal).toContain("if: github.event_name != 'issue_comment' && github.ref == 'refs/heads/main'");
    expect(heal).toMatch(/permissions:\n {6}contents: write\n {6}pull-requests: write\n/);
    expect(heal).toMatch(/group: marjorie-status-heal\n {6}cancel-in-progress: false/);
    expect(heal).not.toContain('group: marjorie-status-reply');
    expect(heal).toContain('token: ${{ secrets.SOCIAL_POSTER_PAT }}');
    expect(heal).toContain('node scripts/marjorie/status-heal.mjs');
  });
  it('lets only the owner\'s own comment on a status-page issue reach the reply job', () => {
    const reply = job(status, 'reply', '');
    const cond = reply.slice(reply.indexOf('if: >-'), reply.indexOf('runs-on'));
    for (const clause of [
      "github.event_name == 'issue_comment'",
      "github.event.action == 'created'",
      '!github.event.issue.pull_request',
      "github.event.comment.user.login == 'sffan15-sys'",
      "github.event.comment.user.type == 'User'",
      `contains(fromJSON('["OWNER","MEMBER","COLLABORATOR"]'), github.event.comment.author_association)`,
      "contains(github.event.issue.labels.*.name, 'status-page')",
    ]) expect(cond).toContain(clause);
  });
  it('never executes anything but main and never interpolates comment text into a shell', () => {
    for (const checkout of status.split('actions/checkout@v7').slice(1)) expect(checkout.slice(0, 120)).toContain('ref: main');
    expect(status).not.toMatch(/github\.event\.(comment|issue)\.(body|title)/);
    const reply = job(status, 'reply', '');
    expect(reply).toContain('token: ${{ secrets.SOCIAL_POSTER_PAT }}');
    expect(reply).toMatch(/concurrency:\n(?: {6}#[^\n]*\n)* {6}group: marjorie-status-reply\n {6}cancel-in-progress: false/);
    expect(reply).not.toContain('comment.id }}\n      cancel');
    expect(reply).toContain('git checkout --force --quiet main');
  });
  it('caches the pipeline verdict in a soft, secret-free step before the render, forceable by dispatch', () => {
    const render = job(status, 'render', 'heal');
    const step = render.split('      - name: ').find((s) => s.startsWith('Cache the pipeline verdict')) ?? '';
    expect(step).toContain('continue-on-error: true');
    expect(step).toContain('timeout-minutes: 3');
    expect(step).toContain('GH_TOKEN: ${{ github.token }}');
    for (const k of ['SOCIAL_FREEZE', 'CONTENT_AUTOMERGE_FREEZE', 'ROUTINES_PAUSED']) expect(step).toContain(`${k}: \${{ vars.${k} }}`);
    expect(step).not.toContain('secrets.');
    expect(step).toContain("node scripts/ops/pipeline-health.mjs --apply ${{ inputs.health_force && '--force' || '' }}");
    expect(render.indexOf('Cache the pipeline verdict')).toBeLessThan(render.indexOf('Rewrite the status issue'));
    expect(status).toMatch(/workflow_dispatch:\n {4}inputs:\n {6}health_force:\n(?: {8}[^\n]*\n)* {8}type: boolean/);
  });
  it('may dispatch the free-text relay, with actions: write on the reply job only', () => {
    expect(job(status, 'reply', '')).toContain('actions: write');
    expect(job(status, 'render', 'reply')).not.toContain('actions: write');
  });
  it('posts acks with the workflow token so an ack is never an owner comment', () => {
    const reply = job(status, 'reply', '');
    const act = reply.slice(reply.indexOf("name: Act on the owner's command"), reply.indexOf('name: Re-render'));
    expect(act).toContain('GH_TOKEN: ${{ github.token }}');
    expect(act).toContain('PR_TOKEN: ${{ secrets.SOCIAL_POSTER_PAT }}');
  });
});

describe('routine-marjorie-brief.yml delivery', () => {
  const deliver = job(brief, 'deliver', '');
  it('posts the shared change line (only when the page changed), not a brief issue', () => {
    expect(deliver).toContain('node scripts/marjorie/status-page.mjs --apply --notify');
    expect(deliver).not.toContain('post-or-mail.mjs');
    expect(deliver).not.toContain('/tmp/ping.md');
    expect(deliver).not.toContain('founders-brief');
    expect(deliver).not.toContain('gh issue create');
    expect(deliver).toContain('status-note.mjs stamp-ping');
  });
  it('can read pull requests so it can render the page', () => {
    expect(deliver).toMatch(/permissions:\n {6}contents: read\n {6}issues: write\n {6}pull-requests: read/);
  });
  // #5982: inheriting the template's 40-turn default killed the 2026-10-16 brief
  // at turn 41 (error_max_turns), so the note and this deliver job never ran.
  it('passes an explicit turn ceiling above the template default to the agent job', () => {
    const turns = Number(/^ {6}max_turns: (\d+)$/m.exec(brief)?.[1]);
    expect(turns).toBeGreaterThan(41);
    expect(turns).toBeLessThanOrEqual(100);
  });
});

describe('routine-marjorie-status-reply.yml', () => {
  const relay = read('.github/workflows/routine-marjorie-status-reply.yml');
  it('is dispatch-only, one lane per comment, and says so in its header', () => {
    expect(relay).toMatch(/^# .*dispatch-only/m);
    expect(relay).not.toContain('schedule:');
    expect(relay).toMatch(/^on:\n {2}workflow_dispatch:\n {4}inputs:\n {6}comment_id:/m);
    expect(relay).toContain('concurrency:\n  group: marjorie-status-reply-${{ inputs.comment_id }}\n  cancel-in-progress: false');
  });
  it('re-verifies the comment before the agent sees it, and never hands the agent a Discord credential', () => {
    expect(relay).toContain('status-relay.mjs context');
    expect(relay).toContain("if: needs.context.outputs.skip != 'true'");
    expect(relay).toContain('pre_run_artifact: status-reply-context');
    expect(relay).toContain('ref: main');
    expect(relay).not.toMatch(/DISCORD/);
    expect(relay).not.toMatch(/Write|Edit/);
  });
  it('answers common intents first and always fails open to the unchanged agent path', () => {
    expect(relay).toContain('node scripts/marjorie/status-intents.mjs .scratch/status-comment.json');
    expect(relay).toContain('TYPESAFE_API_KEY: ${{ secrets.TYPESAFE_API_KEY }}');
    expect(relay).toContain("if: always() && needs.context.outputs.skip != 'true' && needs.template.outputs.handled != 'true'");
    expect(relay).toContain('model: claude-sonnet-5-5');
    expect(relay).toContain('prompt_file: docs/agents/runner-prompts/marjorie-status-reply.md');
    expect(relay.match(/pre_run_artifact: status-reply-context/g)).toHaveLength(1);
  });
});
