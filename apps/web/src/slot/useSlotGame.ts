import { useEffect, useRef, useState } from 'react'
import {
  BetRejectedError,
  getFreeGames,
  getGuestId,
  postFreeSpin,
  postSpin,
  type FreeGamesState,
  type FreeSpinOutcome,
  type SpinOutcome,
} from './spinApi'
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

export interface FreeApi {
  getFreeGames: (guestId: string) => Promise<FreeGamesState>
  postFreeSpin: (index: number, guestId: string) => Promise<FreeSpinOutcome>
}

const REAL_FREE_API: FreeApi = { getFreeGames, postFreeSpin }

/** The running free-games session as the server last reported it. */
export interface FreeSession {
  spinsTotal: number
  spinsPlayed: number
  multiplier: number
  wonTotal: number
  /** All spins played; the session stays on screen until the player goes back to the base game. */
  completed: boolean
}

export interface FreeLogRow {
  index: number
  total: number
  win: number
  multiplier: number
  paid: number
}

export interface FreeResult extends FreeLogRow {
  scatterCount: number
  completed: boolean
}

export function useSlotGame(
  spin: SpinFn = postSpin,
  { startBalance = START_BALANCE, freeApi = REAL_FREE_API }: { startBalance?: number; freeApi?: FreeApi } = {},
) {
  const [cents, setCents] = useState(toCents(startBalance))
  const [bet, setBet] = useState<number>(BET_STEPS[0])
  const [lastWinCents, setLastWinCents] = useState(0)
  const [grid, setGrid] = useState<ApiSymbol[][] | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [betError, setBetError] = useState<string | null>(null)
  const [lastBaseScatters, setLastBaseScatters] = useState<number | null>(null)

  const [session, setSession] = useState<FreeSession | null>(null)
  const [freeLog, setFreeLog] = useState<FreeLogRow[]>([])
  const [freeResult, setFreeResult] = useState<FreeResult | null>(null)
  const [freeBusy, setFreeBusy] = useState(false)
  const [connection, setConnection] = useState<'ok' | 'lost'>('ok')
  const [resumed, setResumed] = useState(false)
  // The base balance is client-held, so only free-game winnings are added to it; this is what was added already.
  const appliedWonCents = useRef(0)
  const api = useRef(freeApi)

  const next = BET_STEPS[BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]) + 1]
  const inFree = session !== null

  function settle(newCents: number) {
    setCents(newCents)
    if (newCents < toCents(bet)) setBet(coveredBet(newCents))
  }

  /** Adds the part of the server's free-game winnings this client has not added yet. */
  function applyWon(wonTotal: number) {
    const delta = toCents(wonTotal) - appliedWonCents.current
    appliedWonCents.current += delta
    if (delta !== 0) setCents((c) => c + delta)
  }

  /** Reads the session from the server; true when it answered. The server decides where free games stand. */
  async function syncFromServer(): Promise<boolean> {
    try {
      const state = await api.current.getFreeGames(getGuestId())
      if (state.active) {
        setSession({
          spinsTotal: state.spinsTotal,
          spinsPlayed: state.spinsPlayed,
          multiplier: state.multiplier,
          wonTotal: state.wonTotal,
          completed: false,
        })
        applyWon(state.wonTotal)
        setResumed(true)
        setFreeResult(null)
      } else {
        // Finished on the server while this client was away.
        setSession((s) => (s ? { ...s, spinsPlayed: s.spinsTotal, completed: true } : s))
      }
      setConnection('ok')
      return true
    } catch {
      return false
    }
  }

  useEffect(() => {
    // A failed first load is not a lost connection: no session is known yet.
    void syncFromServer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function reconnect() {
    if (!(await syncFromServer())) setConnection('lost')
  }

  const reconnectRef = useRef(reconnect)
  reconnectRef.current = reconnect
  useEffect(() => {
    if (connection !== 'lost') return
    const retry = () => void reconnectRef.current()
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [connection])

  async function runSpin() {
    const stake = toCents(bet)
    setSpinning(true)
    setCents(cents - stake)
    try {
      const outcome = await spin(bet, getGuestId())
      const win = toCents(outcome.evaluation.totalWin)
      setGrid(outcome.grid)
      setLastWinCents(win)
      setLastBaseScatters(outcome.grid.flat().filter((s) => s === 'SCATTER').length)
      settle(cents - stake + win)
      if (outcome.freeGames) {
        appliedWonCents.current = 0
        setFreeLog([])
        setFreeResult(null)
        setResumed(false)
        setSession({
          spinsTotal: outcome.freeGames.spins,
          spinsPlayed: 0,
          multiplier: outcome.freeGames.multiplier,
          wonTotal: 0,
          completed: false,
        })
      }
    } catch (err) {
      // Only a rejected bet has UI so far; give the stake back so nothing stays locked.
      if (err instanceof BetRejectedError) setBetError(err.message)
      setCents(cents)
    } finally {
      setSpinning(false)
    }
  }

  function leaveFreeGames() {
    setSession(null)
    setFreeLog([])
    setFreeResult(null)
    setResumed(false)
    setLastBaseScatters(null)
    appliedWonCents.current = 0
  }

  /** Plays the next free spin: no stake is taken, only the win the server credited is added. */
  async function playFreeSpin() {
    if (!session || freeBusy || connection !== 'ok') return
    if (session.completed) return leaveFreeGames()
    const index = session.spinsPlayed + 1
    setFreeBusy(true)
    setResumed(false)
    try {
      const out = await api.current.postFreeSpin(index, getGuestId())
      if (out.replay) {
        // This spin was already played (an earlier answer was lost); take the server's totals.
        await syncFromServer()
        return
      }
      const wonTotal = (toCents(session.wonTotal) + toCents(out.paid)) / 100
      const row = {
        index,
        total: out.freeSpin.total,
        win: out.evaluation.totalWin,
        multiplier: out.multiplier,
        paid: out.paid,
      }
      setGrid(out.grid)
      setLastWinCents(toCents(out.paid))
      setFreeLog((log) => [...log, row])
      setFreeResult({ ...row, scatterCount: out.scatterCount, completed: out.completed })
      setSession({ ...session, spinsPlayed: index, wonTotal, completed: out.completed })
      applyWon(wonTotal)
    } catch {
      // The spin may still finish on the server; keep the session and resync on reconnect.
      setConnection('lost')
    } finally {
      setFreeBusy(false)
    }
  }

  return {
    balance: cents / 100,
    lastWin: lastWinCents / 100,
    bet,
    grid,
    spinning,
    betError,
    freeGames: session,
    freeLog,
    freeResult,
    freeBusy,
    connection,
    resumed,
    lastBaseScatters,
    canPlayFree: inFree && !freeBusy && connection === 'ok' && !spinning,
    canBetDown: !spinning && !inFree && bet > BET_STEPS[0],
    canBetUp: !spinning && !inFree && next !== undefined && toCents(next) <= cents,
    canSpin: !spinning && cents >= toCents(bet),
    betDown: () => {
      setBetError(null)
      setBet(BET_STEPS[Math.max(0, BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]) - 1)])
    },
    betUp: () => {
      setBetError(null)
      if (next !== undefined) setBet(next)
    },
    spin: runSpin,
    playFreeSpin,
    leaveFreeGames,
    reconnect,
  }
}
