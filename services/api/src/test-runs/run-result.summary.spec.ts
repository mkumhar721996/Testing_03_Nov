import { describe, expect, it } from 'vitest';
import type { StoredRun } from './run-result.model';
import { summariseRun } from './run-result.summary';

const crit = (text: string, passed: boolean | null, failureMessage: string | null = null) => ({
  text,
  passed,
  failureMessage,
});

const finishedRun: StoredRun = {
  id: 'run-31',
  changeId: '142',
  changeTitle: 'Raise maximum bet to 500 and add cooldown',
  branch: 'feature/bet-limit-500',
  status: 'finished',
  reason: null,
  startedAt: '2026-12-23T14:05:20.000Z',
  finishedAt: '2026-12-23T14:12:00.000Z',
  stories: [
    {
      storyKey: 'STORY-047',
      title: 'Choose a bet within limits',
      kind: 'web_app',
      criteria: [
        crit('Bet above the maximum shows an inline error', true),
        crit('Bet below the minimum disables Place bet', true),
        crit('Slider and number field stay in sync', false, 'Expected field to show 500, found 450'),
      ],
    },
    {
      storyKey: 'STORY-051',
      title: 'Place a bet with a valid stake',
      kind: 'web_app',
      criteria: [crit('Place bet confirms', true), crit('Balance drops by the stake', true)],
    },
    {
      storyKey: 'STORY-058',
      title: 'POST /bets rejects stakes over the limit',
      kind: 'api',
      criteria: [crit('Stake of 501 returns 422', true)],
    },
    {
      storyKey: 'STORY-060',
      title: 'GET /limits returns the cooldown',
      kind: 'api',
      criteria: [crit('Returns cooldown seconds', false, 'Field cooldownSeconds missing'), crit('Returns 401', true)],
    },
  ],
};

const blockedRun: StoredRun = {
  ...finishedRun,
  id: 'run-32',
  status: 'could_not_run',
  reason: 'The test environment did not start: install dependencies failed',
  startedAt: null,
  stories: finishedRun.stories.map((s) => ({
    ...s,
    criteria: s.criteria.map((c) => ({ text: c.text, passed: null, failureMessage: null })),
  })),
};

describe('summariseRun', () => {
  it('a story with all criteria passed is passed and one failed criterion fails it', () => {
    expect(summariseRun(finishedRun).stories.map((s) => s.outcome)).toEqual(['failed', 'passed', 'passed', 'failed']);
  });

  it('each criterion carries its own outcome', () => {
    const run = summariseRun(finishedRun);
    expect(run.stories[0].criteria.map((c) => c.outcome)).toEqual(['passed', 'passed', 'failed']);
    expect(run.stories[0].criteria[2].failureMessage).toBe('Expected field to show 500, found 450');
    expect(run.stories[0].passedCount).toBe(2);
  });

  it('counts stories and criteria and derives the duration', () => {
    const run = summariseRun(finishedRun);
    expect(run.counts).toEqual({
      storiesPassed: 2,
      storiesFailed: 2,
      storiesTotal: 4,
      criteriaPassed: 6,
      criteriaFailed: 2,
      criteriaTotal: 8,
    });
    expect(run.durationMs).toBe(400000);
  });

  it('a could-not-run run keeps its reason', () => {
    const run = summariseRun(blockedRun);
    expect(run.status).toBe('could_not_run');
    expect(run.reason).toMatch(/did not start/);
  });

  it('a could-not-run run has no failed story or criterion', () => {
    const run = summariseRun(blockedRun);
    expect(run.stories.every((s) => s.outcome === 'not_run' && s.criteria.every((c) => c.outcome === 'not_run'))).toBe(
      true,
    );
    expect(run.counts.storiesFailed).toBe(0);
    expect(run.counts.criteriaFailed).toBe(0);
    expect(run.counts.storiesPassed).toBe(0);
  });

  it('a could-not-run run never fails even when stored values say failed', () => {
    const odd: StoredRun = {
      ...blockedRun,
      stories: [{ ...finishedRun.stories[0] }],
    };
    const run = summariseRun(odd);
    expect(run.counts.criteriaFailed).toBe(0);
    expect(run.stories[0].criteria.every((c) => c.outcome === 'not_run' && c.failureMessage === null)).toBe(true);
  });

  it('a story with no criteria is not run', () => {
    const run = summariseRun({ ...finishedRun, stories: [{ ...finishedRun.stories[0], criteria: [] }] });
    expect(run.stories[0].outcome).toBe('not_run');
  });
});
