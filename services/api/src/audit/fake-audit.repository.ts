import { randomUUID } from 'node:crypto';
import type { AuditEntry, AuditFilter, NewAuditEntry } from './audit.model';
import type { AuditRepository } from './audit.repository';

/** In-memory repository for unit tests. */
export class FakeAuditRepository implements AuditRepository {
  private rows: AuditEntry[] = [];

  async append(entry: NewAuditEntry): Promise<AuditEntry> {
    const row = { ...entry, id: randomUUID(), createdAt: new Date().toISOString() };
    this.rows.push(row);
    return { ...row };
  }

  async list(filter: AuditFilter): Promise<AuditEntry[]> {
    return this.rows
      .filter(
        (r) =>
          (!filter.operatorId || r.operatorId === filter.operatorId) &&
          (!filter.recordType || r.recordType === filter.recordType),
      )
      .map((r) => ({ ...r }))
      .reverse()
      .slice(0, 500);
  }

  async operatorIds(): Promise<string[]> {
    return [...new Set(this.rows.map((r) => r.operatorId))].sort();
  }
}
