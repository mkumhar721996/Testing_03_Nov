import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeTriageRepository } from './fake-triage.repository';
import type { FailedTest, RerunOutcome } from './triage.model';
import type { ChangedFeatures, TestRerunner } from './triage.ports';
import { TriageService } from './triage.service';

const failure = (testId: string, featureId = 'f1'): FailedTest => ({ testId, title: `Title ${testId}`, featureId });

function setup(outcomesFor: (f: FailedTest, call: number) => RerunOutcome, changed: string[] = []) {
  const calls = new Map<string, number>();
  const rerunner: TestRerunner = {
    rerun: vi.fn(async (f: FailedTest) => {
      const n = (calls.get(f.testId) ?? 0) + 1;
      calls.set(f.testId, n);
      return outcomesFor(f, n);
    }),
  };
  const features: ChangedFeatures = { featuresChangedIn: vi.fn(async () => new Set(changed)) };
  const repo = new FakeTriageRepository();
  return { rerunner, features, repo, service: new TriageService(rerunner, features, repo) };
}

afterEach(() => vi.restoreAllMocks());

describe('TriageService', () => {
  it('labels outdated when every rerun fails and the feature changed (AC3)', async () => {
    const { service } = setup(() => 'failed', ['f1']);
    const out = await service.triageRun('r1', 'pc1', [failure('t1')]);
    expect(out.failures[0].label).toBe('outdated');
  });

  it('labels real defect when every rerun fails and the feature is untouched (AC4)', async () => {
    const { service } = setup(() => 'failed', ['other']);
    const out = await service.triageRun('r1', 'pc1', [failure('t1')]);
    expect(out.failures[0].label).toBe('real_defect');
  });

  it('labels each failure with exactly one label and stores it (AC1)', async () => {
    const { service, repo } = setup((f) => (f.testId === 't-flaky' ? 'passed' : 'failed'));
    const out = await service.triageRun('r1', 'pc1', [failure('t-real'), failure('t-flaky')]);
    expect(out.failures.map((f) => f.label)).toEqual(['real_defect', 'flaky']);
    expect(await repo.listFailures('r1')).toEqual(out.failures);
  });

  it('always reruns exactly 2 times, even when the first passes (AC5)', async () => {
    const { service, rerunner } = setup(() => 'passed');
    const out = await service.triageRun('r1', 'pc1', [failure('t1')]);
    expect(rerunner.rerun).toHaveBeenCalledTimes(2);
    expect(out.failures[0].reruns).toBe(2);
    expect(out.failures[0].rerunOutcomes).toEqual(['passed', 'passed']);
  });

  it('loads the changed features once per run', async () => {
    const { service, features } = setup(() => 'failed');
    await service.triageRun('r1', 'pc1', [failure('t1'), failure('t2')]);
    expect(features.featuresChangedIn).toHaveBeenCalledTimes(1);
    expect(features.featuresChangedIn).toHaveBeenCalledWith('pc1');
  });

  it('reports only real defects (AC7)', async () => {
    const { service } = setup((f) => (f.testId === 't-flaky' ? 'passed' : 'failed'));
    const out = await service.triageRun('r1', 'pc1', [failure('t-real'), failure('t-flaky')]);
    expect(out.defectReport.map((f) => f.testId)).toEqual(['t-real']);
  });

  it.each(['flaky', 'outdated'])('does not report a %s failure as a real defect (AC8)', async (label) => {
    const { service } = label === 'flaky' ? setup(() => 'passed') : setup(() => 'failed', ['f1']);
    const out = await service.triageRun('r1', 'pc1', [failure('t1')]);
    expect(out.failures[0].label).toBe(label);
    expect(out.defectReport).toHaveLength(0);
  });

  it('makes no outbound call, so no issue is created for a real defect (AC9)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { service } = setup(() => 'failed');
    const out = await service.triageRun('r1', 'pc1', [failure('t1')]);
    expect(out.defectReport).toHaveLength(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('never throws or carries a gate because failures exist (AC10)', async () => {
    const { service } = setup(() => 'failed');
    const pending = service.triageRun('r1', 'pc1', [failure('t1')]);
    await expect(pending).resolves.toBeDefined();
    expect(Object.keys(await pending)).toEqual(['failures', 'defectReport']);
  });
});
