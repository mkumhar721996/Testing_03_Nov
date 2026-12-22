import { useRecentRounds } from './useRecentRounds'
import type { Round } from './roundsApi'

interface RoundHistoryPageProps {
  fetchRounds?: (signal?: AbortSignal) => Promise<Round[]>
  onBack?: () => void
}

const money = (n: number) => n.toFixed(2)
const SKELETON_ROWS = [0, 1, 2, 3, 4, 5]

function goToGame() {
  window.location.hash = '#/slot'
}

export function RoundHistoryPage({ fetchRounds, onBack = goToGame }: RoundHistoryPageProps) {
  const { state, retry } = useRecentRounds(fetchRounds)

  return (
    <main className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col gap-[var(--space-4)] p-[var(--space-3)] text-[var(--color-fg)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Recent rounds</h1>
        <button type="button" className="btn btn-primary" onClick={onBack}>
          Back to game
        </button>
      </div>

      {state.status === 'loading' && (
        <div aria-busy="true" className="stack">
          <p role="status" className="text-[var(--color-fg-muted)]">
            Loading your recent rounds
          </p>
          {SKELETON_ROWS.map((i) => (
            <div key={i} className="skeleton" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <div className="stack">
          <div className="alert alert-danger" role="alert">
            <p>
              <strong>Your rounds did not load.</strong> Your rounds are still recorded. Try again.
            </p>
          </div>
          <div>
            <button type="button" className="btn btn-secondary" onClick={retry}>
              Retry
            </button>
          </div>
        </div>
      )}

      {state.status === 'loaded' && state.rounds.length === 0 && (
        <div className="empty-state stack">
          <h2>No rounds yet</h2>
          <p>Rounds you play show up here, with your bet, the result, your win and your balance after.</p>
          <div>
            <button type="button" className="btn btn-primary" onClick={onBack}>
              Back to game
            </button>
          </div>
        </div>
      )}

      {state.status === 'loaded' && state.rounds.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <caption className="text-left text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
              Your {state.rounds.length} most recent rounds, newest first
            </caption>
            <thead>
              <tr>
                <th scope="col">Played</th>
                <th scope="col">Bet</th>
                <th scope="col">Result</th>
                <th scope="col">Win</th>
                <th scope="col">Balance after</th>
              </tr>
            </thead>
            <tbody>
              {state.rounds.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.playedAt).toLocaleString()}</td>
                  <td className="tabular-nums">{money(r.bet)}</td>
                  <td>
                    <span className={`badge ${r.result === 'win' ? 'badge-success' : ''}`}>
                      {r.result === 'win' ? 'Win' : 'Loss'}
                    </span>
                  </td>
                  <td className="tabular-nums">{money(r.win)}</td>
                  <td className="tabular-nums">{r.balanceAfter === null ? 'Not recorded' : money(r.balanceAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
