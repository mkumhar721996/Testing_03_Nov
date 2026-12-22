import type { AuditEntry, AuditFilter, NewAuditEntry } from './audit.model';

export const AUDIT_REPOSITORY = Symbol('AUDIT_REPOSITORY');

/** Append-only: the interface deliberately has no way to change or remove an entry. */
export interface AuditRepository {
  append(entry: NewAuditEntry): Promise<AuditEntry>;
  /** Newest first, capped at 500. */
  list(filter: AuditFilter): Promise<AuditEntry[]>;
  /** Every operator that has at least one entry, sorted. */
  operatorIds(): Promise<string[]>;
}
