import { CouldNotRunAlert, formatWhen } from './CouldNotRunAlert'
import { resultsApi, type ResultsApi, type RunResult } from './resultsApi'
import { ResultsError, ResultsLoading } from './ResultsStates'
import { RunSummary } from './RunSummary'
import { StoryResults } from './StoryResults'
import { useChangeRun } from './useChangeRun'

function duration(ms: number | null): string {
  if (ms === null) return ''
  const s = Math.round(ms / 1000)
  return `, took ${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}

function RunBody({ run }: { run: RunResult }) {
  const stories = (
    <>
      <h2 className="section-title">Stories in this run</h2>
      {run.stories.map((s) => (
        <StoryResults key={s.storyKey} story={s} defaultOpen={s.outcome === 'failed'} />
      ))}
    </>
  )
  if (run.status === 'could_not_run') {
    return (
      <>
        <CouldNotRunAlert run={run} />
        {stories}
      </>
    )
  }
  return (
    <>
      <p className="meta">
        Finished {formatWhen(run.finishedAt)}
        {duration(run.durationMs)}.
      </p>
      <RunSummary run={run} />
      {stories}
    </>
  )
}

/** Results of the latest run of one proposed change, per story and per acceptance criterion. */
export function ChangeResultsPage({ changeId, api = resultsApi }: { changeId: string; api?: ResultsApi }) {
  const { state, retry } = useChangeRun(changeId, api)
  const run = state.kind === 'ready' ? state.run : null
  return (
    <main aria-label="Proposed change results">
      <div className="page-head">
        <div>
          <h1>{run ? run.changeTitle : 'Proposed change'}</h1>
          <div className="meta">
            Proposed change #{changeId}
            {run?.branch ? ` · ${run.branch}` : ''}
          </div>
        </div>
      </div>
      {state.kind === 'loading' && <ResultsLoading label="Loading results of the latest run…" rows={4} />}
      {state.kind === 'empty' && (
        <div className="empty-state">
          <h3>No finished run yet</h3>
          <p>Results per story and criterion appear here once a run on this proposed change finishes.</p>
        </div>
      )}
      {state.kind === 'error' && <ResultsError onRetry={retry} />}
      {run && <RunBody run={run} />}
    </main>
  )
}
