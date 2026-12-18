import './trips.css'
import { useEffect, useState } from 'react'
import { AddActivityDialog } from './AddActivityDialog'
import type { ActivityKind, TripsApi } from './tripsApi'
import { useTrip } from './useTrip'

interface Filter {
  id: 'all' | ActivityKind
  label: string
}

const FILTERS: Filter[] = [
  { id: 'all', label: 'All' },
  { id: 'Sight', label: 'Sights' },
  { id: 'Food', label: 'Food' },
  { id: 'Transport', label: 'Transport' },
]

const dateFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Formats an ISO date (YYYY-MM-DD) as e.g. "Wed 13 May", in UTC so no local zone shifts the day. */
function formatDay(iso: string): string {
  return dateFormat
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(',', '')
}

export function TripItineraryPage({ id, api }: { id: string; api?: TripsApi }) {
  const { trip, loading, error, retry, add } = useTrip(id, api)
  const [filter, setFilter] = useState<Filter['id']>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toast])

  if (loading) {
    return (
      <main className="trip-page" aria-label="Trip itinerary">
        <div className="days-scroll">
          <div className="kanban" aria-busy="true">
            {[1, 2, 3].map((n) => (
              <div key={n} className="kanban-col day-col">
                <span className="skeleton skeleton-card" />
                <span className="skeleton skeleton-card" />
              </div>
            ))}
          </div>
        </div>
      </main>
    )
  }

  if (error || !trip) {
    return (
      <main className="trip-page" aria-label="Trip itinerary">
        <div className="alert alert-danger" role="alert">
          <p>We could not load this trip</p>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            Try again
          </button>
        </div>
      </main>
    )
  }

  const total = trip.days.reduce((n, d) => n + d.activities.length, 0)
  const matches = (kind: ActivityKind) => filter === 'all' || kind === filter
  const visible = trip.days.reduce((n, d) => n + d.activities.filter((a) => matches(a.kind)).length, 0)

  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setToast(`Link to ${trip!.name} copied`)
    } catch {
      setToast('Could not copy the link')
    }
  }

  return (
    <main className="trip-page" aria-label="Trip itinerary">
      <header className="page-header">
        <div className="stack">
          <h1>{trip.name}</h1>
          <p className="text-muted">
            {formatDay(trip.startDate)} – {formatDay(trip.endDate)} · {trip.days.length}{' '}
            {trip.days.length === 1 ? 'day' : 'days'}
          </p>
        </div>
        <div className="cluster">
          <button type="button" className="btn btn-secondary" onClick={() => void share()}>
            Share trip
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setDialogOpen(true)}>
            Add activity
          </button>
        </div>
      </header>

      {total === 0 ? (
        <div className="empty-state">
          <h3>No activities planned yet</h3>
          <p className="text-muted">Add the first thing you want to do on this trip.</p>
          <button type="button" className="btn btn-primary" onClick={() => setDialogOpen(true)}>
            Add an activity
          </button>
        </div>
      ) : (
        <>
          <div className="trip-toolbar">
            <div className="cluster" role="group" aria-label="Filter by type">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="chip"
                  aria-pressed={filter === f.id}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <p role="status" className="text-muted">
              {visible} {visible === 1 ? 'activity' : 'activities'}
            </p>
          </div>
          <div className="days-scroll">
            <div className="kanban">
              {trip.days.map((day) => {
                const shown = day.activities.filter((a) => matches(a.kind))
                return (
                  <section key={day.date} className="kanban-col day-col" aria-label={day.label}>
                    <div className="col-head">
                      <h2>{day.label}</h2>
                      <span className="text-muted">{formatDay(day.date)}</span>
                    </div>
                    {day.activities.length === 0 && (
                      <p className="text-muted">Nothing planned. Add an activity for this day.</p>
                    )}
                    {shown.map((a) => (
                      <article key={a.id} className="card activity">
                        <strong>{a.name}</strong>
                        <div className="activity-meta">
                          <span>{a.time}</span>
                          <span className="badge">{a.kind}</span>
                        </div>
                      </article>
                    ))}
                  </section>
                )
              })}
            </div>
          </div>
        </>
      )}

      {dialogOpen && (
        <AddActivityDialog
          days={trip.days}
          onCancel={() => setDialogOpen(false)}
          onSubmit={async (input) => {
            const refreshed = await add(input)
            setDialogOpen(false)
            if (!refreshed) setToast('Saved, but the itinerary could not be refreshed')
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  )
}
