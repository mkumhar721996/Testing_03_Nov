interface ActivityFigureProps {
  label: string
  value: string
  hint: string
}

export function ActivityFigure({ label, value, hint }: ActivityFigureProps) {
  return (
    <div className="card">
      <dl className="figure">
        <dt>{label}</dt>
        <dd className="value">{value}</dd>
        <dd className="hint">{hint}</dd>
      </dl>
    </div>
  )
}
