import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { AuditEntry, AuditFilter, NewAuditEntry } from './audit.model';
import type { AuditRepository } from './audit.repository';

const COLUMNS = `id, operator_id AS "operatorId", actor_id AS "actorId", actor_name AS "actorName",
  actor_role AS "actorRole", record_type AS "recordType", record_label AS "recordLabel", field,
  before_value AS "before", after_value AS "after", to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

export class PgAuditRepository implements AuditRepository {
  constructor(private readonly pool: Pool) {}

  async append(e: NewAuditEntry): Promise<AuditEntry> {
    const { rows } = await this.pool.query<AuditEntry>(
      `INSERT INTO audit_entries
         (id, operator_id, actor_id, actor_name, actor_role, record_type, record_label, field, before_value, after_value)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${COLUMNS}`,
      [randomUUID(), e.operatorId, e.actorId, e.actorName, e.actorRole, e.recordType, e.recordLabel, e.field, e.before, e.after],
    );
    return rows[0];
  }

  async list(filter: AuditFilter): Promise<AuditEntry[]> {
    const { rows } = await this.pool.query<AuditEntry>(
      `SELECT ${COLUMNS} FROM audit_entries
       WHERE ($1::text IS NULL OR operator_id = $1) AND ($2::text IS NULL OR record_type = $2)
       ORDER BY created_at DESC, id DESC LIMIT 500`,
      [filter.operatorId ?? null, filter.recordType ?? null],
    );
    return rows;
  }

  async operatorIds(): Promise<string[]> {
    const { rows } = await this.pool.query<{ operator_id: string }>(
      'SELECT DISTINCT operator_id FROM audit_entries ORDER BY operator_id',
    );
    return rows.map((r) => r.operator_id);
  }
}
