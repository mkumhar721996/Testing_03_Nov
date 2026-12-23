export function ResultsLoading({ label, rows }: { label: string; rows: number }) {
  return (
    <div aria-busy="true">
      <p className="meta" role="status">
        {label}
      </p>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton skel-row" />
      ))}
    </div>
  )
}

export function ResultsError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="alert alert-danger" role="alert">
      <strong>Results could not be loaded.</strong> The results service did not answer. Your change and its last run
      are unaffected.
      <div className="alert-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Retry
        </button>
      </div>
    </div>
  )
}
