import { randomUUID } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { IngestGuard } from './ingest.guard';
import type { NewRun, StoredRun } from './run-result.model';
import { RUN_RESULT_REPOSITORY, type RunResultRepository } from './run-result.repository';
import { RunResultsController } from './run-results.controller';

function fakeRepo(): RunResultRepository {
  const runs: StoredRun[] = [];
  return {
    record: async (input: NewRun) => {
      const stored = { id: randomUUID(), ...input };
      runs.push(stored);
      return stored;
    },
    latestForChange: async (changeId) =>
      runs.filter((r) => r.changeId === changeId).sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))[0] ?? null,
    latestPerChange: async () => {
      const latest = new Map<string, StoredRun>();
      for (const r of runs) {
        const cur = latest.get(r.changeId);
        if (!cur || r.finishedAt > cur.finishedAt) latest.set(r.changeId, r);
      }
      return [...latest.values()].sort((a, b) => b.finishedAt.localeCompare(a.finishedAt));
    },
  };
}

async function build() {
  const moduleRef = await Test.createTestingModule({
    controllers: [RunResultsController],
    providers: [IngestGuard, { provide: RUN_RESULT_REPOSITORY, useValue: fakeRepo() }],
  }).compile();
  return moduleRef.get(RunResultsController);
}

const body = (kind: 'web_app' | 'api', finishedAt = '2026-12-23T14:12:00.000Z') => ({
  changeTitle: 'Raise maximum bet',
  branch: 'feature/x',
  status: 'finished',
  startedAt: '2026-12-23T14:10:00.000Z',
  finishedAt,
  stories: [
    {
      storyKey: 'STORY-1',
      title: 'A story',
      kind,
      criteria: [
        { text: 'ok', passed: true },
        { text: 'bad', passed: false, failureMessage: 'boom' },
      ],
    },
  ],
});

describe('RunResultsController', () => {
  it('GET proposed-changes/:changeId/runs/latest returns the latest run with stories and criteria', async () => {
    const c = await build();
    await c.ingest('142', body('web_app'));
    const run = await c.latest('142');
    expect(run.stories[0].outcome).toBe('failed');
    expect(run.stories[0].criteria.map((x) => x.outcome)).toEqual(['passed', 'failed']);
    expect(run.counts.criteriaFailed).toBe(1);
  });

  it('GET proposed-changes/:changeId/runs/latest returns 404 when the change has no run', async () => {
    const c = await build();
    await expect(c.latest('none')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('POST then GET keeps a web_app story', async () => {
    const c = await build();
    await c.ingest('1', body('web_app'));
    expect((await c.latest('1')).stories[0].kind).toBe('web_app');
  });

  it('POST then GET keeps an api story', async () => {
    const c = await build();
    await c.ingest('1', body('api'));
    expect((await c.latest('1')).stories[0].kind).toBe('api');
  });

  it('POST of a could_not_run run is shown without a failure', async () => {
    const c = await build();
    await c.ingest('1', {
      changeTitle: 'T',
      status: 'could_not_run',
      reason: 'did not start',
      finishedAt: '2026-12-23T15:00:00.000Z',
      stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: 'c' }] }],
    });
    const run = await c.latest('1');
    expect(run).toMatchObject({ status: 'could_not_run', reason: 'did not start' });
    expect(run.counts.storiesFailed).toBe(0);
    expect(run.stories[0].criteria[0].outcome).toBe('not_run');
  });

  it('POST rejects an invalid run with 400 and the errors', async () => {
    const c = await build();
    await expect(c.ingest('1', { status: 'could_not_run' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('GET run-results/latest returns one run per proposed change, newest first', async () => {
    const c = await build();
    await c.ingest('a', body('api', '2026-12-22T10:00:00.000Z'));
    await c.ingest('a', body('api', '2026-12-22T11:00:00.000Z'));
    await c.ingest('b', body('web_app', '2026-12-23T10:00:00.000Z'));
    const runs = await c.latestPerChange();
    expect(runs.map((r) => r.changeId)).toEqual(['b', 'a']);
    expect(runs[1].finishedAt).toBe('2026-12-22T11:00:00.000Z');
  });
});
