import { useCallback, useEffect, useState } from 'react'
import { tripsApi, type NewActivityInput, type Trip, type TripsApi } from './tripsApi'

export function useTrip(id: string, api: TripsApi = tripsApi) {
  const [trip, setTrip] = useState<Trip | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      setTrip(await api.fetchTrip(id))
      setError(false)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [api, id])

  useEffect(() => {
    void load()
  }, [load])

  /** Saves one activity and refetches the trip; a failed save rethrows so the dialog can stay open. */
  async function add(input: NewActivityInput) {
    await api.addActivity(id, input)
    await load()
  }

  function retry() {
    setLoading(true)
    void load()
  }

  return { trip, loading, error, retry, add }
}
