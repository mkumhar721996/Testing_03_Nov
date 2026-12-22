import { identityHeaders } from '../capacity/identity'

export type RecordType = 'operator_setting' | 'staff_account' | 'operator_record'

export interface AuditEntry {
  id: string
  operatorId: string
  actorId: string
  actorName: string
  actorRole: string
  recordType: RecordType
  recordLabel: string
  field: string
  before: string | null
  after: string | null
  /** ISO 8601 */
  createdAt: string
}

export interface AuditTrail {
  scope: 'operator' | 'all'
  operators: string[]
  entries: AuditEntry[]
}

export interface AuditFilter {
  recordType?: RecordType
  operatorId?: string
}

export interface AuditApi {
  fetchAuditEntries(filter: AuditFilter): Promise<AuditTrail>
}

/** The server refused the request because the signed-in user may not view the audit trail (HTTP 403). */
export class NotAllowedError extends Error {
  constructor() {
    super('Only admins can view the audit trail')
  }
}

export async function fetchAuditEntries(filter: AuditFilter): Promise<AuditTrail> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const query = new URLSearchParams()
  if (filter.recordType) query.set('recordType', filter.recordType)
  if (filter.operatorId) query.set('operatorId', filter.operatorId)
  const qs = query.toString()
  const res = await fetch(`${base}/audit-entries${qs ? `?${qs}` : ''}`, { headers: identityHeaders() })
  if (res.status === 403) throw new NotAllowedError()
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as AuditTrail
}

export const auditApi: AuditApi = { fetchAuditEntries }
