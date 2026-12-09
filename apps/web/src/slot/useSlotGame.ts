import { useCallback, useEffect, useRef, useState } from 'react'
import {
  BetRejectedError,
  NetworkError,
  getGuestId,
  spinApi,
  type HistoryRow,
  type SpinApi,
  type SpinOutcome,
} from './spinApi'

export type GameStatus = 'loading' | 'error' | 'ready' | 'spinning' | 'reconnecting'

const PENDING_KEY = 'pending-spin'
const RETRY_MS = 3000

interface PendingSpin {
  spinId: string
  bet: number
}

const cents = (n: number) => Math.round(n * 100) / 100

function readPending(): PendingSpin | null {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY)
    return raw ? (JSON.parse(raw) as PendingSpin) : null
  } catch {
    return null
  }
}

function writePending(pending: PendingSpin | null) {
  try {
    if (pending) sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
    else sessionStorage.removeItem(PENDING_KEY)
  } catch {
    // Without sessionStorage a reload cannot recover the spin; the in-page retry still works.
  }
}

/** The offered step closest to `bet`; the lower one wins a tie. */
export function nearestStep(steps: number[], bet: number): number {
  return steps.reduce((best, s) => (Math.abs(s - bet) < Math.abs(best - bet) ? s : best), steps[0] ?? bet)
}

/** Resolves when the browser reports it is back online, or after a pause, whichever is first. */
function waitToRetry(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('online', done)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, RETRY_MS)
    window.addEventListener('online', done)
  })
}

export function useSlotGame({ api = spinApi }: { api?: SpinApi } = {}) {
  const [status, setStatus] = useState<GameStatus>('loading')
  const [steps, setSteps] = useState<number[]>([])
  const [bet, setBetState] = useState(1)
  const [balance, setBalance] = useState(0)
  const [outcome, setOutcome] = useState<SpinOutcome | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [refused, setRefused] = useState<string | null>(null)
  const [recovered, setRecovered] = useState(false)
  const serverBalance = useRef(0)
  const alive = useRef(true)

  const applyBalance = useCallback((value: number) => {
    serverBalance.current = value
    setBalance(value)
  }, [])

  const refresh = useCallback(async () => {
    const guestId = getGuestId()
    const [config, rows] = await Promise.all([api.fetchSpinConfig(guestId), api.fetchSpinHistory(guestId)])
    if (!alive.current) return null
    applyBalance(config.balance)
    setSteps(config.steps)
    setBetState((b) => (config.steps.includes(b) ? b : nearestStep(config.steps, b)))
    setHistory(rows)
    return config
  }, [api, applyBalance])

  const finish = useCallback(
    (result: SpinOutcome, wasOffline: boolean) => {
      writePending(null)
      setOutcome(result)
      setRecovered(wasOffline)
      applyBalance(result.balance)
      setStatus('ready')
      // The balance and list may include other changes; a failed refresh keeps what the spin said.
      void refresh().catch(() => undefined)
    },
    [applyBalance, refresh],
  )

  const load = useCallback(async () => {
    setStatus('loading')
    try {
      await refresh()
    } catch {
      if (alive.current) setStatus('error')
      return
    }
    const pending = readPending()
    if (pending) {
      // A reload mid-spin: ask for the stored result; none stored means the spin never happened.
      try {
        const stored = await api.fetchSpin(pending.spinId, getGuestId())
        if (!alive.current) return
        if (stored) finish(stored, true)
        else writePending(null)
      } catch {
        // Leave the pending id so the next load asks again.
      }
    }
    if (alive.current) setStatus((s) => (s === 'loading' ? 'ready' : s))
  }, [api, finish, refresh])

  useEffect(() => {
    alive.current = true
    void load()
    return () => {
      alive.current = false
    }
  }, [load])

  const busy = status === 'spinning' || status === 'reconnecting'
  const canSpin = status === 'ready' && steps.includes(bet) && balance >= bet

  const spin = useCallback(async () => {
    if (!canSpin) return
    const guestId = getGuestId()
    const pending = { spinId: crypto.randomUUID(), bet }
    writePending(pending)
    setRefused(null)
    setRecovered(false)
    setStatus('spinning')
    setBalance(cents(serverBalance.current - bet))
    let offline = false
    for (;;) {
      try {
        const result = await api.postSpin(bet, guestId, pending.spinId)
        if (alive.current) finish(result, offline)
        return
      } catch (err) {
        if (!alive.current) return
        if (err instanceof NetworkError) {
          // The spin may have settled; ask again with the SAME id so it is never played twice.
          offline = true
          setStatus('reconnecting')
          await waitToRetry()
          continue
        }
        writePending(null)
        setBalance(serverBalance.current)
        setStatus('ready')
        setRefused(
          err instanceof BetRejectedError ? err.message : 'The spin could not be completed. Try again.',
        )
        return
      }
    }
  }, [api, bet, canSpin, finish])

  const setBet = useCallback(
    (n: number) => {
      setRefused(null)
      setBetState(steps.includes(n) ? n : nearestStep(steps, n))
    },
    [steps],
  )

  return {
    status,
    steps,
    bet,
    setBet,
    balance,
    outcome,
    history,
    refused,
    recovered,
    busy,
    canSpin,
    spin,
    retry: () => void load(),
  }
}
