import { Logger } from '@nestjs/common';
import type { ChangeOutcome, ChangeOutcomePoster } from './change-outcome.poster';

type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

const STATE = { passed: 'success', failed: 'failure', errored: 'error' } as const;

/** Posts the outcome as a GitHub commit status on the head commit of the proposed change. */
export class GithubChangeOutcomePoster implements ChangeOutcomePoster {
  private readonly log = new Logger(GithubChangeOutcomePoster.name);

  constructor(
    private readonly fetchFn: FetchFn = fetch,
    private readonly token: string | undefined = process.env.GITHUB_TOKEN,
  ) {}

  async post({ repository, sha, changeId, status }: ChangeOutcome): Promise<void> {
    if (!this.token) {
      this.log.warn(`GITHUB_TOKEN is not set; outcome ${status} of change ${changeId} not posted`);
      return;
    }
    const res = await this.fetchFn(`https://api.github.com/repos/${repository}/statuses/${sha}`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.token}`,
        accept: 'application/vnd.github+json',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ state: STATE[status], context: 'playwright', description: `Playwright run ${status}` }),
    });
    if (!res.ok) throw new Error(`GitHub refused the commit status: HTTP ${res.status}`);
  }
}
