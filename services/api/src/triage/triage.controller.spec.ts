import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { FakeTriageRepository } from './fake-triage.repository';
import { TriageController } from './triage.controller';
import type { FailureLabel, TriagedFailure } from './triage.model';
import { TRIAGE_REPOSITORY } from './triage.repository';

const row = (testId: string, label: FailureLabel): TriagedFailure => ({
  testId,
  title: `Title ${testId}`,
  featureId: 'f1',
  label,
  reruns: 2,
  rerunOutcomes: ['failed', 'failed'],
});

async function setup() {
  const module = await Test.createTestingModule({
    controllers: [TriageController],
    providers: [{ provide: TRIAGE_REPOSITORY, useClass: FakeTriageRepository }],
  }).compile();
  return { controller: module.get(TriageController), repo: module.get<FakeTriageRepository>(TRIAGE_REPOSITORY) };
}

describe('TriageController', () => {
  it('resolves with the repository alone and lists nothing for an unknown run', async () => {
    const { controller } = await setup();
    expect(await controller.list('none')).toEqual([]);
  });

  it('shows the label and the 2 reruns of a stored failure (AC5, AC6)', async () => {
    const { controller, repo } = await setup();
    await repo.saveFailures('r1', [row('t1', 'flaky')]);
    const body = await controller.list('r1');
    expect(body[0].label).toBe('flaky');
    expect(body[0].reruns).toBe(2);
    expect(body[0].rerunOutcomes).toEqual(['failed', 'failed']);
  });

  it('flags only real defects as reported (AC7, AC8)', async () => {
    const { controller, repo } = await setup();
    await repo.saveFailures('r1', [row('t-real', 'real_defect'), row('t-flaky', 'flaky'), row('t-old', 'outdated')]);
    const body = await controller.list('r1');
    expect(body.find((f) => f.testId === 't-real')?.reportedAsRealDefect).toBe(true);
    expect(body.find((f) => f.testId === 't-flaky')?.reportedAsRealDefect).toBe(false);
    expect(body.find((f) => f.testId === 't-old')?.reportedAsRealDefect).toBe(false);
  });
});
