import type { CriterionResult, Outcome, RunResult, StoryResult } from './resultsApi'

export const criterion = (text: string, outcome: Outcome, failureMessage: string | null = null): CriterionResult => ({
  text,
  outcome,
  failureMessage,
})

export const story = (over: Partial<StoryResult> & Pick<StoryResult, 'storyKey' | 'title'>): StoryResult => {
  const criteria = over.criteria ?? [criterion('Criterion one', 'passed')]
  return {
    kind: 'web_app',
    outcome: criteria.some((c) => c.outcome === 'failed') ? 'failed' : 'passed',
    passedCount: criteria.filter((c) => c.outcome === 'passed').length,
    criteria,
    ...over,
  }
}

export const finishedRun = (over: Partial<RunResult> = {}): RunResult => ({
  id: 'run-31',
  changeId: '142',
  changeTitle: 'Raise maximum bet to 500 and add cooldown',
  branch: 'feature/bet-limit-500',
  status: 'finished',
  reason: null,
  finishedAt: '2026-12-23T14:12:00.000Z',
  durationMs: 400000,
  counts: { storiesPassed: 1, storiesFailed: 1, storiesTotal: 2, criteriaPassed: 4, criteriaFailed: 1, criteriaTotal: 5 },
  stories: [
    story({
      storyKey: 'STORY-047',
      title: 'Choose a bet within limits',
      kind: 'web_app',
      criteria: [
        criterion('Bet amount above the maximum shows an inline error', 'passed'),
        criterion('Bet amount below the minimum disables Place bet', 'passed'),
        criterion('Slider and number field stay in sync', 'failed', 'Expected field to show 500, found 450'),
      ],
    }),
    story({
      storyKey: 'STORY-058',
      title: 'POST /bets rejects stakes over the limit',
      kind: 'api',
      criteria: [criterion('Stake of 501 returns 422', 'passed'), criterion('Stake of 500 returns 201', 'passed')],
    }),
  ],
  ...over,
})

export const couldNotRunRun = (over: Partial<RunResult> = {}): RunResult => ({
  id: 'run-32',
  changeId: '144',
  changeTitle: 'Update payout copy',
  branch: 'feature/payout-copy',
  status: 'could_not_run',
  reason: 'The test environment did not start: install dependencies stopped with exit code 1.',
  finishedAt: '2026-12-23T15:03:00.000Z',
  durationMs: null,
  counts: { storiesPassed: 0, storiesFailed: 0, storiesTotal: 1, criteriaPassed: 0, criteriaFailed: 0, criteriaTotal: 2 },
  stories: [
    story({
      storyKey: 'STORY-058',
      title: 'POST /bets rejects stakes over the limit',
      kind: 'api',
      outcome: 'not_run',
      passedCount: 0,
      criteria: [criterion('Stake of 501 returns 422', 'not_run'), criterion('Stake of 500 returns 201', 'not_run')],
    }),
  ],
  ...over,
})
