import type { TestEnvironment } from './environment.provisioner';

export type Suite = 'web' | 'api';
export type SuiteOutcome = {
  suite: Suite;
  result: 'passed' | 'failed' | 'errored';
  failedTests: number;
  detail?: string;
};

export interface SuiteRunner {
  run(suite: Suite, env: TestEnvironment): Promise<SuiteOutcome>;
}

export const SUITE_RUNNER = Symbol('SUITE_RUNNER');
