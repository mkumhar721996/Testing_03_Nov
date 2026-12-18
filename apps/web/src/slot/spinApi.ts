import { getGuestId } from '../balance/guestId'
import type { ApiSymbol } from './symbols'

export interface SpinOutcome {
  grid: ApiSymbol[][]
  bet: number
  evaluation: { totalWin: number }
  jackpotTrigger: boolean
  /** Set when this spin started free games. */
  freeGames: { spins: number; multiplier: number } | null
}

export interface FreeGamesState {
  active: boolean
  spinsTotal: number
  spinsPlayed: number
  multiplier: number
  wonTotal: number
  balance: number
}

export interface FreeSpinOutcome {
  grid: ApiSymbol[][]
  evaluation: { totalWin: number }
  multiplier: number
  /** The win after the multiplier, as the server credited it. */
  paid: number
  scatterCount: number
  freeSpin: { index: number; total: number; remaining: number }
  completed: boolean
  balance: number
  replay: boolean
}

export { getGuestId }

/** The server refused the bet (HTTP 400); the message is the server's wording. */
export class BetRejectedError extends Error {}

const apiBase = () => (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export async function postSpin(bet: number, guestId: string, signal?: AbortSignal): Promise<SpinOutcome> {
  const res = await fetch(`${apiBase()}/spin`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-guest-id': guestId },
    body: JSON.stringify({ bet }),
    signal,
  })
  if (res.status === 400) {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null
    if (typeof body?.message === 'string') throw new BetRejectedError(body.message)
  }
  if (!res.ok) throw new Error(`Spin failed: ${res.status}`)
  return (await res.json()) as SpinOutcome
}

/** Where free games stand on the server; this is how a reconnecting player resumes. */
export async function getFreeGames(guestId: string, signal?: AbortSignal): Promise<FreeGamesState> {
  const res = await fetch(`${apiBase()}/spin/free`, { headers: { 'x-guest-id': guestId }, signal })
  if (!res.ok) throw new Error(`Free games failed: ${res.status}`)
  return (await res.json()) as FreeGamesState
}

/** Plays free spin `index` (1-based). The server charges no bet and decides the result. */
export async function postFreeSpin(index: number, guestId: string, signal?: AbortSignal): Promise<FreeSpinOutcome> {
  const res = await fetch(`${apiBase()}/spin/free`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-guest-id': guestId },
    body: JSON.stringify({ index }),
    signal,
  })
  if (!res.ok) throw new Error(`Free spin failed: ${res.status}`)
  return (await res.json()) as FreeSpinOutcome
}
