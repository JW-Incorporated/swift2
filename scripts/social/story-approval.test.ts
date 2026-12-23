// The message a daily story is approved on, and how early it has to be there. Which ✅ counts: reel-approvers.test.ts.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApprovalPrompt, sendApprovalPrompt } from './approval-prompt.mjs';
import { checkStoryDraft } from './check-drafts.mjs';
import { SOCIAL_APPROVERS } from './lib/approvers.mjs';
import { slidePictureName } from './lib/carousel-item.mjs';
import { buildJudgeRecord } from './lib/judge-rubric.mjs';
import { approvalSigPayload, contentHash, signApproval } from './lib/queue.mjs';
import { treeReelRefusal } from './lib/reel-approval.mjs';
import { judgedContent, shownStamp } from './lib/reel-item.mjs';
import { filterAlreadyStamped } from './lib/stamp-health.mjs';
import { PEER_REVIEW_HOLD_MINUTES } from './lib/peer-veto.mjs';
import { JUDGE_HOURS, MERGE_AND_SEND_MINUTES, SEND_LEAD_HOURS, lateStory } from './lib/story-lead.mjs';
import { archive, STILL, story, type Story } from './lib/story-test-item.ts';
import { mergeParams } from './lib/strategy-params.mjs';
import { withheldReason } from './withheld-notice.mjs';

const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('./lib/reel-policy.mjs', async (original) => {
  const real = await original<typeof import('./lib/reel-policy.mjs')>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => { plan.accepted = true; vi.spyOn(console, 'log').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const KEY = 'test-signing-key';
const SHA = 'c'.repeat(40);
const FILE = 'social/queue/story-2027-03-13.json';
/** The day story ends on March 13 at 16:00 UTC, the pick at the midnight after it. */
const ON_TIME = '2027-03-12T16:00:00.000Z';
/** Three hours before the end is the last moment the judge's score still leaves room for the veto hour and the poster. */
const LAST = '2027-03-13T13:00:00.000Z';
const LATE = '2027-03-13T13:00:01.000Z';
const judged = (item: Story, at = ON_TIME, score = 5) => ({ ...item, critique: { ...(item.critique as object), judge: buildJudgeRecord({ model: 'm', scores: { onVoice: score, specific: 5, formula: 5, notEmbarrassed: 5 }, body: judgedContent(item), at } as never) } }) as Story;
type Message = { content: string; embeds: { description: string }[] };
const build = (item: object, now = ON_TIME) => buildApprovalPrompt({ number: 9, url: 'u' } as never, [{ file: FILE, ...item }] as never, { headSha: SHA, now: new Date(now) } as never) as unknown as Message[];
/** Stamped the day before the story goes out. Stamped by the real clock, every one of these is "approved after the story had expired" from the story's own day on. */
const signed = (item: Story) => {
  const unsigned = { ...shownStamp(item), by: SOCIAL_APPROVERS[0], at: new Date(Date.parse(item.scheduledAt) - 86_400_000).toISOString(), pr: 1, message: 'm', sha: SHA, contentHash: contentHash(item) };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } } as Story;
};

describe('the message of a story', () => {
  it('after a passed peer review it is a heads-up: no "approve it" line, only when it goes out and when it is too late', async () => {
    const base = judged(await story());
    const judge = (base.critique as { judge: object }).judge;
    const item = { ...base, critique: { ...(base.critique as object), judge: { ...judge, review: { v: 1, duplicateHit: null, sameAsPast: false, engaging: 5, voice: 5, speaksAsTaylor: false, notes: {} } } } } as Story;
    const unix = (iso: string) => Date.parse(iso) / 1000;
    expect(build(item)[0].content).toBe(`passed peer review, posts at <t:${unix('2027-03-13T09:00:00Z')}:f>; reply or ❌ to stop it\nSTORY, one still, gone after 24 hours, for instagram\nPlanned for <t:${unix('2027-03-13T09:00:00Z')}:f>. After <t:${unix('2027-03-13T16:00:00Z')}:f> it is never sent.\nThe words on the still (a story has no caption):\n\`\`\`\n${item.body}\n\`\`\``);
  });

  it('shows the one still, its words, and until when an approval helps', async () => {
    const item = judged(await story());
    const messages = build(item);
    const unix = (iso: string) => Date.parse(iso) / 1000;
    expect(messages[0].content).toBe(`STORY, one still, gone after 24 hours, for instagram\nPlanned for <t:${unix('2027-03-13T09:00:00Z')}:f>. Approve it at least 2 hours before <t:${unix('2027-03-13T16:00:00Z')}:f>: stamp, tests and sending need that time, and after it the story is never sent.\nThe words on the still (a story has no caption):\n\`\`\`\n${item.body}\n\`\`\``);
    expect(messages[0].embeds[0].description).toContain('[vault-c]');
    const kept = [{ filename: slidePictureName(item, 0), size: STILL.length }];
    const send = async (attachments: object[]) => {
      vi.stubGlobal('fetch', async () => new Response(new Uint8Array(STILL)));
      const discord = vi.fn(async (_u: string, init: { method: string; body: FormData }) => (init.method === 'DELETE' ? new Response(null, { status: 204 }) : Response.json({ id: '1', embeds: [{}], attachments })));
      return { discord, status: (await sendApprovalPrompt(messages as never, { webhook: 'https://discord/w', fetchImpl: discord } as never)).status };
    };
    const good = await send(kept);
    expect(good.status).toBe('delivered');
    expect((good.discord.mock.calls[0][1].body.get('files[0]') as File).name).toBe(kept[0].filename);
    expect((await send([{ ...kept[0], size: 1 }])).status).not.toBe('delivered');
  });
  it('a pick says that no story is behind it', async () => {
    expect(build(judged(await story('pick')))[0].embeds[0].description).toContain('Made from: no story');
  });
  it('is not sent before the judge, with the plan off, when it came too late, or when it is over', async () => {
    const item = await story();
    expect(build(item)).toHaveLength(0);
    expect(build(judged(item, LATE), LATE)).toHaveLength(0);
    expect(build(judged(item), '2027-03-13T15:59:59Z')).toHaveLength(1); // the daily digest may remind him until the end
    expect(build(judged(item), '2027-03-13T16:00:00Z')).toHaveLength(0);
    plan.accepted = false;
    expect(build(judged(item))).toHaveLength(0);
  });
});

describe('in time for the veto hour and the poster', () => {
  const check = async (item: Story, now: string) => (await checkStoryDraft({ file: FILE, data: item }, { allQueue: [], allFailed: [], now: Date.parse(now), params: mergeParams({ media: { allowedKinds: ['photo', 'story'] } }), archive: archive() } as never)).filter((f: string) => f.includes('too late'));
  it('keeps what the poster and the peer review need, and no day for a tick nobody gives any more', () => {
    // The veto window is the poster's own number; were it made longer, this lead grows with it.
    expect(SEND_LEAD_HOURS * 60).toBeGreaterThanOrEqual(PEER_REVIEW_HOLD_MINUTES + MERGE_AND_SEND_MINUTES);
    expect(MERGE_AND_SEND_MINUTES).toBeGreaterThanOrEqual(30 + 2 * 40); // the build wait of the approval run, and two rounds of the poster
    expect([SEND_LEAD_HOURS, JUDGE_HOURS]).toEqual([3, 2]);
  });
  it('the draft check refuses a story that leaves the judge, the veto and the poster no time', async () => {
    const item = await story();
    // The day before, also late in the evening, is in time: until 2026-12-21 it had to be drafted by 14:00 of that day.
    expect(await check(item, '2027-03-12T23:59:00Z')).toEqual([]);
    expect(await check(item, '2027-03-13T11:00:00Z')).toEqual([]);
    const [late] = await check(item, '2027-03-13T11:00:01Z');
    expect(late).toContain('drafted by 2027-03-13T11:00:00.000Z, 5 hours before its end');
    expect(late).not.toMatch(/owner|approve/);
    const pick = await story('pick');
    expect(await check(pick, '2027-03-13T19:00:00Z')).toEqual([]);
    expect(await check(pick, '2027-03-13T19:00:01Z')).toHaveLength(1);
  });
  it('a story the judge scored on its own day is still sent (it was thrown away while a day was kept for the owner)', async () => {
    expect(await check(judged(await story(), '2027-03-12T16:00:01.000Z'), '2027-03-12T16:00:01Z')).toEqual([]);
    expect(await check(judged(await story(), LAST), LAST)).toEqual([]);
    expect(build(judged(await story(), LAST), LAST)).toHaveLength(1);
  });
  it('once judged in time it stays in time, so the merge in the last hour still passes the same check', async () => {
    expect(await check(judged(await story()), '2027-03-13T15:00:00Z')).toEqual([]);
    expect((await check(judged(await story(), LATE), LATE))[0]).toContain('judged by 2027-03-13T13:00:00.000Z, 3 hours before its end');
  });
  it('a change after the scores starts the clock again', async () => {
    expect(await check({ ...judged(await story()), body: 'other' }, '2027-03-13T15:00:00Z')).toEqual([]); // refused for its words already
    expect(lateStory({ ...judged(await story()), body: 'other' }, Date.parse('2027-03-13T15:00:00Z'))).toContain('drafted by');
  });
  it('the notice names a late one, and is silent when the day is over', async () => {
    const why = (item: Story, now: string) => withheldReason(item as never, { pr: 7, target: { ok: true }, now: Date.parse(now) } as never);
    expect(why(judged(await story(), LATE), LATE)).toMatchObject({ code: 'late' });
    expect(why(judged(await story()), '2027-03-13T10:00:00Z')).toBeNull();
    expect(why(judged(await story(), ON_TIME, 3), '2027-03-13T10:00:00Z')).toMatchObject({ code: 'scores' });
    expect(why(judged(await story(), ON_TIME, 3), '2027-03-13T16:00:00Z')).toBeNull();
  });
});

it('Tree may approve one only after five posted stories of his', async () => {
  const ask = (posted: object[]) => treeReelRefusal({ kind: 'story', posted, key: KEY, judgeKey: 'j' } as never);
  const posted = await Promise.all([1, 2, 3, 4, 5].map(async (d) => ({ ...signed(await story('pick', { scheduledAt: `2027-03-0${d}T09:00:00.000Z` })), targets: undefined, platform: 'instagram', postedAt: 'x', platformPostId: '1', url: 'u', note: 'Recognised by its time only' })));
  expect(ask(posted.slice(1))).toMatchObject({ wait: true, reason: expect.stringMatching(/first 5 stories.*4 of them/) });
  expect(ask(posted)).toBeNull();
});

it('its stamp signs the still', async () => {
  const { approval } = signed(await story()) as unknown as { approval: { still: string } };
  expect(approval.still).toMatch(/^[0-9a-f]{64}$/);
  expect(approvalSigPayload(approval)).toContain(`|${approval.still}|`);
});

it('its heads-up is sent by the approval run before the merge, a story included (no mediaKind filter)', () => {
  const wf = readFileSync('.github/workflows/social-tree-approve.yml', 'utf8');
  const step = wf.slice(wf.indexOf('- name: Send the heads-up with the veto'), wf.indexOf('- name: Squash-merge'));
  expect(step).toContain('node scripts/social/peer-heads-up.mjs');
  expect(step).not.toContain('mediaKind');
});

const hasJq = (() => { try { execFileSync('jq', ['--version']); return true; } catch { return false; } })();
it.skipIf(!hasJq)('is not asked about again once approved: the workflow\'s own jq keeps every signed field', async () => {
  const workflow = readFileSync('.github/workflows/social-approval-notify.yml', 'utf8');
  const filters = [...workflow.matchAll(/'(\{file: \$file,[^']*)' \\\n +\| jq '([^']*)'/g)].map((m) => `${m[1]} | ${m[2]}`);
  expect(filters).toHaveLength(2);
  const stamped = JSON.stringify(signed(await story()));
  for (const filter of filters) {
    const entry = JSON.parse(execFileSync('jq', ['--arg', 'file', 'f.json', filter], { input: stamped, encoding: 'utf8' }));
    expect(filterAlreadyStamped([entry], { head: null, gitState: null, approvers: SOCIAL_APPROVERS } as never)).toHaveLength(0);
  }
});
