import { useCallback, useEffect, useState } from 'react'
import { fetchRecentRounds, type Round } from './roundsApi'

export type RoundsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; rounds: Round[] }

export function useRecentRounds(fetcher: (signal?: AbortSignal) => Promise<Round[]> = fetchRecentRounds) {
  const [state, setState] = useState<RoundsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetcher(controller.signal).then(
      (rounds) => {
        if (!controller.signal.aborted) setState({ status: 'loaded', rounds })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
    // fetcher is intentionally excluded: a new inline function must not refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
