import { describe, expect, it } from 'vitest';
import { validateNewRun } from './run-result.validation';

const finished = (over: Record<string, unknown> = {}) => ({
  changeTitle: 'Raise maximum bet',
  branch: 'feature/x',
  status: 'finished',
  finishedAt: '2026-12-23T14:12:00.000Z',
  stories: [
    { storyKey: 'STORY-047', title: 'Choose a bet', kind: 'web_app', criteria: [{ text: 'Shows error', passed: true }] },
  ],
  ...over,
});

const blocked = (over: Record<string, unknown> = {}) => ({
  changeTitle: 'Raise maximum bet',
  status: 'could_not_run',
  reason: 'The test environment did not start',
  finishedAt: '2026-12-23T15:03:00.000Z',
  stories: [{ storyKey: 'STORY-047', title: 'Choose a bet', kind: 'api', criteria: [{ text: 'Shows error' }] }],
  ...over,
});

describe('validateNewRun', () => {
  it('accepts kind web_app', () => {
    const r = validateNewRun('142', finished());
    expect(r.ok && r.value.stories[0].kind).toBe('web_app');
  });

  it('accepts kind api and rejects kind mobile', () => {
    const api = finished({ stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: 'c', passed: false }] }] });
    expect(validateNewRun('142', api).ok).toBe(true);
    const mobile = finished({ stories: [{ storyKey: 'S', title: 'T', kind: 'mobile', criteria: [{ text: 'c', passed: true }] }] });
    expect(validateNewRun('142', mobile).ok).toBe(false);
  });

  it('accepts a could_not_run run with a reason and no results', () => {
    const r = validateNewRun('142', blocked());
    expect(r.ok && r.value.stories[0].criteria[0].passed).toBeNull();
  });

  it('rejects could_not_run without a reason', () => {
    expect(validateNewRun('142', blocked({ reason: '  ' })).ok).toBe(false);
    expect(validateNewRun('142', blocked({ reason: undefined })).ok).toBe(false);
  });

  it('rejects a passed value on a could_not_run run', () => {
    const body = blocked({
      stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: 'c', passed: false }] }],
    });
    expect(validateNewRun('142', body).ok).toBe(false);
  });

  it('rejects an unknown status', () => {
    expect(validateNewRun('142', finished({ status: 'failed' })).ok).toBe(false);
  });

  it('rejects a finished criterion without a boolean passed', () => {
    const body = finished({ stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: 'c' }] }] });
    expect(validateNewRun('142', body).ok).toBe(false);
  });

  it('rejects empty criterion text, a missing title and a bad finishedAt', () => {
    const body = finished({
      changeTitle: '',
      finishedAt: 'yesterday',
      stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: ' ', passed: true }] }],
    });
    const r = validateNewRun('142', body);
    expect(r.ok).toBe(false);
    expect(!r.ok && Object.keys(r.errors)).toEqual(expect.arrayContaining(['changeTitle', 'finishedAt']));
  });
});
