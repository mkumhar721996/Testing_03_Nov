import { describe, expect, it } from 'vitest';
import type { ChangeOutcome, ChangeOutcomePoster } from './change-outcome.poster';
import type { EnvironmentProvisioner, TestEnvironment } from './environment.provisioner';
import { FakeTestRunRepository } from './fake-test-run.repository';
import type { Suite, SuiteOutcome, SuiteRunner } from './suite.runner';
import { TestRunService } from './test-run.service';

class FakeProvisioner implements EnvironmentProvisioner {
  created: string[] = [];
  destroyed: string[] = [];
  envs = new Map<string, TestEnvironment>();
  fail?: Error;
  async create(runId: string): Promise<TestEnvironment> {
    if (this.fail) throw this.fail;
    this.created.push(runId);
    const n = this.created.length;
    const env = { runId, workdir: `/w/${runId}`, databaseUrl: `db://${runId}`, apiPort: 4000 + n, webPort: 5000 + n };
    this.envs.set(runId, env);
    return env;
  }
  async destroy(env: TestEnvironment): Promise<void> {
    this.destroyed.push(env.runId);
  }
}

class FakeSuiteRunner implements SuiteRunner {
  calls: { suite: Suite; env: TestEnvironment }[] = [];
  results: Partial<Record<Suite, SuiteOutcome['result']>> = {};
  gate?: Promise<void>;
  active = 0;
  maxConcurrent = 0;
  async run(suite: Suite, env: TestEnvironment): Promise<SuiteOutcome> {
    this.calls.push({ suite, env });
    this.active++;
    this.maxConcurrent = Math.max(this.maxConcurrent, this.active);
    await (this.gate ?? new Promise((r) => setTimeout(r, 1)));
    this.active--;
    const result = this.results[suite] ?? 'passed';
    return { suite, result, failedTests: result === 'failed' ? 1 : 0 };
  }
}

class FakePoster implements ChangeOutcomePoster {
  posted: ChangeOutcome[] = [];
  async post(o: ChangeOutcome) {
    this.posted.push(o);
  }
}

function setup() {
  const repo = new FakeTestRunRepository();
  const provisioner = new FakeProvisioner();
  const suiteRunner = new FakeSuiteRunner();
  const poster = new FakePoster();
  return { repo, provisioner, suiteRunner, poster, service: new TestRunService(repo, provisioner, suiteRunner, poster) };
}

const onDemand = { trigger: 'on_demand', ref: 'main' } as const;
const change = { trigger: 'change', ref: 'abc123', changeId: '7', repository: 'o/r' } as const;
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('TestRunService', () => {
  it('a full run executes the web suite (AC1)', async () => {
    const { service, suiteRunner } = setup();
    await service.start(onDemand);
    await service.idle();
    expect(suiteRunner.calls).toContainEqual(expect.objectContaining({ suite: 'web' }));
  });

  it('a full run executes the API suite (AC9)', async () => {
    const { service, suiteRunner } = setup();
    await service.start(onDemand);
    await service.idle();
    expect(suiteRunner.calls).toContainEqual(expect.objectContaining({ suite: 'api' }));
    expect(suiteRunner.maxConcurrent).toBe(2);
  });

  it('a finished change run posts its outcome on the change (AC5)', async () => {
    const { service, suiteRunner, poster } = setup();
    suiteRunner.results.web = 'failed';
    await service.start(change);
    await service.idle();
    expect(poster.posted).toEqual([{ repository: 'o/r', sha: 'abc123', changeId: '7', status: 'failed' }]);
  });

  it('an on-demand run posts nothing on a change', async () => {
    const { service, poster } = setup();
    await service.start(onDemand);
    await service.idle();
    expect(poster.posted).toEqual([]);
  });

  it("an on-demand run's outcome is retrievable (AC6)", async () => {
    const { service } = setup();
    const run = await service.start(onDemand);
    expect(run.status).toBe('running');
    await service.idle();
    expect((await service.get(run.id))?.status).toBe('passed');
  });

  it('a second run starts while the first is still running (AC7)', async () => {
    const { service, provisioner, suiteRunner } = setup();
    let release!: () => void;
    suiteRunner.gate = new Promise((r) => (release = r));
    const a = await service.start(onDemand);
    const b = await service.start(onDemand);
    await tick();
    expect(provisioner.created).toEqual([a.id.replaceAll('-', ''), b.id.replaceAll('-', '')]);
    expect(b.id).not.toBe(a.id);
    const [envA, envB] = [...provisioner.envs.values()];
    expect(envA.databaseUrl).not.toBe(envB.databaseUrl);
    release();
    await service.idle();
  });

  it('the first run is not cancelled by a second (AC8)', async () => {
    const { service, provisioner, suiteRunner } = setup();
    let release!: () => void;
    suiteRunner.gate = new Promise((r) => (release = r));
    const a = await service.start(onDemand);
    await service.start(onDemand);
    await tick();
    expect(provisioner.destroyed).toEqual([]);
    release();
    await service.idle();
    expect((await service.get(a.id))?.status).toBe('passed');
    expect(provisioner.destroyed).toContain(a.id.replaceAll('-', ''));
  });

  it('an environment that cannot be created ends errored (AC10)', async () => {
    const { service, provisioner, suiteRunner, poster } = setup();
    provisioner.fail = new Error('no db');
    const run = await service.start(change);
    await service.idle();
    const done = await service.get(run.id);
    expect(done?.status).toBe('errored');
    expect(done?.detail).toBe('no db');
    expect(suiteRunner.calls).toEqual([]);
    expect(poster.posted[0].status).toBe('errored');
  });

  it('a failing test ends the run failed (AC11)', async () => {
    const { service, suiteRunner } = setup();
    suiteRunner.results.web = 'failed';
    const run = await service.start(onDemand);
    await service.idle();
    expect((await service.get(run.id))?.status).toBe('failed');
  });

  it('a suite that could not run makes the run errored', async () => {
    const { service, suiteRunner } = setup();
    suiteRunner.results.web = 'failed';
    suiteRunner.results.api = 'errored';
    const run = await service.start(onDemand);
    await service.idle();
    expect((await service.get(run.id))?.status).toBe('errored');
  });

  it('a failed suite is not run again (AC12)', async () => {
    const { service, suiteRunner } = setup();
    suiteRunner.results.web = 'failed';
    await service.start(onDemand);
    await service.idle();
    expect(suiteRunner.calls.filter((c) => c.suite === 'web')).toHaveLength(1);
  });

  it('a delivery failure does not change the status', async () => {
    const { service, poster } = setup();
    poster.post = async () => {
      throw new Error('github down');
    };
    const run = await service.start(change);
    await service.idle();
    expect((await service.get(run.id))?.status).toBe('passed');
  });

  it('marks runs left running by a crash as errored on start', async () => {
    const { service, repo } = setup();
    await repo.create({ id: 'x', trigger: 'on_demand', ref: 'main', status: 'running', startedAt: new Date() });
    await service.onModuleInit();
    expect((await repo.get('x'))?.detail).toBe('interrupted');
  });
});
