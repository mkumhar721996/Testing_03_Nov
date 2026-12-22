import { useRef, useState } from 'react'
import { BetRejectedError, getGuestId, postSpin, type SpinOutcome } from './spinApi'
import type { ApiSymbol } from './symbols'

// Mirrors services/api/src/spin/spin.constants.ts ALLOWED_BETS (no shared package between apps).
export const BET_STEPS = [1, 2, 3, 5, 10] as const
// Default for the hook alone; the page passes the balance it loaded from the server.
export const START_BALANCE = 1000

const toCents = (n: number) => Math.round(n * 100)

function coveredBet(balanceCents: number): number {
  return [...BET_STEPS].reverse().find((s) => toCents(s) <= balanceCents) ?? BET_STEPS[0]
}

type SpinFn = (bet: number, guestId: string) => Promise<SpinOutcome>

interface SlotGameOptions {
  startBalance?: number
  startBet?: number
  freeGamesActive?: boolean
}

export function useSlotGame(
  spin: SpinFn = postSpin,
  { startBalance = START_BALANCE, startBet = BET_STEPS[0], freeGamesActive = false }: SlotGameOptions = {},
) {
  const [cents, setCents] = useState(toCents(startBalance))
  const [bet, setBet] = useState<number>(startBet)
  const inFlight = useRef(false)
  const [lastWinCents, setLastWinCents] = useState(0)
  const [grid, setGrid] = useState<ApiSymbol[][] | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [betError, setBetError] = useState<string | null>(null)

  const next = BET_STEPS[BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]) + 1]

  function settle(newCents: number) {
    setCents(newCents)
    if (newCents < toCents(bet)) setBet(coveredBet(newCents))
  }

  async function runSpin() {
    // A second tap while a round settles does nothing.
    if (inFlight.current) return
    const stake = toCents(bet)
    if (stake > cents) {
      setBetError('Your bet is above your balance.')
      return
    }
    inFlight.current = true
    setSpinning(true)
    setCents(cents - stake)
    try {
      const outcome = await spin(bet, getGuestId())
      const win = toCents(outcome.evaluation.totalWin)
      setGrid(outcome.grid)
      setLastWinCents(win)
      // The server settled the round; only an older API without `balance` falls back to the sum.
      settle(typeof outcome.balance === 'number' ? toCents(outcome.balance) : cents - stake + win)
    } catch (err) {
      // Only a rejected bet has UI so far; give the stake back so nothing stays locked.
      if (err instanceof BetRejectedError) setBetError(err.message)
      setCents(cents)
    } finally {
      inFlight.current = false
      setSpinning(false)
    }
  }

  return {
    balance: cents / 100,
    lastWin: lastWinCents / 100,
    bet,
    grid,
    spinning,
    betError,
    canBetDown: !spinning && !freeGamesActive && bet > BET_STEPS[0],
    canBetUp: !spinning && !freeGamesActive && next !== undefined && toCents(next) <= cents,
    // Stays pressable when only the chosen bet is too high, so the player is told why.
    canSpin: !spinning && cents >= toCents(BET_STEPS[0]),
    betDown: () => {
      setBetError(null)
      setBet(BET_STEPS[Math.max(0, BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]) - 1)])
    },
    betUp: () => {
      setBetError(null)
      if (next !== undefined) setBet(next)
    },
    spin: runSpin,
  }
}
