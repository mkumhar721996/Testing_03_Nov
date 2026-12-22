import { useCallback, useEffect, useState } from 'react'
import { NotAllowedError, auditApi, type AuditApi, type AuditTrail, type RecordType } from './auditApi'

export function useAuditTrail(api: AuditApi = auditApi) {
  const [trail, setTrail] = useState<AuditTrail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<'failed' | 'not-allowed' | null>(null)
  const [recordType, setRecordType] = useState<RecordType | ''>('')
  const [operatorId, setOperatorId] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let current = true
    setLoading(true)
    api
      .fetchAuditEntries({ ...(recordType ? { recordType } : {}), ...(operatorId ? { operatorId } : {}) })
      .then((next) => {
        if (!current) return
        setTrail(next)
        setError(null)
      })
      .catch((err: unknown) => {
        if (current) setError(err instanceof NotAllowedError ? 'not-allowed' : 'failed')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [api, recordType, operatorId, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  return { trail, loading, error, recordType, setRecordType, operatorId, setOperatorId, retry }
}
