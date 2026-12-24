export type RunStatus = 'running' | 'passed' | 'failed' | 'errored';
export type RunTrigger = 'on_demand' | 'change';

export interface TestRun {
  id: string;
  trigger: RunTrigger;
  ref: string;
  changeId?: string;
  repository?: string;
  status: RunStatus;
  startedAt: Date;
  finishedAt?: Date;
  detail?: string;
}
