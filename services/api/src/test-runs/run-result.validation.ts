import type { NewRun, RunStatus, StoredCriterion, StoredStory, StoryKind } from './run-result.model';

const STATUSES: RunStatus[] = ['finished', 'could_not_run'];
const KINDS: StoryKind[] = ['web_app', 'api'];

function text(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

function isTimestamp(v: unknown): v is string {
  return typeof v === 'string' && !Number.isNaN(Date.parse(v));
}

function record(v: unknown): Record<string, unknown> {
  return (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
}

/** Checks a run posted by the test agent; a could-not-run run must carry a reason and no criterion results. */
export function validateNewRun(
  changeId: string,
  input: unknown,
): { ok: true; value: NewRun } | { ok: false; errors: Record<string, string> } {
  const body = record(input);
  const errors: Record<string, string> = {};
  const status = STATUSES.find((s) => s === body.status);
  const couldNotRun = status === 'could_not_run';
  const reason = text(body.reason);

  if (!text(changeId)) errors.changeId = 'Give the proposed change id';
  if (!text(body.changeTitle)) errors.changeTitle = 'Give the proposed change title';
  if (!status) errors.status = 'Status must be finished or could_not_run';
  if (couldNotRun && !reason) errors.reason = 'A run that could not run needs a reason';
  if (!isTimestamp(body.finishedAt)) errors.finishedAt = 'Give the finish time as an ISO timestamp';
  if (body.startedAt !== undefined && body.startedAt !== null && !isTimestamp(body.startedAt)) {
    errors.startedAt = 'Give the start time as an ISO timestamp';
  }
  if (!Array.isArray(body.stories)) errors.stories = 'Give the stories of the run';

  const stories: StoredStory[] = [];
  (Array.isArray(body.stories) ? body.stories : []).forEach((raw, i) => {
    const s = record(raw);
    const kind = KINDS.find((k) => k === s.kind);
    if (!text(s.storyKey)) errors[`stories[${i}].storyKey`] = 'Give the story key';
    if (!text(s.title)) errors[`stories[${i}].title`] = 'Give the story title';
    if (!kind) errors[`stories[${i}].kind`] = 'Kind must be web_app or api';
    if (!Array.isArray(s.criteria)) errors[`stories[${i}].criteria`] = 'Give the criteria of the story';
    const criteria: StoredCriterion[] = [];
    (Array.isArray(s.criteria) ? s.criteria : []).forEach((rawC, j) => {
      const c = record(rawC);
      const at = `stories[${i}].criteria[${j}]`;
      if (!text(c.text)) errors[`${at}.text`] = 'Give the criterion text';
      if (couldNotRun && c.passed !== undefined && c.passed !== null) {
        errors[`${at}.passed`] = 'A run that could not run has no pass or fail results';
      } else if (!couldNotRun && typeof c.passed !== 'boolean') {
        errors[`${at}.passed`] = 'Say whether the criterion passed';
      }
      const failureMessage = text(c.failureMessage);
      criteria.push({
        text: text(c.text),
        passed: couldNotRun ? null : c.passed === true ? true : c.passed === false ? false : null,
        failureMessage: !couldNotRun && c.passed === false && failureMessage ? failureMessage : null,
      });
    });
    stories.push({ storyKey: text(s.storyKey), title: text(s.title), kind: kind ?? 'web_app', criteria });
  });

  if (Object.keys(errors).length || !status) return { ok: false, errors };
  return {
    ok: true,
    value: {
      changeId: text(changeId),
      changeTitle: text(body.changeTitle),
      branch: text(body.branch) || null,
      status,
      reason: couldNotRun ? reason : null,
      startedAt: isTimestamp(body.startedAt) ? body.startedAt : null,
      finishedAt: body.finishedAt as string,
      stories,
    },
  };
}
