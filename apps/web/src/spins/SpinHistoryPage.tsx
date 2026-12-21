import { spinHistoryApi, type SpinHistoryApi } from './spinHistoryApi'
import { useSpinHistory } from './useSpinHistory'

interface SpinHistoryPageProps {
  api?: SpinHistoryApi
}

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const NUMERIC = 'text-right tabular-nums whitespace-nowrap'

export function SpinHistoryPage({ api = spinHistoryApi }: SpinHistoryPageProps) {
  const { rows, loading, error, retry } = useSpinHistory(api)

  return (
    <main className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col gap-[var(--space-3)] p-[var(--space-3)] text-[var(--color-fg)]">
      <div>
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Spin history</h1>
        <p className="text-[var(--color-fg-muted)]">Your own spins, newest first.</p>
      </div>

      {loading && (
        <div aria-busy="true" className="table-wrap">
          <p role="status" className="sr-only">
            Loading your spins
          </p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-[var(--space-2)] p-[var(--space-2)]">
              {[0, 1, 2, 3, 4].map((j) => (
                <span key={j} className="skeleton flex-1" />
              ))}
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="alert alert-danger" role="alert">
          <p className="font-[var(--font-weight-bold)]">We could not load your spins.</p>
          <p>Your history is safe. Check your connection and try again.</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="empty-state">
          <h2>No spins yet</h2>
          <p>Your spins and wins will appear here after you play.</p>
          <a className="btn btn-primary" href="#/slot">
            Play now
          </a>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Your past spins, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col" className="text-right">
                    Stake
                  </th>
                  <th scope="col">Result</th>
                  <th scope="col" className="text-right">
                    Win
                  </th>
                  <th scope="col">Jackpot</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap">{timeFormat.format(new Date(row.spunAt))}</td>
                    <td className={NUMERIC}>{row.stake.toFixed(2)}</td>
                    <td>{row.result}</td>
                    <td className={`${NUMERIC} ${row.winAmount > 0 ? 'font-[var(--font-weight-bold)]' : ''}`}>
                      {row.winAmount.toFixed(2)}
                    </td>
                    <td>
                      {row.jackpot && (
                        <span className="badge badge-warning py-[var(--space-1)]">Jackpot</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p role="status" className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
            Showing all {rows.length} spins, back to your first spin on{' '}
            {dateFormat.format(new Date(rows[rows.length - 1].spunAt))}.
          </p>
        </>
      )}
    </main>
  )
}
