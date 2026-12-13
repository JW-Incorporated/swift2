// The reel lane: one piece never goes out twice on one platform and never gets lost.
import { beforeEach, describe, expect, it } from 'vitest';
import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { adapters, dir, kinds, later, names, queue, read, run, runTwice, sentTo, unclear, useLane } from './reel-lane-harness.ts';
import { reelItem } from './reel-test-item.ts';

useLane();

describe('never twice', () => {
  it('a retry goes only to the platform that failed', async () => {
    adapters.facebook.publish.mockRejectedValueOnce(new Error('refused'));
    await queue();
    expect(kinds(await run())).toMatchObject({ facebook: 'retrying' });
    expect(sentTo).toEqual(['instagram']);
    await runTwice();
    expect(sentTo).toEqual(['instagram', 'tiktok', 'facebook']);
    expect(await names('queue')).toEqual([]);
    expect(await names('failed')).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
  });

  it('a queue file that comes back after everything was posted sends nothing', async () => {
    await queue();
    await runTwice();
    await queue();
    expect(await run()).toEqual([]);
    expect(sentTo).toHaveLength(3);
    expect(await names('queue')).toEqual([]);
  });

  it('asks the platform first: a piece that is already there is recorded, not posted', async () => {
    adapters.instagram.find.mockResolvedValue({ state: 'live', id: 'old', url: 'https://example.com/old' });
    await queue();
    await runTwice();
    expect(sentTo).toEqual(['facebook', 'tiktok']);
    expect(await read('posted', 'twelve-worlds--instagram.json')).toMatchObject({ platformPostId: 'old' });
  });

  it('holds it as unclear when the platform has something with this caption but does not say what', async () => {
    adapters.facebook.find.mockResolvedValue({ state: 'unknown', handle: { videoId: 'v7' }, reason: 'processing' } as never);
    await queue(reelItem({ targets: ['facebook'] }));
    expect(await run()).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('may be live') })]);
    expect(adapters.facebook.prepare).not.toHaveBeenCalled();
    expect(await read('reel-state', 'twelve-worlds--facebook.json')).toMatchObject({ state: 'unclear', handle: { videoId: 'v7' } });
    await run(later(11));
    expect((adapters.facebook.settle.mock.calls as unknown[][])[0][1]).toEqual({ videoId: 'v7' });
  });

  it('never writes a posted or failed record a second time', async () => {
    await writeFile(path.join(dir('posted'), 'twelve-worlds--instagram.json'), '{"mediaKind":"photo"}');
    await queue(reelItem({ targets: ['instagram'] }));
    await run();
    expect(await read('posted', 'twelve-worlds--instagram.json')).toEqual({ mediaKind: 'photo' });
  });

  it('a final record beats an open one that a stopped run left behind', async () => {
    await queue(reelItem({ targets: ['instagram'] }));
    adapters.instagram.publish.mockRejectedValueOnce(new Error('refused'));
    await run();
    const leftover = await read('reel-state', 'twelve-worlds--instagram.json');
    await run();
    await writeFile(path.join(dir('reel-state'), 'twelve-worlds--instagram.json'), JSON.stringify(leftover));
    expect(await run()).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(2);
  });

  it('does not publish when the platform cannot be asked', async () => {
    adapters.instagram.find.mockRejectedValue(new Error('HTTP 500'));
    await queue();
    expect(kinds(await run())).toMatchObject({ instagram: 'retrying' });
    expect(sentTo).toEqual(['facebook']);
  });

  it.each(['posted', 'failed'])('refuses to run without a readable %s ledger while a reel is queued', async (ledger) => {
    await queue();
    await rm(dir(ledger), { recursive: true });
    await expect(run()).rejects.toThrow(/ENOENT/);
    expect(sentTo).toEqual([]);
    expect(adapters.instagram.find).not.toHaveBeenCalled();
  });
});

describe('an unclear publish', () => {
  const only = () => queue(reelItem({ targets: ['instagram'] }));
  beforeEach(() => {
    adapters.instagram.publish.mockRejectedValueOnce(unclear());
  });

  it('is loud, is not retried, and is left alone for ten minutes', async () => {
    await only();
    const [first] = await run();
    expect(first).toMatchObject({ kind: 'failed', error: expect.stringContaining('may be live') });
    expect(await run()).toEqual([]);
    expect(adapters.instagram.settle).not.toHaveBeenCalled();
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });

  it('becomes a posted record when the platform has it', async () => {
    await only();
    await run();
    adapters.instagram.settle.mockResolvedValue({ state: 'live', id: 'ig-9', url: 'https://example.com/9' });
    expect(kinds(await run(later(11)))).toEqual({ instagram: 'posted' });
    const record = await read('posted', 'twelve-worlds--instagram.json');
    expect(record).toMatchObject({ platformPostId: 'ig-9', sources: ['red-era-opens', 'tloas-cover'] });
    for (const gone of ['state', 'handle', 'lastError', 'failureReason']) expect(record).not.toHaveProperty(gone);
    expect(await names('failed')).toEqual([]);
    expect(await names('reel-state')).toEqual([]);
    expect(await names('queue')).toEqual([]);
    expect(sentTo).toEqual([]);
  });

  it('keeps the post id the error named, for settling', async () => {
    adapters.instagram.publish.mockReset().mockRejectedValueOnce(Object.assign(unclear(), { postId: 'z9' }));
    await only();
    await run();
    await run(later(11));
    expect((adapters.instagram.settle.mock.calls as unknown[][])[0][1]).toMatchObject({ ref: 'instagram-upload', postId: 'z9' });
  });

  it('gets exactly one more try when it is not live', async () => {
    await only();
    await run();
    adapters.instagram.settle.mockResolvedValue({ state: 'absent' });
    adapters.instagram.publish.mockRejectedValueOnce(new Error('refused'));
    expect(kinds(await run(later(11)))).toEqual({ instagram: 'failed' });
    expect(await read('failed', 'twelve-worlds--instagram.json')).toMatchObject({ platform: 'instagram', failureReason: expect.any(String) });
    await run(later(22));
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(2);
    expect(await names('queue')).toEqual([]);
  });

  it('is held, never resent, when the platform cannot say, and given up loudly after 48 h', async () => {
    await only();
    await run();
    expect(await run(later(25 * 60))).toEqual([expect.objectContaining({ kind: 'skipped', overdueHours: expect.closeTo(25, 0) })]);
    expect(await run(later(49 * 60))).toEqual([expect.objectContaining({ kind: 'failed', error: expect.stringContaining('by hand') })]);
    expect(adapters.instagram.publish).toHaveBeenCalledTimes(1);
  });

  it('still counts as unclear when the post went through but its record could not be written', async () => {
    adapters.instagram.publish.mockReset().mockImplementation(async () => {
      await rm(dir('posted'), { recursive: true }); // the disk refuses the posted record
      return { id: 'x', url: 'u' };
    });
    await only();
    expect(kinds(await run())).toEqual({ instagram: 'failed' });
    expect(await read('reel-state', 'twelve-worlds--instagram.json')).toMatchObject({ state: 'unclear' });
  });
});

it('gives up on a platform after three definite failures', async () => {
  adapters.instagram.publish.mockRejectedValue(new Error('refused'));
  await queue(reelItem({ targets: ['instagram'] }));
  expect([kinds(await run()), kinds(await run()), kinds(await run())]).toEqual([{ instagram: 'retrying' }, { instagram: 'retrying' }, { instagram: 'failed' }]);
  expect(await run()).toEqual([]);
  expect(adapters.instagram.publish).toHaveBeenCalledTimes(3);
  expect(await names('queue')).toEqual([]);
});
