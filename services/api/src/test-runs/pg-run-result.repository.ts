import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { NewRun, StoredRun, StoryKind } from './run-result.model';
import type { RunResultRepository } from './run-result.repository';

interface RunRow {
  id: string;
  changeId: string;
  changeTitle: string;
  branch: string | null;
  status: StoredRun['status'];
  reason: string | null;
  startedAt: string | null;
  finishedAt: string;
}

const RUN_COLUMNS = `id, change_id AS "changeId", change_title AS "changeTitle", branch, status, reason,
  to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "startedAt",
  to_char(finished_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "finishedAt"`;

export class PgRunResultRepository implements RunResultRepository {
  constructor(private readonly pool: Pool) {}

  async record(input: NewRun): Promise<StoredRun> {
    const id = randomUUID();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO run_results (id, change_id, change_title, branch, status, reason, started_at, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [id, input.changeId, input.changeTitle, input.branch, input.status, input.reason, input.startedAt, input.finishedAt],
      );
      for (const [i, s] of input.stories.entries()) {
        const storyId = randomUUID();
        await client.query(
          `INSERT INTO run_result_stories (id, run_id, story_key, title, kind, position) VALUES ($1, $2, $3, $4, $5, $6)`,
          [storyId, id, s.storyKey, s.title, s.kind, i],
        );
        for (const [j, c] of s.criteria.entries()) {
          await client.query(
            `INSERT INTO run_result_criteria (id, story_id, text, position, passed, failure_message)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [randomUUID(), storyId, c.text, j, c.passed, c.failureMessage],
          );
        }
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
    const stored = await this.load([id]);
    return stored[0];
  }

  async latestForChange(changeId: string): Promise<StoredRun | null> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT id FROM run_results WHERE change_id = $1 ORDER BY finished_at DESC LIMIT 1',
      [changeId],
    );
    if (!rows.length) return null;
    return (await this.load([rows[0].id]))[0];
  }

  async latestPerChange(): Promise<StoredRun[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM (
         SELECT DISTINCT ON (change_id) id, finished_at FROM run_results ORDER BY change_id, finished_at DESC
       ) latest ORDER BY finished_at DESC`,
    );
    return this.load(rows.map((r) => r.id));
  }

  /** Reads the runs with their stories and criteria ordered by position, keeping the order of `ids`. */
  private async load(ids: string[]): Promise<StoredRun[]> {
    if (!ids.length) return [];
    const runs = await this.pool.query<RunRow>(`SELECT ${RUN_COLUMNS} FROM run_results WHERE id = ANY($1::uuid[])`, [ids]);
    const stories = await this.pool.query<{
      id: string;
      runId: string;
      storyKey: string;
      title: string;
      kind: StoryKind;
    }>(
      `SELECT id, run_id AS "runId", story_key AS "storyKey", title, kind
       FROM run_result_stories WHERE run_id = ANY($1::uuid[]) ORDER BY position`,
      [ids],
    );
    const criteria = await this.pool.query<{
      storyId: string;
      text: string;
      passed: boolean | null;
      failureMessage: string | null;
    }>(
      `SELECT story_id AS "storyId", text, passed, failure_message AS "failureMessage"
       FROM run_result_criteria WHERE story_id IN (SELECT id FROM run_result_stories WHERE run_id = ANY($1::uuid[]))
       ORDER BY position`,
      [ids],
    );
    const byRun = new Map(runs.rows.map((r) => [r.id, { ...r, stories: [] } as StoredRun]));
    const byStory = new Map<string, StoredRun['stories'][number]>();
    for (const s of stories.rows) {
      const story = { storyKey: s.storyKey, title: s.title, kind: s.kind, criteria: [] };
      byStory.set(s.id, story);
      byRun.get(s.runId)?.stories.push(story);
    }
    for (const c of criteria.rows) {
      byStory.get(c.storyId)?.criteria.push({ text: c.text, passed: c.passed, failureMessage: c.failureMessage });
    }
    return ids.map((id) => byRun.get(id)).filter((r): r is StoredRun => r !== undefined);
  }
}
