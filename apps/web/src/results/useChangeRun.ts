import { resultsApi, type ResultsApi, type RunResult } from './resultsApi'
import { useRemote } from './useRemote'

export type ChangeRunState =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'error' }
  | { kind: 'ready'; run: RunResult }

/** The latest run of one proposed change: loading, empty (no run yet), error, or ready. */
export function useChangeRun(changeId: string, api: ResultsApi = resultsApi) {
  const { state, retry } = useRemote(
    (signal) => api.fetchLatestRun(changeId, signal),
    () => false,
  )
  const mapped: ChangeRunState = state.kind === 'ready' ? { kind: 'ready', run: state.data } : state
  return { state: mapped, retry }
}
