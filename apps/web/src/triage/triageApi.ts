export type FailureLabel = 'real_defect' | 'flaky' | 'outdated'

export interface FailureRow {
  testId: string
  title: string
  featureId: string
  label: FailureLabel
  reruns: number
  rerunOutcomes: ('passed' | 'failed')[]
  reportedAsRealDefect: boolean
}

export async function fetchFailures(runId: string): Promise<FailureRow[]> {
  const base = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
  const res = await fetch(`${base}/runs/${encodeURIComponent(runId)}/failures`, {
    headers: { 'content-type': 'application/json' },
  })
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return (await res.json()) as FailureRow[]
}

export const triageApi = { fetchFailures }
