import { BetControl } from '../components/BetControl'
import { formatCredits } from './credits'
import { ReelGrid } from './ReelGrid'
import { TopBar } from './TopBar'
import type { HistoryRow, SpinApi, SpinOutcome } from './spinApi'
import { useSlotGame } from './useSlotGame'

const GAME_NAME = 'Wheels Go round Tiger'

interface SlotGamePageProps {
  api?: SpinApi
  freeGamesActive?: boolean
}

function Loading() {
  return (
    <div className="card" aria-busy="true">
      <div className="grid gap-[var(--space-3)]">
        <div className="skeleton h-[56px]" />
        <div className="skeleton h-[48px]" />
        <div className="skeleton h-[48px]" />
        <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]" role="status">
          Loading your balance and bet limits
        </p>
      </div>
    </div>
  )
}

function Result({ outcome, recovered }: { outcome: SpinOutcome; recovered: boolean }) {
  const { wins, scatterWin } = outcome.evaluation
  const won = outcome.payout > 0
  const summary = [
    ...wins.map((w) => `Payline ${w.payline} paid ${formatCredits(w.win)}`),
    ...(scatterWin ? [`${scatterWin.count} Scatters paid ${formatCredits(scatterWin.win)}`] : []),
  ].join('. ')
  const balanceNote = `Your balance is ${formatCredits(outcome.balance)}.`

  if (recovered) {
    return (
      <div className="alert alert-success" role="status">
        <div className="flex flex-wrap items-center gap-[var(--space-2)]">
          <span className="badge badge-success">Reconnected</span>
          <strong>Your spin finished while you were offline</strong>
        </div>
        <p className="m-0 text-[length:var(--font-size-sm)]">
          {won ? `You won ${formatCredits(outcome.payout)}. The win is included in your balance.` : 'No win this spin.'}{' '}
          {balanceNote}
        </p>
      </div>
    )
  }
  if (!won) {
    return (
      <div className="alert" role="status">
        <strong>No win this spin</strong>
        <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
          Your bet of {formatCredits(outcome.bet)} was taken. {balanceNote}
        </p>
      </div>
    )
  }
  return (
    <div className="alert alert-success" role="status">
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        {wins.map((w) => (
          <span key={w.payline} className="badge badge-success">
            Winning payline {w.payline}
          </span>
        ))}
        {scatterWin && <span className="badge badge-success">{scatterWin.count} Scatters</span>}
        <strong>You won {formatCredits(outcome.payout)}</strong>
      </div>
      <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
        {summary}. The win was added to your balance. {balanceNote}
      </p>
    </div>
  )
}

function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <section aria-labelledby="history-heading" className="mt-[var(--space-4)]">
      <h2 id="history-heading" className="text-lg">
        Recent spins
      </h2>
      {rows.length === 0 ? (
        <div className="empty-state">
          <p>
            <strong>No spins yet.</strong>
          </p>
          <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
            Your bet, result and payout for every spin are listed here. Choose a bet and spin to start.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
              Each spin records its bet, result and payout.
            </caption>
            <thead>
              <tr>
                <th scope="col">Spin</th>
                <th scope="col">Time</th>
                <th scope="col" className="text-right">
                  Bet
                </th>
                <th scope="col">Result</th>
                <th scope="col" className="text-right">
                  Payout
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">#{row.id.slice(0, 8)}</th>
                  <td>{new Date(row.spunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="text-right tabular-nums">{row.bet}</td>
                  <td>{row.result}</td>
                  <td className="text-right tabular-nums">{row.payout}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function SlotGamePage({ api, freeGamesActive = false }: SlotGamePageProps) {
  const game = useSlotGame({ api })
  const { status, steps, bet, balance, outcome } = game
  const busy = game.busy
  const index = steps.indexOf(bet)
  const locked = busy || freeGamesActive
  const exact = status === 'ready' && balance === bet
  const describedBy = game.refused ? 'bet-error' : exact ? 'exact-note' : undefined
  const winCells = status === 'ready' ? (outcome?.evaluation.wins.flatMap((w) => w.positions) ?? []) : []
  const scatterCells = status === 'ready' ? (outcome?.evaluation.scatterWin?.positions ?? []) : []
  const limitNote =
    steps.length > 0 && steps.length < 5
      ? `The operator allows bets of ${steps[0]} to ${steps[steps.length - 1]} credits. Steps outside that range are not offered.`
      : 'All bet steps are available: 1, 2, 3, 5 and 10.'

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-muted)] text-[var(--color-fg)]">
      <TopBar gameName={GAME_NAME} balance={balance} lastWin={outcome?.payout ?? 0} />
      <main className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-col gap-[var(--space-3)] p-[var(--space-3)]">
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--space-2)]">
          <h1 className="m-0 [overflow-wrap:anywhere]">Slot game</h1>
          <span className="badge">Play money only</span>
        </div>
        {freeGamesActive && (
          <p className="m-0 text-[length:var(--font-size-sm)]">
            <span className="badge badge-warning">Free games</span> The bet is locked while they play.
          </p>
        )}

        {status === 'loading' && <Loading />}

        {status === 'error' && (
          <div className="alert alert-danger" role="alert">
            <strong>The game could not load.</strong>
            <p className="m-0 text-[length:var(--font-size-sm)]">
              We could not read your balance or the operator&apos;s bet limits, so spinning is switched off. Your
              balance has not changed.
            </p>
            <button type="button" className="btn btn-secondary" onClick={game.retry}>
              Try again
            </button>
          </div>
        )}

        {status !== 'loading' && status !== 'error' && (
          <>
            <div className="grid grid-cols-1 items-start gap-[var(--space-4)] md:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
              <div className="card">
                <h2 className="card-title">Reels</h2>
                <ReelGrid
                  grid={busy ? null : (outcome?.grid ?? null)}
                  winCells={winCells}
                  scatterCells={scatterCells}
                  spinning={busy}
                />
              </div>
              <div className="card flex flex-col gap-[var(--space-3)]">
                <div className="flex flex-col">
                  <span id="balance-label" className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
                    Balance (play money)
                  </span>
                  <span
                    aria-labelledby="balance-label"
                    aria-live="polite"
                    className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)] leading-[1.2] tabular-nums"
                  >
                    {formatCredits(balance)}
                  </span>
                </div>
                <div className="divider" />
                <BetControl
                  bet={bet}
                  canDecrease={!locked && index > 0}
                  canIncrease={!locked && index >= 0 && index < steps.length - 1}
                  onDecrease={() => game.setBet(steps[index - 1])}
                  onIncrease={() => game.setBet(steps[index + 1])}
                  errorId={describedBy}
                  steps={steps}
                  onSelect={game.setBet}
                  disabled={locked}
                />
                <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">{limitNote}</p>
                <button
                  type="button"
                  className="btn btn-primary btn-lg w-full"
                  disabled={!game.canSpin}
                  aria-describedby={describedBy}
                  onClick={() => void game.spin()}
                >
                  {busy ? (
                    <>
                      <span className="spinner" aria-hidden="true" /> Spinning
                    </>
                  ) : (
                    'Spin'
                  )}
                </button>
                {exact && (
                  <p id="exact-note" className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
                    Your balance of {formatCredits(balance)} covers this bet of {bet}. After the spin starts, your
                    balance shows 0 credits plus any win.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-[var(--space-3)]">
              {status === 'spinning' && (
                <div className="alert alert-warning" role="status">
                  <div className="flex items-center gap-[var(--space-2)]">
                    <span className="spinner" aria-hidden="true" />
                    <strong>Spin in progress</strong>
                  </div>
                  <p className="m-0 text-[length:var(--font-size-sm)]">
                    Your bet of {formatCredits(bet)} has been taken from your balance. The result appears when the
                    reels stop.
                  </p>
                </div>
              )}
              {status === 'reconnecting' && (
                <div className="alert alert-warning" role="alert">
                  <div className="flex items-center gap-[var(--space-2)]">
                    <span className="spinner" aria-hidden="true" />
                    <strong>Connection lost</strong>
                  </div>
                  <p className="m-0 text-[length:var(--font-size-sm)]">
                    Your spin is being finished on our server. Keep this page open; we will show the result as soon as
                    you are back online. Your balance will include any win.
                  </p>
                </div>
              )}
              {game.refused && (
                <div className="alert alert-danger" role="alert" id="bet-error">
                  <strong>Spin refused</strong>
                  <p className="m-0 text-[length:var(--font-size-sm)]">
                    {game.refused} Your balance is unchanged at {formatCredits(balance)}.
                  </p>
                </div>
              )}
              {status === 'ready' && outcome && !game.refused && (
                <Result outcome={outcome} recovered={game.recovered} />
              )}
            </div>

            <History rows={game.history} />
          </>
        )}
      </main>
    </div>
  )
}
