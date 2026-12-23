import { getGuestId } from '../balance/guestId'
import type { ApiSymbol } from './symbols'

export interface SpinOutcome {
  spinId: string
  grid: ApiSymbol[][]
  bet: number
  evaluation: { totalWin: number }
  jackpotTrigger: boolean
}

export { getGuestId }

/** The server refused the bet (HTTP 400); the message is the server's wording. */
export class BetRejectedError extends Error {}

export async function postSpin(bet: number, guestId: string, signal?: AbortSignal): Promise<SpinOutcome> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}/spin`, {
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

export interface CollectOutcome {
  credited: number
  balance: number
  alreadyCollected: boolean
}

export async function postCollect(spinId: string, guestId: string, signal?: AbortSignal): Promise<CollectOutcome> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}/spin/${spinId}/collect`, {
    method: 'POST',
    headers: { 'x-guest-id': guestId },
    signal,
  })
  if (!res.ok) throw new Error(`Collect failed: ${res.status}`)
  return (await res.json()) as CollectOutcome
}
