import { useCallback, useEffect, useState } from 'react'

export type RemoteState<T> = { kind: 'loading' } | { kind: 'empty' } | { kind: 'error' } | { kind: 'ready'; data: T }

/** Loads with an abortable fetch; `null` or an empty array from `load` is the empty state. */
export function useRemote<T>(load: (signal: AbortSignal) => Promise<T | null>, isEmpty: (data: T) => boolean) {
  const [state, setState] = useState<RemoteState<T>>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setState(data === null || isEmpty(data) ? { kind: 'empty' } : { kind: 'ready', data })
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: 'error' })
      },
    )
    return () => controller.abort()
    // `load` and `isEmpty` are rebuilt every render by the callers; the attempt counter drives refetching.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  const retry = useCallback(() => {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
