// A planner's piece has no self-critique, so no gate may let it through without the judge.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { checkStoryDraft } from '../check-drafts.mjs';
import { judgeItem } from '../judge-drafts.mjs';
import { stampFiles } from '../stamp-approval.mjs';
import { stampTreeAuto } from '../stamp-tree-auto.mjs';
import { REEL_APPROVERS } from './reel-policy.mjs';
import { carouselItem } from './carousel-test-item.ts';
import { buildJudgeRecord, JUDGE_MODEL, judgeEnforcement, signJudge } from './judge-rubric.mjs';
import { judgeRequired, madeByIssues } from './made-by.mjs';
import { findCritiqueIssues } from './queue-schema.mjs';
import { approvalStatus, contentHash, signApproval } from './queue.mjs';
import { judgedContent, SHOWN, shownStamp } from './reel-item.mjs';
import { reelItem } from './reel-test-item.ts';
import { archive, story } from './story-test-item.ts';
import { mergeParams } from './strategy-params.mjs';

vi.mock('./reel-policy.mjs', async (original) => ({ ...(await original<object>()), REEL_PLAN_ACCEPTED: true }));

type Item = Record<string, unknown> & { mediaKind: string };
const KEY = 'approval-key';
const JUDGE_KEY = 'judge-key';
const AT = '2027-03-12T12:00:00.000Z';
const planned = (item: object) => ({ ...item, critique: undefined, madeBy: 'planner' }) as unknown as Item;
const nameOf = (item: Item) => `${item.reelId ?? item.pieceId}.json`;
const judged = (item: Item, { score = 5, key = JUDGE_KEY, file = nameOf(item) } = {}) => {
  const judge = buildJudgeRecord({ model: JUDGE_MODEL, scores: { onVoice: score, specific: 5, formula: 5, notEmbarrassed: 5 }, body: judgedContent(item as never), at: AT } as never);
  return { ...item, critique: { judge: key ? { ...judge, sig: signJudge(judge, file, key) } : judge } } as Item;
};
const kinds: [string, () => Promise<Item>][] = [
  ['reel', async () => planned({ ...reelItem(), scheduledAt: '2027-03-13T09:00:00.000Z', expiresAt: undefined, timing: 'evergreen' })],
  ['carousel', async () => planned({ ...(await carouselItem()), scheduledAt: '2027-03-13T09:00:00.000Z' })],
  ['story', async () => planned(await story())],
];
const checkout = (item: Item) => {
  const root = mkdtempSync(join(tmpdir(), 'made-by-'));
  for (const dir of ['queue', 'posted']) mkdirSync(join(root, 'social', dir), { recursive: true });
  writeFileSync(join(root, 'social', 'queue', nameOf(item)), JSON.stringify(item));
  return root;
};
const stamp = (item: Item, judgeKey: string | undefined = JUDGE_KEY) => {
  const root = checkout(item);
  const result = stampFiles([nameOf(item)], { by: REEL_APPROVERS[0], at: AT, pr: 1, message: '1', sha: 'c'.repeat(40), key: KEY, judgeKey, shown: SHOWN[item.mediaKind as 'reel'].hash(item as never), root } as never);
  return { ...result, item: JSON.parse(readFileSync(join(root, 'social', 'queue', nameOf(item)), 'utf8')) as Item };
};
const status = (item: Item) => approvalStatus(item, { approvers: REEL_APPROVERS, key: KEY });
/** A stamp with a good signature that never went through stampFiles. */
const forced = (item: Item) => {
  const unsigned = { ...shownStamp(item as never), by: REEL_APPROVERS[0], at: AT, pr: 1, sha: 'c'.repeat(40), message: '1', contentHash: contentHash(item) };
  return { ...item, approval: { ...unsigned, sig: signApproval(unsigned, KEY) } } as Item;
};

describe.each(kinds)('a %s of the planner', (_kind, make) => {
  it('needs no self-critique, and may not bring an invented one', async () => {
    const item = await make();
    expect(findCritiqueIssues(item)).toEqual([]);
    expect(findCritiqueIssues({ ...item, madeBy: undefined })).not.toEqual([]);
    expect(findCritiqueIssues({ ...item, critique: { scores: { onVoice: 5 } } })[0]).toContain('cannot score itself');
    expect(findCritiqueIssues({ ...item, madeBy: 'tree' })[0]).toContain('only legal value');
  });
  it('is judged although it has no critique', async () => {
    const item = await make();
    const judge = async () => ({ status: 'ok', scores: { onVoice: 4 } });
    const result = await judgeItem(item, { reelJudge: judge, carouselJudge: judge, storyJudge: judge } as never);
    expect(result.item.critique).toEqual({ judge: expect.objectContaining({ scores: { onVoice: 4 } }) });
  });
  it.each([
    ['no judge record', (i: Item) => i, JUDGE_KEY, 'is missing'],
    ['an unsigned record', (i: Item) => judged(i, { key: '' }), JUDGE_KEY, 'does not verify'],
    ['a record signed for another file', (i: Item) => judged(i, { file: 'other.json' }), JUDGE_KEY, 'does not verify'],
    ['no key to check it with', (i: Item) => judged(i), '', 'SOCIAL_JUDGE_KEY is missing'],
    ['a low score', (i: Item) => judged(i, { score: 3 }), JUDGE_KEY, 'onVoice is 3'],
    ['a caption changed after the judge', (i: Item) => ({ ...judged(i), body: 'something else' }), JUDGE_KEY, 'does not match'],
  ])('gets no stamp with %s', async (_name, change, key, why) => {
    const result = stamp(change(await make()) as Item, key);
    expect(result).toMatchObject({ ok: false, stamped: [], reason: expect.stringContaining(why) });
    expect(result.item.approval).toBeUndefined();
  });
  it('with a signed record it gets one, and the stamp covers that record for the merge and the post', async () => {
    const { ok, item } = stamp(judged(await make()));
    expect(ok).toBe(true);
    expect(status(item)).toEqual({ ok: true });
    const { judge } = item.critique as { judge: object };
    expect(status({ ...item, critique: undefined }).ok).toBe(false);
    expect(status({ ...item, critique: { judge: { ...judge, at: '2027-03-12T13:00:00.000Z' } } }).ok).toBe(false);
    expect(status({ ...item, madeBy: undefined }).ok).toBe(false);
  });
  it('a stamp that was made some other way does not merge or post it without the judge', async () => {
    expect(status(forced(await make()))).toMatchObject({ ok: false, reason: expect.stringContaining('needs the independent judge') });
  });
  it("Tree's workflow stamps none without the judge", async () => {
    const item = await make();
    const run = (judgeKey: string) => stampTreeAuto([nameOf(item)], { pr: 1, at: AT, key: KEY, judgeKey, root: checkout(item), checkDraftsImpl: () => ({ ok: true }) } as never);
    expect(run('')).toMatchObject({ ok: false, stamped: [] });
    expect(run(JUDGE_KEY)).toMatchObject({ ok: false, stamped: [] });
  });
});

describe('the draft check', () => {
  it('asks for the judge on the way to an approval even when the key is missing, and not before', () => {
    const open = judgeEnforcement({ argv: [], env: {}, postedCount: 1 });
    const approving = judgeEnforcement({ argv: ['--require-judge'], env: {}, postedCount: 1 });
    const item = { mediaKind: 'reel', madeBy: 'planner' };
    expect([judgeRequired(item, open), judgeRequired(item, approving), judgeRequired({ mediaKind: 'reel' }, approving)]).toEqual([false, true, false]);
  });
  it('refuses a planner story without the record when it is asked for', async () => {
    const check = async (requireJudge: boolean) => checkStoryDraft({ file: 'story-2027-03-13.json', data: planned(await story()) }, { allQueue: [], allFailed: [], now: Date.parse('2027-03-12T10:00:00Z'), requireJudge, params: mergeParams({ media: { allowedKinds: ['photo', 'story'] } }), archive: archive() } as never);
    const about = (findings: string[]) => findings.filter((f) => /judge|critique/.test(f));
    expect(about(await check(false))).toEqual([]);
    expect(about(await check(true))).toEqual([expect.stringContaining('critique.judge is missing')]);
  });
});

it('a photo post keeps its critique rule, and one that carries the field is refused', () => {
  const photo = { platform: 'instagram', body: 'caption', media: ['/a.jpg'] };
  expect(madeByIssues(photo)).toBeNull();
  expect(findCritiqueIssues(photo)[0]).toContain('critique: required');
  expect(findCritiqueIssues({ ...photo, madeBy: 'planner' })).toEqual([expect.stringContaining('only a reel, a carousel or a story')]);
});
