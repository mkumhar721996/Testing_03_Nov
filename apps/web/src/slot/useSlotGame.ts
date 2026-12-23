import { useState } from 'react'
import { BetRejectedError, getGuestId, postCollect, postSpin, type CollectOutcome, type SpinOutcome } from './spinApi'
import type { ApiSymbol } from './symbols'

// Mirrors services/api/src/spin/spin.constants.ts ALLOWED_BETS (no shared package between apps).
export const BET_STEPS = [1, 2, 3, 5, 10] as const
// TODO(rebase): uncertain merge — please review. Balance is still client-held here; wire in balance/useBalance (server balance) for the slot page.
export const START_BALANCE = 1000

const toCents = (n: number) => Math.round(n * 100)

function coveredBet(balanceCents: number): number {
  return [...BET_STEPS].reverse().find((s) => toCents(s) <= balanceCents) ?? BET_STEPS[0]
}

type SpinFn = (bet: number, guestId: string) => Promise<SpinOutcome>

type CollectFn = (spinId: string, guestId: string) => Promise<CollectOutcome>

interface PendingWin {
  spinId: string
  cents: number
}

export function useSlotGame(
  spin: SpinFn = postSpin,
  { startBalance = START_BALANCE, freeGamesActive = false, collect = postCollect as CollectFn } = {},
) {
  const [pendingWin, setPendingWin] = useState<PendingWin | null>(null)
  const [collecting, setCollecting] = useState(false)
  const [collectError, setCollectError] = useState<string | null>(null)
  const [collectedCents, setCollectedCents] = useState<number | null>(null)
  const [cents, setCents] = useState(toCents(startBalance))
  const [bet, setBet] = useState<number>(BET_STEPS[0])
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
    const stake = toCents(bet)
    setSpinning(true)
    setCollectedCents(null)
    setCents(cents - stake)
    try {
      const outcome = await spin(bet, getGuestId())
      const win = toCents(outcome.evaluation.totalWin)
      setGrid(outcome.grid)
      setLastWinCents(win)
      // The win is paid out only when Collect succeeds on the server.
      if (win > 0) setPendingWin({ spinId: outcome.spinId, cents: win })
      settle(cents - stake)
    } catch (err) {
      // Only a rejected bet has UI so far; give the stake back so nothing stays locked.
      if (err instanceof BetRejectedError) setBetError(err.message)
      setCents(cents)
    } finally {
      setSpinning(false)
    }
  }

  async function runCollect() {
    if (!pendingWin || collecting) return
    setCollecting(true)
    try {
      const result = await collect(pendingWin.spinId, getGuestId())
      // The win is still pending here, so this client never added it. If the server already
      // collected it (an earlier response was lost), the balance still needs the win.
      const credited = result.alreadyCollected ? pendingWin.cents : toCents(result.credited)
      setCents(cents + credited)
      setPendingWin(null)
      setCollectedCents(pendingWin.cents)
      setCollectError(null)
    } catch {
      setCollectError('The win could not be collected.')
    } finally {
      setCollecting(false)
    }
  }

  return {
    pendingWin,
    collecting,
    collectError,
    collected: collectedCents === null ? null : collectedCents / 100,
    collect: runCollect,
    balance: cents / 100,
    lastWin: lastWinCents / 100,
    bet,
    grid,
    spinning,
    betError,
    canBetDown: !spinning && !pendingWin && !freeGamesActive && bet > BET_STEPS[0],
    canBetUp: !spinning && !pendingWin && !freeGamesActive && next !== undefined && toCents(next) <= cents,
    canSpin: !spinning && !collecting && !pendingWin && cents >= toCents(bet),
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
