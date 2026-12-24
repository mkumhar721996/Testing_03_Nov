export type StoryKind = 'web_app' | 'api'
export type Outcome = 'passed' | 'failed' | 'not_run'

export interface CriterionResult {
  text: string
  outcome: Outcome
  failureMessage: string | null
}

export interface StoryResult {
  storyKey: string
  title: string
  kind: StoryKind
  outcome: Outcome
  passedCount: number
  criteria: CriterionResult[]
}

export interface RunResult {
  id: string
  changeId: string
  changeTitle: string
  branch: string | null
  status: 'finished' | 'could_not_run'
  reason: string | null
  finishedAt: string
  durationMs: number | null
  counts: {
    storiesPassed: number
    storiesFailed: number
    criteriaPassed: number
    criteriaFailed: number
    criteriaTotal: number
    storiesTotal: number
  }
  stories: StoryResult[]
}

export type ResultsApi = {
  fetchLatestRun: (changeId: string, signal?: AbortSignal) => Promise<RunResult | null>
  fetchLatestRuns: (signal?: AbortSignal) => Promise<RunResult[]>
}

async function request(path: string, signal?: AbortSignal): Promise<Response> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  return fetch(`${base}${path}`, { signal })
}

/** The latest run of a proposed change, or null when it has none yet (HTTP 404). */
export async function fetchLatestRun(changeId: string, signal?: AbortSignal): Promise<RunResult | null> {
  const res = await request(`/proposed-changes/${encodeURIComponent(changeId)}/runs/latest`, signal)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as RunResult
}

/** The latest run of every proposed change, newest first. */
export async function fetchLatestRuns(signal?: AbortSignal): Promise<RunResult[]> {
  const res = await request('/run-results/latest', signal)
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as RunResult[]
}

export const resultsApi: ResultsApi = { fetchLatestRun, fetchLatestRuns }
