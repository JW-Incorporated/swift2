// The rehearsal can never post: proven on the script's own guard, on a full run
// against a fake service, and on the text of the workflow that runs it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { API, KEY, UPLOAD_URL, account, fakeZernio, post, tempVideo } from './lib/fake-zernio.test-helper';
import { TIKTOK_TIME } from './lib/platforms-tiktok.mjs';
import { TIKTOK_FIRST_DAY } from './lib/tiktok-rollout.mjs';
import { rehearsalFetch, rehearseTikTok } from './rehearse-tiktok.mjs';

describe('rehearseTikTok', () => {
  it('reaches the dry run and stops there', async () => {
    const fake = fakeZernio();
    await rehearseTikTok({ videoPath: tempVideo() }, fake.deps);
    expect([fake.sent('dryRun').length, fake.sent('create').length]).toEqual([1, 0]);
    expect(fake.lines.join()).not.toContain(KEY);
  });
  it('fails when the account is missing, or when the dry run was never reached', async () => {
    const missing = fakeZernio({ accounts: { status: 200, body: { accounts: [] } } });
    await expect(rehearseTikTok({ videoPath: tempVideo() }, missing.deps)).rejects.toMatchObject({ code: 'ACCOUNT_NOT_FOUND' });
    const used = fakeZernio({ byKey: { status: 200, body: { posts: [post({}, { externalId: 'longlive-tiktok-rehearsal' })] } } });
    await expect(rehearseTikTok({ videoPath: tempVideo() }, used.deps)).rejects.toThrow('never reached');
  });
  it('says so when Zernio supplies no profile address, and what else it offers', async () => {
    const fake = fakeZernio({ accounts: { status: 200, body: { accounts: [account({ profileUrl: undefined })] } }, videos: { status: 403, body: { error: 'not allowed' } } });
    await expect(rehearseTikTok({ videoPath: tempVideo() }, fake.deps)).rejects.toMatchObject({
      code: 'ACCOUNT_MISMATCH',
      message: expect.stringMatching(/no profile address \(profileUrl\).*platformUserId .* is missing; its TikTok videos could not be read \(it answered 403: not allowed\)/),
    });
  });
  it('its fetch refuses everything that could publish or delete', async () => {
    const fake = fakeZernio();
    const guarded = rehearsalFetch(fake.deps.fetch);
    const attempts: [string, { method: string; body?: string }][] = [
      [`${API}/posts`, { method: 'POST', body: '{"publishNow":true}' }],
      [`${API}/posts`, { method: 'POST', body: '{"dryRun":"true"}' }],
      [`${API}/posts/p1/retry`, { method: 'POST', body: '{"dryRun":true}' }],
      [`${API}/posts/p1`, { method: 'DELETE' }],
      [`${API}/media/presign`, { method: 'DELETE' }],
      ['https://api.zernio.com/v2/posts', { method: 'POST', body: '{"dryRun":true}' }],
      [UPLOAD_URL, { method: 'POST' }],
    ];
    for (const [url, init] of attempts) await expect(guarded(url, init)).rejects.toThrow('may not make this call');
    expect(fake.calls).toEqual([]);
  });
});

describe('social-tiktok-rehearsal.yml', () => {
  const text = readFileSync(new URL('../../.github/workflows/social-tiktok-rehearsal.yml', import.meta.url), 'utf8');
  const workflow = parse(text);
  it('starts by hand or once on the day before TikTok starts, on main only, with no inputs', () => {
    expect(workflow.on).toEqual({ workflow_dispatch: null, schedule: [{ cron: '41 14 21 12 *' }] });
    const dayBefore = new Date(Date.parse(`${TIKTOK_FIRST_DAY}T00:00:00Z`) - 86_400_000);
    expect(workflow.on.schedule[0].cron.split(' ').slice(2, 4)).toEqual([String(dayBefore.getUTCDate()), String(dayBefore.getUTCMonth() + 1)]);
    expect(workflow.jobs.rehearse.if).toBe("github.ref == 'refs/heads/main'");
    expect(workflow.jobs.rehearse.environment).toBe('social');
    // The script ends within its own limit, so the job is never cut off without a message.
    expect(workflow.jobs.rehearse['timeout-minutes']).toBeGreaterThanOrEqual(TIKTOK_TIME.beforePostMs / 60_000 + 5);
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });
  it('gives the key to the rehearsal step alone, which takes no arguments', () => {
    const steps = workflow.jobs.rehearse.steps as { run?: string }[];
    const holders = steps.filter((step) => JSON.stringify(step).includes('secrets.'));
    expect(holders.map((step) => step.run)).toEqual(['node scripts/social/rehearse-tiktok.mjs']);
    expect(text.match(/secrets\.\w+/g)).toEqual(['secrets.ZERNIO_API_KEY']);
  });
});
