import { useEffect, useRef, type KeyboardEvent } from 'react'
import type { AuditEntry } from './auditApi'
import { RECORD_TYPE_LABELS, formatWhen, roleLabel, valueText } from './auditFormat'

const FOCUSABLE = 'button:not([disabled]), [href]'
const SUB = 'block text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]'
const BLOCK = 'rounded-[var(--radius-md)] border-[length:var(--border-width)] border-[var(--color-border)] p-[var(--space-2)]'

interface AuditEntryDrawerProps {
  entry: AuditEntry
  onClose: () => void
}

/** Read-only on purpose: audit entries can't be edited or deleted. */
export function AuditEntryDrawer({ entry, onClose }: AuditEntryDrawerProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
  }, [])

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <>
      <div className="backdrop" onClick={onClose} />
      <div
        ref={ref}
        className="drawer is-open flex flex-col gap-[var(--space-3)] p-[var(--space-3)] [overflow-wrap:anywhere]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="audit-entry-title"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center justify-between gap-[var(--space-2)]">
          <h2 id="audit-entry-title">Audit entry {entry.id}</h2>
          <button type="button" className="btn btn-ghost" aria-label="Close entry" onClick={onClose}>
            Close
          </button>
        </div>
        <dl className="m-0 grid gap-[var(--space-2)]">
          <div>
            <dt className={SUB}>Changed by</dt>
            <dd className="m-0">
              {entry.actorName}, {roleLabel(entry.actorRole)}
            </dd>
          </div>
          <div>
            <dt className={SUB}>When</dt>
            <dd className="m-0">{formatWhen(entry.createdAt)}</dd>
          </div>
          <div>
            <dt className={SUB}>Operator</dt>
            <dd className="m-0">{entry.operatorId}</dd>
          </div>
          <div>
            <dt className={SUB}>Record</dt>
            <dd className="m-0">
              {RECORD_TYPE_LABELS[entry.recordType]}: {entry.recordLabel}
            </dd>
          </div>
        </dl>
        <div className="grid gap-[var(--space-2)]">
          <div className={`${BLOCK} bg-[var(--color-danger-bg)]`}>
            <span className={SUB}>Before: {entry.field}</span>
            {valueText(entry.before)}
          </div>
          <div className={`${BLOCK} bg-[var(--color-success-bg)]`}>
            <span className={SUB}>After: {entry.field}</span>
            {valueText(entry.after)}
          </div>
        </div>
        <p className="field-hint">
          This entry is read-only. Audit entries can't be edited or deleted, so the record of who changed what stays
          complete.
        </p>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </>
  )
}
