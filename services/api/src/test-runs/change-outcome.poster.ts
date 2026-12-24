import type { RunStatus } from './test-run.model';

export interface ChangeOutcome {
  repository: string;
  sha: string;
  changeId: string;
  status: Exclude<RunStatus, 'running'>;
}

export interface ChangeOutcomePoster {
  post(outcome: ChangeOutcome): Promise<void>;
}

export const CHANGE_OUTCOME_POSTER = Symbol('CHANGE_OUTCOME_POSTER');
