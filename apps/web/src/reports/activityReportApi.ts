import { NotAdminError } from '../capacity/capacityApi'
import { identityHeaders } from '../capacity/identity'

export interface ActivityFigures {
  spins: number
  winsAmount: number
  winningSpins: number
  activePlayers: number
  jackpotHits: number
}

export interface ActivityReportApi {
  fetchActivityReport(from: string, to: string): Promise<ActivityFigures>
}

export async function fetchActivityReport(from: string, to: string): Promise<ActivityFigures> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}/reports/activity?from=${from}&to=${to}`, {
    headers: { 'content-type': 'application/json', ...identityHeaders() },
  })
  if (res.status === 403) throw new NotAdminError()
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as ActivityFigures
}

export const activityReportApi: ActivityReportApi = { fetchActivityReport }
