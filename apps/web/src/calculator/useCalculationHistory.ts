import { useCallback, useEffect, useRef, useState } from 'react'
import { addEntry, loadHistory, saveHistory, type HistoryEntry } from './historyStore'

export type HistoryStatus = 'loading' | 'ready'

export function useCalculationHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [status, setStatus] = useState<HistoryStatus>('loading')
  const latest = useRef<HistoryEntry[]>([])

  useEffect(() => {
    latest.current = loadHistory()
    setEntries(latest.current)
    setStatus('ready')
  }, [])

  const record = useCallback((expression: string, result: string) => {
    latest.current = addEntry(latest.current, { expression, result, completedAt: new Date().toISOString() })
    saveHistory(latest.current)
    setEntries(latest.current)
  }, [])

  return { entries, record, status }
}
