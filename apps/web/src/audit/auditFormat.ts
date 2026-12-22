import type { AuditEntry, RecordType } from './auditApi'

const formatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

/** The viewer's local time. */
export const formatWhen = (iso: string) => formatter.format(new Date(iso))

export const RECORD_TYPE_LABELS: Record<RecordType, string> = {
  operator_setting: 'Operator setting',
  staff_account: 'Staff account',
  operator_record: 'Operator record',
}

export const ROLE_LABELS: Record<string, string> = {
  admin: 'Operator admin',
  platform_owner: 'Platform owner',
  customer: 'Customer',
}

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role

/** A missing value reads as "(empty)", as in the design. */
export const valueText = (v: string | null) => (v === null || v === '' ? '(empty)' : v)

export const changeText = (e: AuditEntry) => `${e.field}: ${valueText(e.before)} to ${valueText(e.after)}`
