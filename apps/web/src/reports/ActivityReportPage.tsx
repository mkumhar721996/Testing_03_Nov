import { useEffect, useId, useState, type FormEvent } from 'react'
import { ActivityFigure } from './ActivityFigure'
import { activityReportApi, type ActivityReportApi } from './activityReportApi'
import { useActivityReport, type Range } from './useActivityReport'

interface ActivityReportPageProps {
  api?: ActivityReportApi
  initialRange?: Range
}

const DEFAULT_DAYS = 7
const money = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function defaultRange(): Range {
  const end = new Date()
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - (DEFAULT_DAYS - 1))
  return { from: isoDay(start), to: isoDay(end) }
}

const formatDay = (day: string) => dayFormat.format(new Date(`${day}T00:00:00Z`))
const isBackwards = (r: Range) => Boolean(r.from && r.to && r.to < r.from)

export function ActivityReportPage({ api = activityReportApi, initialRange }: ActivityReportPageProps) {
  const start = initialRange ?? defaultRange()
  const { state, load, clear, retry } = useActivityReport(api)
  const [from, setFrom] = useState(start.from)
  const [to, setTo] = useState(start.to)
  const [refused, setRefused] = useState(isBackwards(start))
  const errorId = useId()
  const hintId = useId()

  useEffect(() => {
    if (!isBackwards(start)) void load(start)
    // The first range is fetched once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function show(e: FormEvent) {
    e.preventDefault()
    if (isBackwards({ from, to })) {
      setRefused(true)
      clear()
      return
    }
    setRefused(false)
    void load({ from, to })
  }

  const loading = state.status === 'loading'

  return (
    <main className="mx-auto w-full max-w-[var(--content-max-width)] p-[var(--space-3)] text-[var(--color-fg)]">
      <div className="page-head">
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Activity report</h1>
        <p>Players of your operator only. Other operators' players are never counted.</p>
      </div>

      <form className="range-form" onSubmit={show}>
        <div className="field">
          <label htmlFor="report-from">From</label>
          <input
            id="report-from"
            className="input"
            type="date"
            value={from}
            disabled={loading}
            onChange={(e) => setFrom(e.target.value)}
          />
          <span className="field-hint">First day included</span>
        </div>
        <div className="field">
          <label htmlFor="report-to">To</label>
          <input
            id="report-to"
            className={refused ? 'input is-invalid' : 'input'}
            type="date"
            value={to}
            disabled={loading}
            aria-invalid={refused || undefined}
            aria-describedby={refused ? errorId : hintId}
            onChange={(e) => setTo(e.target.value)}
          />
          {refused ? (
            <span className="field-error" id={errorId} role="alert">
              The end date must be on or after the start date.
              {from ? ` Choose an end date of ${formatDay(from)} or later.` : ''}
            </span>
          ) : (
            <span className="field-hint" id={hintId}>
              Last day included
            </span>
          )}
        </div>
        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? 'Loading report' : 'Show report'}
        </button>
      </form>

      {refused && <p className="foot">No figures are shown until the date range is valid.</p>}

      {loading && (
        <div className="grid" aria-busy="true">
          {[0, 1, 2, 3].map((i) => (
            <div className="card" key={i}>
              <span className="skeleton" style={{ display: 'block', minHeight: 'var(--space-5)' }} />
            </div>
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <div className="alert alert-danger" role="alert">
          <strong>We could not load the report.</strong>
          <p>Your date range is kept. Check your connection and try again.</p>
          <button className="btn btn-secondary" type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <div className="grid">
            <ActivityFigure label="Spins" value={String(state.figures.spins)} hint="Spins placed in the range" />
            <ActivityFigure
              label="Wins"
              value={money.format(state.figures.winsAmount)}
              hint={`${state.figures.winningSpins} winning ${state.figures.winningSpins === 1 ? 'spin' : 'spins'}`}
            />
            <ActivityFigure
              label="Active players"
              value={String(state.figures.activePlayers)}
              hint="Placed at least one spin in the range"
            />
            <ActivityFigure
              label="Jackpot hits"
              value={String(state.figures.jackpotHits)}
              hint="Spins that hit the jackpot"
            />
          </div>
          <p className="foot" role="status">
            Counting spins from {formatDay(state.range.from)} through {formatDay(state.range.to)}, both days included.
          </p>
        </>
      )}
    </main>
  )
}
