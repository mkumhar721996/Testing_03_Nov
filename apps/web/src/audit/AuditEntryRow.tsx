import type { AuditEntry } from './auditApi'
import { RECORD_TYPE_LABELS, changeText, formatWhen, roleLabel } from './auditFormat'

interface AuditEntryRowProps {
  entry: AuditEntry
  showOperator: boolean
  onView: (entry: AuditEntry, from: HTMLElement) => void
}

const SUB = 'block text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]'

export function AuditEntryRow({ entry, showOperator, onView }: AuditEntryRowProps) {
  return (
    <tr className="align-top">
      <td className="whitespace-nowrap tabular-nums">{formatWhen(entry.createdAt)}</td>
      <td>
        {entry.actorName}
        <span className={SUB}>{roleLabel(entry.actorRole)}</span>
      </td>
      {showOperator && <td>{entry.operatorId}</td>}
      <td>
        <span className="badge badge-info py-[var(--space-1)]">{RECORD_TYPE_LABELS[entry.recordType]}</span>
        <span className={SUB}>{entry.recordLabel}</span>
      </td>
      <td>{changeText(entry)}</td>
      <td>
        <button
          type="button"
          className="btn btn-ghost"
          aria-label={`View entry ${entry.id}`}
          onClick={(e) => onView(entry, e.currentTarget)}
        >
          View
        </button>
      </td>
    </tr>
  )
}
