import type { ReactNode } from 'react'
import type { Outcome } from './resultsApi'

const ICON_PATHS: Record<string, ReactNode> = {
  check: <path d="M5 12l5 5L20 7" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3l10 18H2L12 3z" />
      <path d="M12 10v5M12 18h.01" />
    </>
  ),
}

/** The badge icon; the word beside it carries the meaning, so the icon is decorative. */
export function BadgeIcon({ name }: { name: 'check' | 'x' | 'info' | 'alert' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
      {ICON_PATHS[name]}
    </svg>
  )
}

const BADGES = {
  passed: { className: 'badge-success', label: 'Passed', icon: 'check' },
  failed: { className: 'badge-danger', label: 'Failed', icon: 'x' },
  not_run: { className: 'badge-neutral', label: 'Not run', icon: 'info' },
} as const

/** A result is always an icon plus a word, never colour alone. */
export function ResultBadge({ outcome }: { outcome: Outcome }) {
  const b = BADGES[outcome]
  return (
    <span className={`badge ${b.className}`}>
      <BadgeIcon name={b.icon} />
      {b.label}
    </span>
  )
}
