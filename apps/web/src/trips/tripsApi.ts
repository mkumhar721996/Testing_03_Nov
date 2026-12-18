import { request } from '../api/request'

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

export const fetchTrip = (id: string) => request<Trip>(`/trips/${encodeURIComponent(id)}`)

export const addActivity = (id: string, input: NewActivityInput) =>
  request<Activity>(`/trips/${encodeURIComponent(id)}/activities`, { method: 'POST', body: JSON.stringify(input) })

export const tripsApi: TripsApi = { fetchTrip, addActivity }
