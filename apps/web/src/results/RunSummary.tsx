import type { ReactNode } from 'react'
import { ResultBadge } from './ResultBadge'
import type { RunResult } from './resultsApi'

export function SummaryTile({ label, value, badge }: { label: string; value: string; badge?: ReactNode }) {
  return (
    <div className="card">
      <div className="meta">{label}</div>
      <div className="num">{value}</div>
      {badge}
    </div>
  )
}

/** Four tiles for a finished run, from the counts the API derived. */
export function RunSummary({ run }: { run: RunResult }) {
  const c = run.counts
  return (
    <div className="summary">
      <SummaryTile label="Stories passed" value={`${c.storiesPassed} of ${c.storiesTotal}`} badge={<ResultBadge outcome="passed" />} />
      <SummaryTile label="Stories failed" value={String(c.storiesFailed)} badge={c.storiesFailed ? <ResultBadge outcome="failed" /> : null} />
      <SummaryTile label="Criteria passed" value={`${c.criteriaPassed} of ${c.criteriaTotal}`} badge={<ResultBadge outcome="passed" />} />
      <SummaryTile label="Criteria failed" value={String(c.criteriaFailed)} badge={c.criteriaFailed ? <ResultBadge outcome="failed" /> : null} />
    </div>
  )
}
