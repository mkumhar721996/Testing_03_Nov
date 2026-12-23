import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { FixEvidence, FixStatus, NewFix, StoredFix, TestFixRepository } from './test-fix.repository';

interface Row {
  id: string;
  fingerprint: string;
  file: string;
  line: number;
  before_text: string;
  after_text: string;
  evidence: FixEvidence;
  status: FixStatus;
  decided_by: string | null;
  decided_at: Date | null;
  created_at: Date;
}

const COLUMNS =
  'id, fingerprint, file, line, before_text, after_text, evidence, status, decided_by, decided_at, created_at';

function toFix(r: Row): StoredFix {
  return {
    id: r.id,
    fingerprint: r.fingerprint,
    file: r.file,
    line: r.line,
    before: r.before_text,
    after: r.after_text,
    evidence: r.evidence,
    status: r.status,
    decidedBy: r.decided_by,
    decidedAt: r.decided_at,
    createdAt: r.created_at,
  };
}

export class PgTestFixRepository implements TestFixRepository {
  constructor(private readonly pool: Pool) {}

  async propose(p: NewFix): Promise<StoredFix> {
    // The no-op update makes RETURNING yield the existing row, leaving its status untouched.
    const { rows } = await this.pool.query<Row>(
      `INSERT INTO test_fix_proposals (id, fingerprint, file, line, before_text, after_text, evidence)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (fingerprint) DO UPDATE SET fingerprint = test_fix_proposals.fingerprint
       RETURNING ${COLUMNS}`,
      [randomUUID(), p.fingerprint, p.file, p.line, p.before, p.after, JSON.stringify(p.evidence)],
    );
    return toFix(rows[0]);
  }

  async get(id: string): Promise<StoredFix | undefined> {
    const { rows } = await this.pool.query<Row>(`SELECT ${COLUMNS} FROM test_fix_proposals WHERE id = $1`, [id]);
    return rows[0] && toFix(rows[0]);
  }

  async list(status?: FixStatus): Promise<StoredFix[]> {
    const { rows } = await this.pool.query<Row>(
      `SELECT ${COLUMNS} FROM test_fix_proposals WHERE ($1::text IS NULL OR status = $1) ORDER BY created_at, id`,
      [status ?? null],
    );
    return rows.map(toFix);
  }

  async decide(id: string, status: 'approved' | 'rejected', by: string): Promise<StoredFix | undefined> {
    const { rows } = await this.pool.query<Row>(
      `UPDATE test_fix_proposals SET status = $2, decided_by = $3, decided_at = now()
       WHERE id = $1 AND status = 'pending' RETURNING ${COLUMNS}`,
      [id, status, by],
    );
    return rows[0] && toFix(rows[0]);
  }
}
