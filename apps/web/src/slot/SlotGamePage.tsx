import { BetControl } from '../components/BetControl'
import { ReelGrid } from './ReelGrid'
import { TopBar } from './TopBar'
import { BET_STEPS, useSlotGame } from './useSlotGame'
import type { CollectOutcome, SpinOutcome } from './spinApi'

const GAME_NAME = 'Wheels Go round Tiger'

interface SlotGamePageProps {
  spin?: (bet: number, guestId: string) => Promise<SpinOutcome>
  collect?: (spinId: string, guestId: string) => Promise<CollectOutcome>
  freeGamesActive?: boolean
  startBalance?: number
}

export function SlotGamePage({ spin, collect, freeGamesActive = false, startBalance }: SlotGamePageProps) {
  const game = useSlotGame(spin, { freeGamesActive, collect, startBalance })
  const pendingWin = (game.pendingWin?.cents ?? 0) / 100
  // A pending win must stay collectable, so it takes precedence over the low-balance notice.
  const lowBalance = !game.spinning && !game.pendingWin && game.balance < BET_STEPS[0]

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-muted)] text-[var(--color-fg)]">
      <TopBar gameName={GAME_NAME} balance={game.balance} lastWin={game.lastWin} />
      <main className="mx-auto flex w-full max-w-[640px] flex-col gap-[var(--space-3)] p-[var(--space-3)]">
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
          <h1 className="[overflow-wrap:anywhere]">{GAME_NAME}</h1>
          {freeGamesActive ? (
            <p className="text-[length:var(--font-size-sm)]">
              <span className="badge badge-warning">Free games</span> The bet is locked while they play.
            </p>
          ) : (
            <span className="badge">Free games: 0</span>
          )}
        </div>
        <div className="card stack">
          <ReelGrid grid={game.grid} spinning={game.spinning} />
          <div className="flex flex-wrap items-end justify-between gap-[var(--space-3)]">
            <BetControl
              bet={game.bet}
              canDecrease={game.canBetDown}
              canIncrease={game.canBetUp}
              onDecrease={game.betDown}
              onIncrease={game.betUp}
              errorId={game.betError ? 'bet-error' : undefined}
            />
            <button
              type="button"
              className="btn btn-primary btn-lg ml-auto max-w-[240px] flex-[1_1_140px]"
              disabled={!game.canSpin}
              onClick={() => void game.spin()}
            >
              {game.spinning ? 'Spinning' : 'Spin'}
            </button>
          </div>
          {game.betError && (
            <div className="alert alert-danger" role="alert" id="bet-error">
              <p>
                <strong>Bet not accepted.</strong> {game.betError}
              </p>
            </div>
          )}
        </div>
        <div aria-live="polite">
          {game.spinning ? (
            <div className="alert items-center">
              <span className="spinner" aria-hidden="true" />
              Spinning. The bet and Spin are locked until the reels stop.
            </div>
          ) : lowBalance ? (
            <div className="alert alert-warning">
              Your balance of {game.balance.toFixed(2)} is below the lowest bet of {BET_STEPS[0].toFixed(2)}. Spin is
              off until your balance covers a bet.
            </div>
          ) : game.pendingWin ? (
            <div className="stack">
              <div className="alert alert-warning" role="status" data-wf-id="win-banner">
                You won {pendingWin.toFixed(2)}. Collect it before you spin again.
              </div>
              {game.collectError && (
                <div className="alert alert-danger" role="alert" data-wf-id="collect-error">
                  The win could not be collected. Your win is still waiting. Try again.
                </div>
              )}
              <div className="flex flex-wrap items-center gap-[var(--space-3)]">
                <button
                  type="button"
                  className="btn btn-primary"
                  data-wf-id={game.collectError ? 'retry-collect' : 'collect'}
                  disabled={game.collecting}
                  onClick={() => void game.collect()}
                >
                  {game.collecting && <span className="spinner" aria-hidden="true" />}
                  {game.collecting ? 'Collecting' : game.collectError ? 'Try again' : `Collect ${pendingWin.toFixed(2)}`}
                </button>
                <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
                  {game.collectError
                    ? `Your balance is still ${game.balance.toFixed(2)}. Spin stays off until the ${pendingWin.toFixed(2)} win is collected.`
                    : 'Spin is off until you collect.'}
                </p>
              </div>
            </div>
          ) : game.collected !== null ? (
            <div className="stack">
              <div className="alert alert-success" role="status" data-wf-id="collected-banner">
                {game.collected.toFixed(2)} added to your balance.
              </div>
              <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
                This win is collected. Collecting it again will not add credits.
              </p>
            </div>
          ) : (
            <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
              Choose a bet, then press Spin.
            </p>
          )}
        </div>
      </main>
    </div>
  )
}
