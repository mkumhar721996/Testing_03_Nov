import { useCallback, useEffect, useRef, useState } from 'react'
import { getGuestId, spinHistoryApi, type SpinHistoryApi, type SpinHistoryRow } from './spinHistoryApi'

export function useSpinHistory(api: SpinHistoryApi = spinHistoryApi) {
  const [rows, setRows] = useState<SpinHistoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const mounted = useRef(true)

  const load = useCallback(async () => {
    try {
      const result = await api.fetchSpinHistory(getGuestId())
      if (!mounted.current) return
      setRows(result)
      setError(false)
    } catch {
      if (mounted.current) setError(true)
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [api])

  useEffect(() => {
    mounted.current = true
    void load()
    return () => {
      mounted.current = false
    }
  }, [load])

  function retry() {
    setLoading(true)
    void load()
  }

  return { rows, loading, error, retry }
}
