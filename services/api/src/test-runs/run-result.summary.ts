import type { CriterionResult, Outcome, RunResult, StoredCriterion, StoredRun, StoryResult } from './run-result.model';

function criterionOutcome(c: StoredCriterion): Outcome {
  return c.passed === null ? 'not_run' : c.passed ? 'passed' : 'failed';
}

/**
 * Derives each story's and the run's result. A story fails when any criterion failed, passes when all passed,
 * otherwise it was not run. A run that could not run forces everything to not run: it never counts as a failure.
 */
export function summariseRun(run: StoredRun): RunResult {
  const couldNotRun = run.status === 'could_not_run';
  const stories: StoryResult[] = run.stories.map((s) => {
    const criteria: CriterionResult[] = s.criteria.map((c) => ({
      text: c.text,
      outcome: couldNotRun ? 'not_run' : criterionOutcome(c),
      failureMessage: couldNotRun || c.passed !== false ? null : c.failureMessage,
    }));
    const outcomes = criteria.map((c) => c.outcome);
    const outcome: Outcome = outcomes.includes('failed')
      ? 'failed'
      : outcomes.length > 0 && outcomes.every((o) => o === 'passed')
        ? 'passed'
        : 'not_run';
    return {
      storyKey: s.storyKey,
      title: s.title,
      kind: s.kind,
      outcome,
      passedCount: outcomes.filter((o) => o === 'passed').length,
      criteria,
    };
  });
  const all = stories.flatMap((s) => s.criteria);
  const started = run.startedAt ? Date.parse(run.startedAt) : NaN;
  const finished = Date.parse(run.finishedAt);
  return {
    id: run.id,
    changeId: run.changeId,
    changeTitle: run.changeTitle,
    branch: run.branch,
    status: run.status,
    reason: run.reason,
    finishedAt: run.finishedAt,
    durationMs: Number.isNaN(started) || Number.isNaN(finished) ? null : finished - started,
    counts: {
      storiesPassed: stories.filter((s) => s.outcome === 'passed').length,
      storiesFailed: stories.filter((s) => s.outcome === 'failed').length,
      storiesTotal: stories.length,
      criteriaPassed: all.filter((c) => c.outcome === 'passed').length,
      criteriaFailed: all.filter((c) => c.outcome === 'failed').length,
      criteriaTotal: all.length,
    },
    stories,
  };
}
