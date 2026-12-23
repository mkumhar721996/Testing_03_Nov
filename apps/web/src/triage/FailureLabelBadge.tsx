import type { FailureLabel } from './triageApi'

// prototype-utils.css defines no info badge, so "outdated" takes the info tokens directly.
const LABELS: Record<FailureLabel, { text: string; className: string }> = {
  real_defect: { text: 'Real defect', className: 'badge badge-danger' },
  flaky: { text: 'Flaky', className: 'badge badge-warning' },
  outdated: { text: 'Outdated', className: 'badge bg-[var(--color-info-bg)] text-[var(--color-info)]' },
}

export function FailureLabelBadge({ label }: { label: FailureLabel }) {
  const { text, className } = LABELS[label]
  return <span className={className}>{text}</span>
}
