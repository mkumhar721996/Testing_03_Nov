import { describe, expect, it } from 'vitest';
import { classifyFailure } from './triage.classifier';
import type { RerunOutcome } from './triage.model';

const combos: RerunOutcome[][] = [
  ['failed', 'failed'],
  ['failed', 'passed'],
  ['passed', 'failed'],
  ['passed', 'passed'],
];

describe('classifyFailure', () => {
  it('gives exactly one of the three labels for every input (AC1)', () => {
    for (const reruns of combos) {
      for (const featureChanged of [true, false]) {
        expect(['real_defect', 'flaky', 'outdated']).toContain(classifyFailure({ reruns, featureChanged }));
      }
    }
  });

  it('refuses a failure that was never rerun (AC1)', () => {
    expect(() => classifyFailure({ reruns: [], featureChanged: true })).toThrow();
  });

  it('labels flaky when any rerun passes, changed or not (AC2)', () => {
    for (const reruns of combos.slice(1)) {
      for (const featureChanged of [true, false]) {
        expect(classifyFailure({ reruns, featureChanged })).toBe('flaky');
      }
    }
  });

  it('labels outdated when every rerun fails and the feature changed (AC3)', () => {
    expect(classifyFailure({ reruns: ['failed', 'failed'], featureChanged: true })).toBe('outdated');
  });

  it('labels real defect when every rerun fails and the feature did not change (AC4)', () => {
    expect(classifyFailure({ reruns: ['failed', 'failed'], featureChanged: false })).toBe('real_defect');
  });
});
