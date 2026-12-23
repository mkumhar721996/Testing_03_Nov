import { HISTORY_LIMIT, type HistoryEntry } from './historyStore'
import type { HistoryStatus } from './useCalculationHistory'

interface Props {
  entries: HistoryEntry[]
  status: HistoryStatus
  onReuse: (expression: string) => void
  onStartTyping: () => void
}

function clock(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function SessionHistoryList({ entries, status, onReuse, onStartTyping }: Props) {
  const full = entries.length >= HISTORY_LIMIT
  return (
    <section className="card" aria-labelledby="hist-t">
      <div className="panel-head">
        <h2 className="card-title" id="hist-t">
          Session history
        </h2>
        <span className="badge" aria-live="polite">
          {entries.length} of {HISTORY_LIMIT} kept
        </span>
      </div>

      {status === 'loading' && (
        <div className="skel-row" aria-busy="true">
          <span className="muted">Loading history</span>
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
          <span className="skeleton" />
        </div>
      )}

      {status === 'ready' && entries.length === 0 && (
        <div className="empty-state">
          <h3>No calculations in this session</h3>
          <p>A new session starts with an empty history. Type an expression and choose Calculate to add the first one.</p>
          <button className="btn btn-primary" type="button" onClick={onStartTyping}>
            Type an expression
          </button>
        </div>
      )}

      {status === 'ready' && entries.length > 0 && (
        <>
          {full ? (
            <p className="muted">
              Showing the most recent {HISTORY_LIMIT}. Calculate again and the oldest one,{' '}
              <span className="expr">{entries[entries.length - 1].expression}</span>, drops off.
            </p>
          ) : (
            <p className="muted">Open to everyone, no sign-in needed. Newest first.</p>
          )}
          <ul className="hist" aria-label="Calculations in this session">
            {entries.map((e) => (
              <li key={e.id}>
                <div className="main">
                  <div className="expr">{e.expression}</div>
                  <div>
                    <span className="res">= {e.result}</span> <span className="when">at {clock(e.completedAt)}</span>
                  </div>
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  type="button"
                  aria-label={`Reuse ${e.expression}`}
                  onClick={() => onReuse(e.expression)}
                >
                  Reuse
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
