export const RECORD_TYPES = ['operator_setting', 'staff_account', 'operator_record'] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export interface NewAuditEntry {
  operatorId: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  recordType: RecordType;
  recordLabel: string;
  field: string;
  before: string | null;
  after: string | null;
}

export interface AuditEntry extends NewAuditEntry {
  id: string;
  /** ISO 8601 */
  createdAt: string;
}

export interface AuditFilter {
  operatorId?: string;
  recordType?: RecordType;
}
