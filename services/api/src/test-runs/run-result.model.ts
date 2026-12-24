export type StoryKind = 'web_app' | 'api';
export type Outcome = 'passed' | 'failed' | 'not_run';
export type RunStatus = 'finished' | 'could_not_run';

export interface CriterionResult {
  text: string;
  outcome: Outcome;
  failureMessage: string | null;
}

export interface StoryResult {
  storyKey: string;
  title: string;
  kind: StoryKind;
  outcome: Outcome;
  passedCount: number;
  criteria: CriterionResult[];
}

export interface RunResult {
  id: string;
  changeId: string;
  changeTitle: string;
  branch: string | null;
  status: RunStatus;
  reason: string | null;
  finishedAt: string;
  durationMs: number | null;
  counts: {
    storiesPassed: number;
    storiesFailed: number;
    criteriaPassed: number;
    criteriaFailed: number;
    criteriaTotal: number;
    storiesTotal: number;
  };
  stories: StoryResult[];
}

/** A criterion as stored: `passed` is null when it was not run (always so for a could-not-run run). */
export interface StoredCriterion {
  text: string;
  passed: boolean | null;
  failureMessage: string | null;
}

export interface StoredStory {
  storyKey: string;
  title: string;
  kind: StoryKind;
  criteria: StoredCriterion[];
}

export interface StoredRun {
  id: string;
  changeId: string;
  changeTitle: string;
  branch: string | null;
  status: RunStatus;
  reason: string | null;
  startedAt: string | null;
  finishedAt: string;
  stories: StoredStory[];
}

export interface NewRun {
  changeId: string;
  changeTitle: string;
  branch: string | null;
  status: RunStatus;
  reason: string | null;
  startedAt: string | null;
  finishedAt: string;
  stories: StoredStory[];
}
