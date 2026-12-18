import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { ActivityKind, NewActivityInput, TripDay } from './tripsApi'

const KINDS: ActivityKind[] = ['Sight', 'Food', 'Transport', 'Stay', 'Flight']
const NAME_ERROR = 'Enter a name for this activity.'

interface Props {
  days: TripDay[]
  onCancel: () => void
  onSubmit: (input: NewActivityInput) => Promise<void>
}

export function AddActivityDialog({ days, onCancel, onSubmit }: Props) {
  const nameRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [day, setDay] = useState(days[0]?.date ?? '')
  const [time, setTime] = useState('09:00')
  const [kind, setKind] = useState<ActivityKind>('Sight')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    nameRef.current?.focus()
    return () => opener?.focus()
  }, [])

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === 'Escape') return onCancel()
    if (e.key !== 'Tab') return
    const items = formRef.current?.querySelectorAll<HTMLElement>('input, select, button:not([disabled])')
    if (!items?.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError(NAME_ERROR)
      nameRef.current?.focus()
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSubmit({ name: name.trim(), day, time, kind })
    } catch {
      setError('We could not add this activity. Try again.')
      setSaving(false)
    }
  }

  return (
    <>
      <div className="backdrop" onClick={onCancel} />
      <form
        ref={formRef}
        className="modal stack"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-activity-title"
        onSubmit={submit}
        onKeyDown={onKeyDown}
        noValidate
      >
        <h2 id="add-activity-title">Add activity</h2>
        <div className="field">
          <label htmlFor="activity-name">Activity</label>
          <input
            id="activity-name"
            ref={nameRef}
            className="input"
            value={name}
            aria-invalid={error === NAME_ERROR}
            aria-describedby={error ? 'activity-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {error && (
            <span id="activity-error" className="field-error" role="alert">
              {error}
            </span>
          )}
        </div>
        <div className="field">
          <label htmlFor="activity-day">Day</label>
          <select id="activity-day" className="select" value={day} onChange={(e) => setDay(e.target.value)}>
            {days.map((d) => (
              <option key={d.date} value={d.date}>
                {d.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="activity-time">Time</label>
          <input
            id="activity-time"
            type="time"
            className="input"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="activity-kind">Type</label>
          <select
            id="activity-kind"
            className="select"
            value={kind}
            onChange={(e) => setKind(e.target.value as ActivityKind)}
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>
        <div className="cluster">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            Add activity
          </button>
        </div>
      </form>
    </>
  )
}
