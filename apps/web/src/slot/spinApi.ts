import { getGuestId } from '../balance/guestId'
import type { ApiSymbol } from './symbols'

export interface PaylineWin {
  /** 1-based payline number (1..10). */
  payline: number
  symbol: string
  count: number
  win: number
  /** `[row, reel]` cells of the winning run, 0-based. */
  positions: [number, number][]
}

export interface ScatterWin {
  count: number
  win: number
  positions: [number, number][]
}

export interface SpinOutcome {
  spinId: string
  grid: ApiSymbol[][]
  bet: number
  evaluation: { totalWin: number; wins: PaylineWin[]; scatterWin: ScatterWin | null }
  jackpotTrigger: boolean
  /** The player's balance after the spin was settled by the server. */
  balance: number
  payout: number
}

export interface SpinConfig {
  steps: number[]
  balance: number
}

export interface HistoryRow {
  id: string
  spunAt: string
  bet: number
  result: string
  payout: number
}

export interface SpinApi {
  postSpin(bet: number, guestId: string, spinId: string, signal?: AbortSignal): Promise<SpinOutcome>
  fetchSpinConfig(guestId: string): Promise<SpinConfig>
  fetchSpinHistory(guestId: string): Promise<HistoryRow[]>
  /** Resolves null when the server has no such spin. */
  fetchSpin(spinId: string, guestId: string): Promise<SpinOutcome | null>
}

export { getGuestId }

/** The server refused the bet (HTTP 400); the message is the server's wording. */
export class BetRejectedError extends Error {}

/** The request never got an answer (connection dropped); the spin may still have been settled. */
export class NetworkError extends Error {}

const base = () => (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

async function request(path: string, guestId: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(`${base()}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', 'x-guest-id': guestId },
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new NetworkError('The connection was lost.')
  }
}

export async function postSpin(
  bet: number,
  guestId: string,
  spinId: string,
  signal?: AbortSignal,
): Promise<SpinOutcome> {
  const res = await request('/spin', guestId, { method: 'POST', body: JSON.stringify({ bet, spinId }), signal })
  if (res.status === 400) {
    const body = (await res.json().catch(() => null)) as { message?: unknown } | null
    if (typeof body?.message === 'string') throw new BetRejectedError(body.message)
  }
  if (!res.ok) throw new Error(`Spin failed: ${res.status}`)
  return (await res.json()) as SpinOutcome
}

export async function fetchSpinConfig(guestId: string): Promise<SpinConfig> {
  const res = await request('/spin/config', guestId)
  if (!res.ok) throw new Error(`Config failed: ${res.status}`)
  return (await res.json()) as SpinConfig
}

export async function fetchSpinHistory(guestId: string): Promise<HistoryRow[]> {
  const res = await request('/spin/history', guestId)
  if (!res.ok) throw new Error(`History failed: ${res.status}`)
  return (await res.json()) as HistoryRow[]
}

export async function fetchSpin(spinId: string, guestId: string): Promise<SpinOutcome | null> {
  const res = await request(`/spin/${spinId}`, guestId)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Spin lookup failed: ${res.status}`)
  return (await res.json()) as SpinOutcome
}

export const spinApi: SpinApi = { postSpin, fetchSpinConfig, fetchSpinHistory, fetchSpin }
