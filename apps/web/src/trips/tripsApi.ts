import { identityHeaders } from '../capacity/identity'

export type ActivityKind = 'Sight' | 'Food' | 'Transport' | 'Stay' | 'Flight'

export interface Activity {
  id: string
  name: string
  time: string
  kind: ActivityKind
}

export interface TripDay {
  label: string
  date: string
  activities: Activity[]
}

export interface Trip {
  id: string
  name: string
  startDate: string
  endDate: string
  days: TripDay[]
}

export interface NewActivityInput {
  name: string
  day: string
  time: string
  kind: ActivityKind
}

export interface TripsApi {
  fetchTrip(id: string): Promise<Trip>
  addActivity(id: string, input: NewActivityInput): Promise<Activity>
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...identityHeaders() },
  })
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as T
}

export const fetchTrip = (id: string) => request<Trip>(`/trips/${encodeURIComponent(id)}`)

export const addActivity = (id: string, input: NewActivityInput) =>
  request<Activity>(`/trips/${encodeURIComponent(id)}/activities`, { method: 'POST', body: JSON.stringify(input) })

export const tripsApi: TripsApi = { fetchTrip, addActivity }
