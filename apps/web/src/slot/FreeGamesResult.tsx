import type { ReactNode } from 'react'
import type { FreeResult, FreeSession } from './useSlotGame'

interface FreeGamesResultProps {
  session: FreeSession | null
  result: FreeResult | null
  connection: 'ok' | 'lost'
  resumed: boolean
  balance: number
  /** Scatters on the last base spin, when it did not start free games. */
  baseScatters: number | null
}

const credits = (n: number) => `${n} credits`

function Alert({ kind, badge, title, children, role = 'status' }: {
  kind?: 'success' | 'warning'
  badge?: ReactNode
  title: string
  children: ReactNode
  role?: 'status' | 'alert'
}) {
  return (
    <div className={kind ? `alert alert-${kind}` : 'alert'} role={role}>
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        {badge}
        <strong>{title}</strong>
      </div>
      <p className="m-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">{children}</p>
    </div>
  )
}

export function FreeGamesResult({ session, result, connection, resumed, balance, baseScatters }: FreeGamesResultProps) {
  if (!session) {
    if (baseScatters === 2) {
      return (
        <Alert badge={<span className="badge">2 Scatters</span>} title="No free games this spin">
          Free games need 3 or more Scatters.
        </Alert>
      )
    }
    return null
  }

  const next = session.spinsPlayed + 1
  const left = session.spinsTotal - session.spinsPlayed

  if (connection === 'lost') {
    return (
      <Alert
        kind="warning"
        role="alert"
        badge={<span className="spinner" aria-hidden="true" />}
        title={`Connection lost during free spin ${next}`}
      >
        Free spin {next} is finished on our server whatever happens to your connection, and any win from it is already
        in your balance there. Keep this page open; free games continue where they left off when you are back online.
      </Alert>
    )
  }

  if (resumed) {
    return (
      <Alert
        kind="success"
        badge={<span className="badge badge-success">Reconnected</span>}
        title={`Free games resume at free spin ${next} of ${session.spinsTotal}`}
      >
        Any free spin finished while you were offline is already in your balance of {credits(balance)}. {left} free
        spins are left.
      </Alert>
    )
  }

  if (!result) {
    return (
      <Alert
        kind="success"
        badge={<span className="badge badge-success">3 Scatters</span>}
        title="Free games start"
      >
        3 Scatters landed. You get {session.spinsTotal} free spins with every win multiplied by {session.multiplier}.
        Free spins cost no bet.
      </Alert>
    )
  }

  if (result.completed) {
    return (
      <Alert
        kind="success"
        badge={<span className="badge badge-success">Free games complete</span>}
        title={`You won ${credits(session.wonTotal)} in free games`}
      >
        All {session.spinsTotal} free spins are played. Every win was multiplied by {session.multiplier} and added to
        your balance. Your balance is {credits(balance)}.
      </Alert>
    )
  }

  if (result.scatterCount >= 3) {
    return (
      <Alert
        badge={<span className="badge">{result.scatterCount} Scatters in free games</span>}
        title="No new free games"
      >
        {result.scatterCount} Scatters landed on free spin {result.index}, but free games cannot be started again while
        they are running. You still have {left} free spins left of the original {session.spinsTotal}.
      </Alert>
    )
  }

  return (
    <Alert
      kind={result.paid > 0 ? 'success' : undefined}
      badge={<span className="badge badge-success">{`Free spin ${result.index} of ${result.total}`}</span>}
      title={result.paid > 0 ? `You won ${credits(result.paid)}` : 'No win on this free spin'}
    >
      {result.paid > 0
        ? `A win of ${credits(result.win)} was multiplied by ${result.multiplier}, and ${credits(result.paid)} were added to your balance. `
        : ''}
      No bet was charged.
    </Alert>
  )
}
