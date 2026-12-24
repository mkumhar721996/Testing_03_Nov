import { formatWhen } from './CouldNotRunAlert'
import { BadgeIcon, ResultBadge } from './ResultBadge'
import { resultsApi, type ResultsApi, type RunResult } from './resultsApi'
import { ResultsError, ResultsLoading } from './ResultsStates'
import { SummaryTile } from './RunSummary'
import { StoryResults } from './StoryResults'
import { useLatestRuns } from './useLatestRuns'

/** Totals over finished runs only: a run that could not run is counted apart and never as failing. */
function totals(runs: RunResult[]) {
  const finished = runs.filter((r) => r.status === 'finished')
  const sum = (pick: (r: RunResult) => number) => finished.reduce((n, r) => n + pick(r), 0)
  return {
    storiesPassed: sum((r) => r.counts.storiesPassed),
    storiesFailed: sum((r) => r.counts.storiesFailed),
    storiesTotal: sum((r) => r.counts.storiesTotal),
    criteriaPassed: sum((r) => r.counts.criteriaPassed),
    criteriaTotal: sum((r) => r.counts.criteriaTotal),
    couldNotRun: runs.length - finished.length,
  }
}

function ChangeRunCard({ run }: { run: RunResult }) {
  const blocked = run.status === 'could_not_run'
  return (
    <section className="card change-card">
      <div className="page-head page-head-tight">
        <div>
          <strong>
            <a className="tbl-link" href={`#/items/${encodeURIComponent(run.changeId)}`}>
              {run.changeTitle}
            </a>
          </strong>
          <div className="meta">Latest run {formatWhen(run.finishedAt)}</div>
        </div>
        {blocked ? (
          <span className="badge badge-neutral">
            <BadgeIcon name="alert" />
            Could not run
          </span>
        ) : (
          <ResultBadge outcome={run.counts.storiesFailed ? 'failed' : 'passed'} />
        )}
      </div>
      {blocked ? (
        <p>{run.reason}</p>
      ) : (
        <p className="meta">
          {run.counts.storiesPassed} of {run.counts.storiesTotal} stories passed, {run.counts.criteriaPassed} of{' '}
          {run.counts.criteriaTotal} criteria passed
        </p>
      )}
      {run.stories.map((s) => (
        <StoryResults key={s.storyKey} story={s} defaultOpen={s.outcome === 'failed'} />
      ))}
    </section>
  )
}

/** The latest run of each proposed change with its per-story and per-criterion results. */
export function ResultsDashboardPage({ api = resultsApi }: { api?: ResultsApi }) {
  const { state, retry } = useLatestRuns(api)
  return (
    <main aria-label="Dashboard">
      <div className="page-head">
        <h1>Dashboard</h1>
      </div>
      {state.kind === 'loading' && <ResultsLoading label="Loading latest results…" rows={3} />}
      {state.kind === 'empty' && (
        <div className="empty-state">
          <h3>No runs yet</h3>
          <p>Once a proposed change has a finished run, its pass and fail results per story and criterion show here.</p>
        </div>
      )}
      {state.kind === 'error' && <ResultsError onRetry={retry} />}
      {state.kind === 'ready' && <DashboardBody runs={state.runs} />}
    </main>
  )
}

function DashboardBody({ runs }: { runs: RunResult[] }) {
  const t = totals(runs)
  return (
    <>
      <div className="summary">
        <SummaryTile label="Stories passing" value={`${t.storiesPassed} of ${t.storiesTotal}`} badge={<ResultBadge outcome="passed" />} />
        <SummaryTile label="Stories failing" value={String(t.storiesFailed)} badge={t.storiesFailed ? <ResultBadge outcome="failed" /> : null} />
        <SummaryTile label="Criteria passing" value={`${t.criteriaPassed} of ${t.criteriaTotal}`} badge={<ResultBadge outcome="passed" />} />
        <SummaryTile label="Runs could not run" value={String(t.couldNotRun)} badge={<ResultBadge outcome="not_run" />} />
      </div>
      <h2 className="section-title">Latest run per proposed change</h2>
      {runs.map((r) => (
        <ChangeRunCard key={r.changeId} run={r} />
      ))}
    </>
  )
}
