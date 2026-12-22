import { useRef, useState } from 'react'
import { AuditEntryDrawer } from './AuditEntryDrawer'
import { AuditEntryRow } from './AuditEntryRow'
import { auditApi, type AuditApi, type AuditEntry, type RecordType } from './auditApi'
import { RECORD_TYPE_LABELS } from './auditFormat'
import { useAuditTrail } from './useAuditTrail'

interface AuditTrailPageProps {
  api?: AuditApi
}

const SCOPE_TEXT = {
  operator:
    "Changes to settings, staff accounts and operator records for your operator. Other operators' entries are never shown.",
  all: 'Changes to settings, staff accounts and operator records for every operator.',
}

export function AuditTrailPage({ api = auditApi }: AuditTrailPageProps) {
  const { trail, loading, error, recordType, setRecordType, operatorId, setOperatorId, retry } = useAuditTrail(api)
  const [viewing, setViewing] = useState<AuditEntry | null>(null)
  const trigger = useRef<HTMLElement | null>(null)

  function open(entry: AuditEntry, from: HTMLElement) {
    trigger.current = from
    setViewing(entry)
  }

  function close() {
    setViewing(null)
    trigger.current?.focus()
  }

  const showOperator = trail?.scope === 'all'
  const filtered = recordType !== '' || operatorId !== ''
  const empty = !loading && !error && trail !== null && trail.entries.length === 0 && !filtered

  return (
    <main className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col gap-[var(--space-3)] p-[var(--space-3)] text-[var(--color-fg)]">
      <div>
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Audit trail</h1>
        {trail && <p className="mt-[var(--space-1)] text-[var(--color-fg-muted)]">{SCOPE_TEXT[trail.scope]}</p>}
      </div>

      {error === 'not-allowed' && (
        <div className="alert alert-warning" role="alert">
          <p>Only admins can view the audit trail.</p>
        </div>
      )}
      {error === 'failed' && (
        <div className="alert alert-danger" role="alert">
          <strong>We could not load the audit trail.</strong>
          <p>Nothing was changed. Check your connection and try again.</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {loading && !trail && (
        <div aria-busy="true" aria-label="Loading the audit trail">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="mb-[var(--space-3)] flex gap-[var(--space-3)]">
              {[0, 1, 2].map((j) => (
                <span key={j} className="skeleton min-h-[var(--space-4)] flex-1" />
              ))}
            </div>
          ))}
        </div>
      )}

      {empty && (
        <div className="empty-state">
          <h3>No changes recorded yet</h3>
          <p>
            When someone changes an operator setting, a staff account or an operator record, the change appears here
            with who made it.
          </p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => (window.location.hash = '#/settings/slot-capacity')}
          >
            Go to settings
          </button>
        </div>
      )}

      {trail && !empty && (
        <section aria-label="Audit entries" aria-busy={loading}>
          <div className="mb-[var(--space-3)] flex flex-wrap gap-[var(--space-3)]">
            <div className="field min-w-[200px]">
              <label htmlFor="audit-record-type">Record type</label>
              <select
                id="audit-record-type"
                className="select"
                value={recordType}
                onChange={(e) => setRecordType(e.target.value as RecordType | '')}
              >
                <option value="">All record types</option>
                {(Object.keys(RECORD_TYPE_LABELS) as RecordType[]).map((t) => (
                  <option key={t} value={t}>
                    {RECORD_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            {showOperator && (
              <div className="field min-w-[200px]">
                <label htmlFor="audit-operator">Operator</label>
                <select
                  id="audit-operator"
                  className="select"
                  value={operatorId}
                  onChange={(e) => setOperatorId(e.target.value)}
                >
                  <option value="">All operators</option>
                  {trail.operators.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Audit entries, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Changed by</th>
                  {showOperator && <th scope="col">Operator</th>}
                  <th scope="col">Record</th>
                  <th scope="col">Change</th>
                  <th scope="col">
                    <span className="sr-only">Entry</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {trail.entries.map((entry) => (
                  <AuditEntryRow key={entry.id} entry={entry} showOperator={showOperator} onView={open} />
                ))}
              </tbody>
            </table>
          </div>
          {trail.entries.length === 0 && (
            <p className="mt-[var(--space-2)] text-[var(--color-fg-muted)]">No entries match these filters.</p>
          )}
        </section>
      )}

      {trail && !empty && (
        <p
          role="status"
          className="mt-[var(--space-2)] flex items-center gap-[var(--space-2)] text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]"
        >
          Entries are permanent. They can't be edited or deleted in the application.
        </p>
      )}

      {viewing && <AuditEntryDrawer entry={viewing} onClose={close} />}
    </main>
  )
}
