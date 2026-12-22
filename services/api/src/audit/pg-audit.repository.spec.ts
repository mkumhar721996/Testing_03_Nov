import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { NewAuditEntry } from './audit.model';
import { PgAuditRepository } from './pg-audit.repository';

const url = process.env.TEST_DATABASE_URL;
const migration = readFileSync(join(__dirname, '../../migrations/006_audit_entries.sql'), 'utf8');

const entry = (operatorId: string, over: Partial<NewAuditEntry> = {}): NewAuditEntry => ({
  operatorId,
  actorId: 'a1',
  actorName: 'Marta Silva',
  actorRole: 'admin',
  recordType: 'operator_setting',
  recordLabel: 'Slot capacity',
  field: 'Visit limit',
  before: null,
  after: '5',
  ...over,
});

describe.skipIf(!url)('PgAuditRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgAuditRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration);
    await pool.query(migration);
    repo = new PgAuditRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('scopes by operator, newest first, and narrows by record type', async () => {
    const a = `opA-${randomUUID()}`;
    const b = `opB-${randomUUID()}`;
    await repo.append(entry(a, { after: '1' }));
    await repo.append(entry(a, { after: '2', recordType: 'staff_account' }));
    await repo.append(entry(b));
    const rows = await repo.list({ operatorId: a });
    expect(rows.map((r) => r.after)).toEqual(['2', '1']);
    expect(rows.every((r) => r.operatorId === a)).toBe(true);
    expect(await repo.list({ operatorId: a, recordType: 'staff_account' })).toHaveLength(1);
  });

  it('refuses UPDATE, DELETE and TRUNCATE and keeps the row (AC5, AC6)', async () => {
    const op = `op-${randomUUID()}`;
    await repo.append(entry(op));
    await expect(pool.query('UPDATE audit_entries SET actor_name = $1', ['x'])).rejects.toThrow();
    await expect(pool.query('DELETE FROM audit_entries')).rejects.toThrow();
    await expect(pool.query('TRUNCATE audit_entries')).rejects.toThrow();
    expect(await repo.list({ operatorId: op })).toMatchObject([{ actorName: 'Marta Silva' }]);
  });
});
