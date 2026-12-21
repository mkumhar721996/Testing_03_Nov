import { getGuestId } from '../balance/guestId'

export interface SpinHistoryRow {
  id: string
  spunAt: string
  stake: number
  result: string
  winAmount: number
  jackpot: boolean
}

export interface SpinHistoryApi {
  fetchSpinHistory(guestId: string, signal?: AbortSignal): Promise<SpinHistoryRow[]>
}

export const spinHistoryApi: SpinHistoryApi = {
  async fetchSpinHistory(guestId, signal) {
    const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
    const res = await fetch(`${base}/spins`, { headers: { 'x-guest-id': guestId }, signal })
    if (!res.ok) throw new Error(`Spin history failed: ${res.status}`)
    return (await res.json()) as SpinHistoryRow[]
  },
}

export { getGuestId }
