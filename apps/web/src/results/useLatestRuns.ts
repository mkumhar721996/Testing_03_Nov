import { resultsApi, type ResultsApi, type RunResult } from './resultsApi'
import { useRemote } from './useRemote'

export type LatestRunsState =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'error' }
  | { kind: 'ready'; runs: RunResult[] }

/** The latest run of every proposed change: loading, empty (no runs yet), error, or ready. */
export function useLatestRuns(api: ResultsApi = resultsApi) {
  const { state, retry } = useRemote(
    (signal) => api.fetchLatestRuns(signal),
    (runs) => runs.length === 0,
  )
  const mapped: LatestRunsState = state.kind === 'ready' ? { kind: 'ready', runs: state.data } : state
  return { state: mapped, retry }
}
