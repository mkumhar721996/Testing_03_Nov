import { useEffect, useState } from 'react'
import { FailureLabelBadge } from './FailureLabelBadge'
import { fetchFailures, type FailureRow } from './triageApi'

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; rows: FailureRow[] }

export function FailureList({ runId }: { runId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' })

  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    fetchFailures(runId).then(
      (rows) => live && setState({ status: 'ready', rows }),
      () => live && setState({ status: 'error' }),
    )
    return () => {
      live = false
    }
  }, [runId])

  if (state.status === 'loading') return <div className="skeleton h-[var(--space-8)]" aria-busy="true" />
  if (state.status === 'error') {
    return (
      <p role="alert" className="text-[var(--color-danger)]">
        Could not load failures
      </p>
    )
  }
  if (state.rows.length === 0) return <p className="empty-state">No failures</p>

  return (
    <ul className="flex flex-col gap-[var(--space-2)]">
      {state.rows.map((f) => (
        <li key={f.testId} className="flex items-center gap-[var(--space-2)]">
          <span>{f.title}</span>
          <FailureLabelBadge label={f.label} />
          <span className="text-[var(--color-fg-muted)]">Rerun {f.reruns} times</span>
        </li>
      ))}
    </ul>
  )
}
