import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { operatorOf, type Identity } from '../capacity/identity';
import type { AuditEntry, NewAuditEntry, RecordType } from './audit.model';
import { AUDIT_REPOSITORY, type AuditRepository } from './audit.repository';

export interface AuditInput {
  recordType: RecordType;
  recordLabel: string;
  field: string;
  before: string | null;
  after: string | null;
  /** Only the platform owner may name another operator's record. */
  operatorId?: string;
}

export interface AuditList {
  scope: 'operator' | 'all';
  operators: string[];
  entries: AuditEntry[];
}

@Injectable()
export class AuditService {
  constructor(@Inject(AUDIT_REPOSITORY) private readonly repo: AuditRepository) {}

  record(identity: Identity, input: AuditInput): Promise<AuditEntry> {
    const entry: NewAuditEntry = {
      operatorId: identity.role === 'platform_owner' && input.operatorId ? input.operatorId : operatorOf(identity),
      actorId: identity.userId,
      actorName: identity.userName || identity.userId,
      actorRole: identity.role,
      recordType: input.recordType,
      recordLabel: input.recordLabel,
      field: input.field,
      before: input.before,
      after: input.after,
    };
    return this.repo.append(entry);
  }

  /** An operator admin is always limited to their own operator, whatever the client sends. */
  async list(identity: Identity, query: { recordType?: RecordType; operatorId?: string }): Promise<AuditList> {
    if (identity.role === 'admin') {
      const entries = await this.repo.list({ operatorId: operatorOf(identity), recordType: query.recordType });
      return { scope: 'operator', operators: [operatorOf(identity)], entries };
    }
    if (identity.role !== 'platform_owner') {
      throw new ForbiddenException('Only admins can view the audit trail.');
    }
    const [entries, everything] = await Promise.all([
      this.repo.list({ operatorId: query.operatorId || undefined, recordType: query.recordType }),
      this.repo.list({}),
    ]);
    return { scope: 'all', operators: [...new Set(everything.map((e) => e.operatorId))].sort(), entries };
  }
}
