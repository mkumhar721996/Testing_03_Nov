interface WalletPanelProps {
  balance: number
  onReset: () => void
  resetting?: boolean
  error?: string | null
}

export function WalletPanel({ balance, onReset, resetting = false, error = null }: WalletPanelProps) {
  return (
    <section aria-label="Wallet" className="card stack">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-3)]">
        <div className="flex flex-col">
          <span className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">Wallet balance</span>
          <strong className="text-[length:var(--font-size-lg)] font-[var(--font-weight-bold)] tabular-nums">
            {balance} credits
          </strong>
        </div>
        {balance === 0 && (
          <button type="button" className="btn btn-primary" disabled={resetting} onClick={onReset}>
            Reset to starting balance
          </button>
        )}
      </div>
      <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
        Play money only, credits have no cash value.
      </p>
      {error && (
        <div className="alert alert-danger" role="alert">
          <p>{error}</p>
        </div>
      )}
    </section>
  )
}
