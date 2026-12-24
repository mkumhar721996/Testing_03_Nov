import { describe, expect, it, vi } from 'vitest';
import { GithubChangeOutcomePoster } from './github-change-outcome.poster';

const outcome = { repository: 'o/r', sha: 'abc123', changeId: '7', status: 'failed' } as const;

function fakeFetch() {
  return vi.fn(async (_url: string, _init: { method: string; headers: Record<string, string>; body: string }) => ({
    ok: true,
    status: 201,
  }));
}

describe('GithubChangeOutcomePoster', () => {
  it('maps failed to state failure on the commit of the change (AC5)', async () => {
    const fetchFn = fakeFetch();
    await new GithubChangeOutcomePoster(fetchFn, 'fake-token').post(outcome);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/o/r/statuses/abc123');
    expect(init.headers.authorization).toBe('Bearer fake-token');
    const body = JSON.parse(init.body);
    expect(body.state).toBe('failure');
    expect(body.context).toBe('playwright');
  });

  it('maps passed to success and errored to error', async () => {
    const fetchFn = fakeFetch();
    const poster = new GithubChangeOutcomePoster(fetchFn, 'fake-token');
    await poster.post({ ...outcome, status: 'passed' });
    await poster.post({ ...outcome, status: 'errored' });
    expect(fetchFn.mock.calls.map((c) => JSON.parse(c[1].body).state)).toEqual(['success', 'error']);
  });

  it('skips posting when there is no token', async () => {
    const fetchFn = fakeFetch();
    await new GithubChangeOutcomePoster(fetchFn, undefined).post(outcome);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('rejects when GitHub refuses the status', async () => {
    const fetchFn = vi.fn(async () => ({ ok: false, status: 403 }));
    await expect(new GithubChangeOutcomePoster(fetchFn, 'fake-token').post(outcome)).rejects.toThrow('403');
  });
});
