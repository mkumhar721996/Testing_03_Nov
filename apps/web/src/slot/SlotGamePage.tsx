import { BetControl } from '../components/BetControl'
import { FreeGamesPanel } from './FreeGamesPanel'
import { FreeGamesResult } from './FreeGamesResult'
import { FreeSpinLog } from './FreeSpinLog'
import { ReelGrid } from './ReelGrid'
import { TopBar } from './TopBar'
import { BET_STEPS, useSlotGame, type FreeApi } from './useSlotGame'
import type { SpinOutcome } from './spinApi'

const GAME_NAME = 'Wheels Go round Tiger'

interface SlotGamePageProps {
  spin?: (bet: number, guestId: string) => Promise<SpinOutcome>
  freeApi?: FreeApi
}

export function SlotGamePage({ spin, freeApi }: SlotGamePageProps) {
  const game = useSlotGame(spin, { freeApi })
  const free = game.freeGames
  const lowBalance = !free && !game.spinning && game.balance < BET_STEPS[0]

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-muted)] text-[var(--color-fg)]">
      <TopBar gameName={GAME_NAME} balance={game.balance} lastWin={game.lastWin} />
      <main className="mx-auto flex w-full max-w-[640px] flex-col gap-[var(--space-3)] p-[var(--space-3)]">
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-2)]">
          <h1 className="[overflow-wrap:anywhere]">{GAME_NAME}</h1>
          {free && (
            <p className="text-[length:var(--font-size-sm)]">
              <span className="badge">Free games</span> The bet is locked while they play.
            </p>
          )}
        </div>
        <div className="card stack">
          <ReelGrid grid={game.grid} spinning={game.spinning} />
          {free && <FreeGamesPanel session={free} />}
          <div className="flex flex-wrap items-end justify-between gap-[var(--space-3)]">
            <BetControl
              bet={game.bet}
              canDecrease={game.canBetDown}
              canIncrease={game.canBetUp}
              onDecrease={game.betDown}
              onIncrease={game.betUp}
              errorId={game.betError ? 'bet-error' : undefined}
            />
            {free ? (
              <FreeSpinButton game={game} />
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-lg ml-auto max-w-[240px] flex-[1_1_140px]"
                disabled={!game.canSpin}
                onClick={() => void game.spin()}
              >
                {game.spinning ? 'Spinning' : 'Spin'}
              </button>
            )}
          </div>
          {game.betError && (
            <div className="alert alert-danger" role="alert" id="bet-error">
              <p>
                <strong>Bet not accepted.</strong> {game.betError}
              </p>
            </div>
          )}
        </div>
        <div aria-live="polite" className="flex flex-col gap-[var(--space-3)]">
          <FreeGamesResult
            session={free}
            result={game.freeResult}
            connection={game.connection}
            resumed={game.resumed}
            balance={game.balance}
            baseScatters={game.lastBaseScatters}
          />
          {free ? null : game.spinning ? (
            <div className="alert items-center">
              <span className="spinner" aria-hidden="true" />
              Spinning. The bet and Spin are locked until the reels stop.
            </div>
          ) : lowBalance ? (
            <div className="alert alert-warning">
              Your balance of {game.balance.toFixed(2)} is below the lowest bet of {BET_STEPS[0].toFixed(2)}. Spin is
              off until your balance covers a bet.
            </div>
          ) : (
            <p className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
              Choose a bet, then press Spin.
            </p>
          )}
        </div>
        {free && <FreeSpinLog rows={game.freeLog} />}
      </main>
    </div>
  )
}

const FREE_BUTTON = 'btn btn-primary btn-lg ml-auto max-w-[240px] flex-[1_1_140px]'

function FreeSpinButton({ game }: { game: ReturnType<typeof useSlotGame> }) {
  const free = game.freeGames!
  if (game.connection === 'lost') {
    return (
      <button type="button" className={FREE_BUTTON} onClick={() => void game.reconnect()}>
        Reconnect
      </button>
    )
  }
  if (game.freeBusy) {
    return (
      <button type="button" className={FREE_BUTTON} disabled aria-disabled="true">
        <span className="spinner" aria-hidden="true" /> Finishing free spin
      </button>
    )
  }
  if (free.completed) {
    return (
      <button type="button" className={FREE_BUTTON} onClick={game.leaveFreeGames}>
        Back to base game
      </button>
    )
  }
  return (
    <button type="button" className={FREE_BUTTON} disabled={!game.canPlayFree} onClick={() => void game.playFreeSpin()}>
      Play free spin {free.spinsPlayed + 1} of {free.spinsTotal}
    </button>
  )
}
