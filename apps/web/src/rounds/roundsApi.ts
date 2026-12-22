import { getGuestId } from '../balance/guestId'

export interface Round {
  id: string
  bet: number
  result: 'win' | 'loss'
  win: number
  /** Null for rounds recorded before the balance was stored. */
  balanceAfter: number | null
  playedAt: string
}

/** The player's newest rounds (at most 20), newest first. */
export async function fetchRecentRounds(signal?: AbortSignal): Promise<Round[]> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}/rounds`, { signal, headers: { 'x-guest-id': getGuestId() } })
  if (!res.ok) throw new Error(`Rounds failed: ${res.status}`)
  return ((await res.json()) as { rounds: Round[] }).rounds
}
