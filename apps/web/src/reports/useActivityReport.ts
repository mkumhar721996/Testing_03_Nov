import { useCallback, useState } from 'react'
import { activityReportApi, type ActivityFigures, type ActivityReportApi } from './activityReportApi'

export interface Range {
  from: string
  to: string
}

type State =
  | { status: 'idle' }
  | { status: 'loading'; range: Range }
  | { status: 'ready'; range: Range; figures: ActivityFigures }
  | { status: 'error'; range: Range }

export function useActivityReport(api: ActivityReportApi = activityReportApi) {
  const [state, setState] = useState<State>({ status: 'idle' })

  const load = useCallback(
    async (range: Range) => {
      setState({ status: 'loading', range })
      try {
        setState({ status: 'ready', range, figures: await api.fetchActivityReport(range.from, range.to) })
      } catch {
        setState({ status: 'error', range })
      }
    },
    [api],
  )

  /** Drops any figures shown, e.g. when the chosen range is refused. */
  const clear = useCallback(() => setState({ status: 'idle' }), [])

  /** Fetches the range of the last attempt again. */
  const retry = useCallback(() => {
    if (state.status === 'error') void load(state.range)
  }, [state, load])

  return { state, load, clear, retry }
}
