import { describe, expect, it, vi } from 'vitest';
import {
  WORKFLOW_RECEIPT_LINE,
  blockedReceiptBody,
  causeOfMissingReceipt,
  classifyAttempt,
  diagnoseMissingReceipt,
  findBlockedReceipt,
  findReceipt,
  findWorkflowReceipt,
  postLogComment,
  verifyReceipt,
} from './check-triage-receipt.mjs';

const context = { runId: '123', attempt: '2', startedAt: '2026-09-15T14:00:00Z' };
const comment = {
  user: { login: 'github-actions[bot]' },
  created_at: '2026-09-15T14:05:00Z',
  html_url: 'https://github.com/owner/repo/issues/502#issuecomment-9',
  body: 'news-triage-run: 123/2\nconsumed-snapshot: 2026-09-15T120000.md\nstories-reviewed: 67\ntriage-outcome: no-items\nNo candidate cleared the sourcing bar.',
};

describe('News Triage completion receipt', () => {
  it('accepts a current no-items or filed receipt, including Windows line endings', () => {
    expect(findReceipt([comment], context)).toEqual(comment);
    const filed = {
      ...comment,
      body: comment.body.replace('no-items', 'filed').replaceAll('\n', '\r\n'),
    };
    expect(findReceipt([filed], context)).toEqual(filed);
  });

  it('allows a genuinely empty consumed digest without forcing fabricated work', () => {
    const empty = { ...comment, body: comment.body.replace('reviewed: 67', 'reviewed: 0') };
    expect(findReceipt([empty], context)).toEqual(empty);
  });

  it.each([
    { body: comment.body.replace('123/2', '123/1') },
    { body: comment.body.replace('123/2', '124/2') },
    { body: comment.body.replace('no-items', 'blocked') },
    { body: comment.body.replace('consumed-snapshot:', 'suggested-snapshot:') },
    { body: comment.body.replace('stories-reviewed: 67', 'stories-reviewed: unknown') },
    { body: `Here is a proposed receipt: ${comment.body}` },
    { user: { login: 'unrelated-user' } },
    { created_at: '2026-09-15T13:00:00Z' },
    { created_at: 'invalid' },
  ])('rejects stale, incomplete, blocked or untrusted output: %j', (patch) => {
    expect(findReceipt([{ ...comment, ...patch }], context)).toBeUndefined();
  });

  it('still fails a blocked run, but names the upstream digest instead of a missing receipt', async () => {
    const blocked = { ...comment, body: comment.body.replace('no-items', 'blocked') };
    expect(findBlockedReceipt([blocked], context)).toEqual(blocked);
    expect(findBlockedReceipt([comment], context)).toBeUndefined();
    const api = vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce([blocked]);
    await expect(verifyReceipt({ ...context, repo: 'owner/repo', api })).rejects.toThrow(
      /triage-outcome: blocked[\s\S]*news-worker ingest/,
    );
  });

  it('checks later comment pages and the current attempt start', async () => {
    const api = vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce(Array.from({ length: 100 }, () => ({ body: 'unrelated' })))
      .mockResolvedValueOnce([comment]);
    expect(await verifyReceipt({ ...context, repo: 'owner/repo', api })).toEqual(comment);
    expect(api.mock.calls[0][0]).toBe('/repos/owner/repo/actions/runs/123/attempts/2');
    expect(api.mock.calls[2][0]).toContain('page=2');
    expect(api.mock.calls[1][0]).toContain('since=2026-09-15T14%3A00%3A00Z');
  });

  it('fails closed for a silent run and does not loop after the final page', async () => {
    const api = vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce([]);
    await expect(verifyReceipt({ ...context, repo: 'owner/repo', api })).rejects.toThrow(
      'no completed receipt',
    );
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('propagates API failures instead of treating them as empty successful runs', async () => {
    const api = vi.fn().mockRejectedValue(new Error('HTTP 403'));
    await expect(verifyReceipt({ ...context, repo: 'owner/repo', api })).rejects.toThrow(
      'HTTP 403',
    );
  });

  it('rejects missing identity before querying GitHub', async () => {
    const api = vi.fn();
    await expect(verifyReceipt({ ...context, repo: 'owner/repo', runId: '', api })).rejects.toThrow(
      'numeric run ID',
    );
    expect(api).not.toHaveBeenCalled();
  });
});

describe('a run whose session left no receipt at all', () => {
  const jobs = (conclusion: string | null, name = 'Run News Triage — news_story to intake issues') => ({
    jobs: [
      { name: 'run / run-routine', conclusion: 'success', steps: [{ name, conclusion }] },
    ],
  });

  it('names a green silent exit as the session layer, and writes a receipt for it', () => {
    const diagnosis = diagnoseMissingReceipt(jobs('success').jobs);
    expect(diagnosis.writeReceipt).toBe(true);
    expect(diagnosis.cause).toMatch(/silent exit inside the session/);
    expect(diagnosis.cause).not.toMatch(/digest failure.$/);
  });

  it('names a failed session step without blaming the digest', () => {
    const diagnosis = diagnoseMissingReceipt(jobs('failure').jobs);
    expect(diagnosis.writeReceipt).toBe(true);
    expect(diagnosis.cause).toMatch(/session step ended `failure`/);
  });

  it.each([
    ['a paused routine', jobs('skipped').jobs, /pause\/weekly-limit guard/],
    ['a step name it cannot find', jobs('success', 'Run Something Else').jobs, /no News Triage session step/],
    ['no jobs at all', [], /exposed no routine job/],
  ])('writes no receipt when no triage ran: %s', (_label, payload, expected) => {
    const diagnosis = diagnoseMissingReceipt(payload);
    expect(diagnosis.writeReceipt).toBe(false);
    expect(diagnosis.cause).toMatch(expected);
  });

  it('degrades to "unknown layer" instead of throwing when the jobs API fails', async () => {
    const api = vi.fn().mockRejectedValue(new Error('HTTP 403'));
    const diagnosis = await causeOfMissingReceipt({ ...context, repo: 'owner/repo', api });
    expect(diagnosis).toEqual({
      writeReceipt: false,
      cause: expect.stringContaining('HTTP 403'),
    });
    expect(api.mock.calls[0][0]).toBe('/repos/owner/repo/actions/runs/123/attempts/2/jobs?per_page=100');
  });

  it('writes a receipt that keeps the run red and can never read as completed triage', () => {
    const body = blockedReceiptBody({
      repo: 'owner/repo',
      runId: '123',
      attempt: '2',
      cause: 'The session ended `success` and still posted nothing.',
      now: new Date('2026-12-03T17:13:00Z'),
    });
    const workflowReceipt = { ...comment, body };
    expect(findWorkflowReceipt([workflowReceipt], context)).toEqual(workflowReceipt);
    // It carries the attempt marker, so a later re-read attributes it — but it
    // is neither a pass nor a model-written `blocked` receipt.
    expect(body).toContain('news-triage-run: 123/2');
    expect(body).toContain(WORKFLOW_RECEIPT_LINE);
    expect(body).not.toMatch(/^consumed-snapshot:/m);
    expect(body).not.toMatch(/^stories-reviewed:/m);
    expect(findReceipt([workflowReceipt], context)).toBeUndefined();
    expect(findBlockedReceipt([workflowReceipt], context)).toBeUndefined();
  });

  it('reports the workflow receipt as the session layer on a later read, still failing', async () => {
    const workflowReceipt = {
      ...comment,
      body: blockedReceiptBody({ repo: 'owner/repo', runId: '123', attempt: '2', cause: 'silent.' }),
    };
    const api = vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce([workflowReceipt]);
    expect(await classifyAttempt({ ...context, repo: 'owner/repo', api })).toMatchObject({
      status: 'workflow-blocked',
    });
    await expect(verifyReceipt({ ...context, repo: 'owner/repo', api: vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce([workflowReceipt]) })).rejects.toThrow(
      /left no receipt of its own[\s\S]*not the digest/,
    );
  });

  it('a real model `blocked` receipt still outranks a workflow one', async () => {
    const modelBlocked = { ...comment, body: comment.body.replace('no-items', 'blocked') };
    const workflowReceipt = {
      ...comment,
      body: blockedReceiptBody({ repo: 'owner/repo', runId: '123', attempt: '2', cause: 'silent.' }),
    };
    const api = vi
      .fn()
      .mockResolvedValueOnce({ run_started_at: context.startedAt })
      .mockResolvedValueOnce([workflowReceipt, modelBlocked]);
    expect(await classifyAttempt({ ...context, repo: 'owner/repo', api })).toMatchObject({
      status: 'blocked',
      receipt: modelBlocked,
    });
  });

  it('posts the receipt to #502 and surfaces a non-2xx instead of swallowing it', async () => {
    const request = vi.fn().mockResolvedValue({ status: 201, text: '{"html_url":"u"}' });
    expect(await postLogComment({ repo: 'owner/repo', body: 'b', token: 't', request })).toEqual({
      html_url: 'u',
    });
    expect(request.mock.calls[0][0]).toBe('https://api.github.com/repos/owner/repo/issues/502/comments');
    expect(request.mock.calls[0][1]).toMatchObject({ method: 'POST', body: '{"body":"b"}' });

    const denied = vi.fn().mockResolvedValue({ status: 403, text: 'Resource not accessible' });
    await expect(postLogComment({ repo: 'owner/repo', body: 'b', token: 't', request: denied })).rejects.toThrow(
      /403 Resource not accessible/,
    );
    await expect(postLogComment({ repo: 'owner/repo', body: 'b', token: '', request })).rejects.toThrow(
      /no GH_TOKEN/,
    );
  });
});
