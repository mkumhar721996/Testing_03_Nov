import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgRunResultRepository } from './pg-run-result.repository';
import type { NewRun } from './run-result.model';

const url = process.env.TEST_DATABASE_URL;

const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

const run = (changeId: string, finishedAt: string, over: Partial<NewRun> = {}): NewRun => ({
  changeId,
  changeTitle: 'Raise maximum bet',
  branch: 'feature/x',
  status: 'finished',
  reason: null,
  startedAt: null,
  finishedAt,
  stories: [
    {
      storyKey: 'STORY-1',
      title: 'First',
      kind: 'web_app',
      criteria: [
        { text: 'a', passed: true, failureMessage: null },
        { text: 'b', passed: false, failureMessage: 'boom' },
      ],
    },
    { storyKey: 'STORY-2', title: 'Second', kind: 'api', criteria: [{ text: 'c', passed: true, failureMessage: null }] },
  ],
  ...over,
});

describe.skipIf(!url)('PgRunResultRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgRunResultRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('007_run_results.sql'));
    await pool.query(migration('007_run_results.sql'));
    repo = new PgRunResultRepository(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('records and reads back a run with stories and criteria in order', async () => {
    const change = randomUUID();
    const stored = await repo.record(run(change, '2026-12-23T14:12:00.000Z'));
    const read = await repo.latestForChange(change);
    expect(read).toEqual(stored);
    expect(read?.stories.map((s) => s.storyKey)).toEqual(['STORY-1', 'STORY-2']);
    expect(read?.stories[0].criteria.map((c) => c.text)).toEqual(['a', 'b']);
    expect(read?.stories[0].criteria[1]).toMatchObject({ passed: false, failureMessage: 'boom' });
  });

  it('latestForChange is null for a change with no run', async () => {
    expect(await repo.latestForChange(randomUUID())).toBeNull();
  });

  it('latestPerChange returns one newest run per change', async () => {
    const change = randomUUID();
    await repo.record(run(change, '2030-01-01T10:00:00.000Z', { changeTitle: 'old' }));
    await repo.record(run(change, '2030-01-02T10:00:00.000Z', { changeTitle: 'new' }));
    const all = await repo.latestPerChange();
    const mine = all.filter((r) => r.changeId === change);
    expect(mine).toHaveLength(1);
    expect(mine[0].changeTitle).toBe('new');
    const times = all.map((r) => Date.parse(r.finishedAt));
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('keeps null criterion results of a could_not_run run', async () => {
    const change = randomUUID();
    await repo.record(
      run(change, '2026-12-23T15:03:00.000Z', {
        status: 'could_not_run',
        reason: 'did not start',
        stories: [{ storyKey: 'S', title: 'T', kind: 'api', criteria: [{ text: 'c', passed: null, failureMessage: null }] }],
      }),
    );
    const read = await repo.latestForChange(change);
    expect(read).toMatchObject({ status: 'could_not_run', reason: 'did not start' });
    expect(read?.stories[0].criteria[0].passed).toBeNull();
  });

  it('refuses a could_not_run row without a reason', async () => {
    await expect(
      repo.record(run(randomUUID(), '2026-12-23T15:03:00.000Z', { status: 'could_not_run', reason: null })),
    ).rejects.toThrow();
  });

  it('rolls back all rows when a criterion insert fails', async () => {
    const change = randomUUID();
    const bad = run(change, '2026-12-23T14:12:00.000Z');
    bad.stories[1].criteria[0].text = null as unknown as string;
    await expect(repo.record(bad)).rejects.toThrow();
    expect(await repo.latestForChange(change)).toBeNull();
    const { rows } = await pool.query('SELECT 1 FROM run_result_stories s JOIN run_results r ON r.id = s.run_id WHERE r.change_id = $1', [change]);
    expect(rows).toHaveLength(0);
  });
});
