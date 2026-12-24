import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CHANGE_OUTCOME_POSTER, type ChangeOutcomePoster } from './change-outcome.poster';
import { ENVIRONMENT_PROVISIONER, type EnvironmentProvisioner, type TestEnvironment } from './environment.provisioner';
import { SUITE_RUNNER, type SuiteRunner } from './suite.runner';
import type { RunStatus, RunTrigger, TestRun } from './test-run.model';
import { TEST_RUN_REPOSITORY, type TestRunRepository } from './test-run.repository';

export interface StartRunRequest {
  trigger: RunTrigger;
  ref: string;
  changeId?: string;
  repository?: string;
}

type FinalStatus = Exclude<RunStatus, 'running'>;

/**
 * Every run gets its own environment and is never queued, limited or cancelled: `start` holds no lock or
 * shared state, so a second request starts immediately and leaves the first untouched.
 */
@Injectable()
export class TestRunService implements OnModuleInit {
  private readonly log = new Logger(TestRunService.name);
  private readonly inFlight = new Set<Promise<void>>();

  constructor(
    @Inject(TEST_RUN_REPOSITORY) private readonly runs: TestRunRepository,
    @Inject(ENVIRONMENT_PROVISIONER) private readonly provisioner: EnvironmentProvisioner,
    @Inject(SUITE_RUNNER) private readonly suiteRunner: SuiteRunner,
    @Inject(CHANGE_OUTCOME_POSTER) private readonly poster: ChangeOutcomePoster,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.runs.failInterrupted();
  }

  async start(req: StartRunRequest): Promise<TestRun> {
    const run: TestRun = { id: randomUUID(), ...req, status: 'running', startedAt: new Date() };
    await this.runs.create(run);
    const execution: Promise<void> = this.execute(run)
      .catch((err) => this.log.error(`run ${run.id} could not be finished: ${err}`))
      .finally(() => this.inFlight.delete(execution));
    this.inFlight.add(execution);
    return run;
  }

  get(id: string): Promise<TestRun | null> {
    return this.runs.get(id);
  }

  /** Test hook: resolves once every run started so far has finished. */
  async idle(): Promise<void> {
    while (this.inFlight.size > 0) await Promise.all([...this.inFlight]);
  }

  private async execute(run: TestRun): Promise<void> {
    let status: FinalStatus = 'errored';
    let detail: string | undefined;
    let env: TestEnvironment | undefined;
    try {
      env = await this.provisioner.create(run.id.replaceAll('-', ''), run.ref);
      const outcomes = await Promise.all([this.suiteRunner.run('web', env), this.suiteRunner.run('api', env)]);
      if (outcomes.some((o) => o.result === 'errored')) status = 'errored';
      else if (outcomes.some((o) => o.result === 'failed')) status = 'failed';
      else status = 'passed';
      detail = outcomes
        .filter((o) => o.result !== 'passed')
        .map((o) => `${o.suite}: ${o.result}${o.detail ? ` (${o.detail})` : ''}`)
        .join('; ') || undefined;
    } catch (err) {
      detail = err instanceof Error ? err.message : String(err);
    } finally {
      if (env) await this.provisioner.destroy(env).catch((e) => this.log.error(`destroy failed: ${e}`));
    }
    await this.runs.finish(run.id, status, detail);
    await this.deliver(run, status);
  }

  private async deliver(run: TestRun, status: FinalStatus): Promise<void> {
    if (run.trigger !== 'change' || !run.repository || !run.changeId) return;
    try {
      await this.poster.post({ repository: run.repository, sha: run.ref, changeId: run.changeId, status });
    } catch (err) {
      this.log.error(`could not post the outcome of run ${run.id}: ${err}`);
    }
  }
}
