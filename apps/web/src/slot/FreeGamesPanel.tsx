import type { FreeSession } from './useSlotGame'

function headline({ spinsTotal, spinsPlayed }: FreeSession): string {
  if (spinsPlayed >= spinsTotal) return `All ${spinsTotal} free spins played`
  return spinsPlayed === 0 ? `${spinsTotal} free spins` : `${spinsPlayed} of ${spinsTotal} played`
}

export function FreeGamesPanel({ session }: { session: FreeSession }) {
  return (
    <div
      data-wf-id="free-games"
      className="flex flex-col gap-[var(--space-2)] rounded-[var(--radius-md)] border-[length:var(--border-width)] border-[var(--color-primary)] bg-[var(--color-info-bg)] p-[var(--space-3)]"
    >
      <div className="flex flex-wrap items-center gap-[var(--space-2)]">
        <span className="badge">Free games</span>
        <strong>{headline(session)}</strong>
      </div>
      <progress
        className="h-[var(--space-2)] w-full accent-[var(--color-primary)]"
        max={session.spinsTotal}
        value={session.spinsPlayed}
        aria-label="Free spins played"
      >
        {session.spinsPlayed} of {session.spinsTotal}
      </progress>
      <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-[var(--space-2)] gap-y-[var(--space-1)] text-[length:var(--font-size-sm)] [&_dd]:m-0 [&_dd]:text-right [&_dd]:font-[var(--font-weight-bold)] [&_dd]:tabular-nums">
        <dt>Free spins left</dt>
        <dd>{session.spinsTotal - session.spinsPlayed}</dd>
        <dt>Win multiplier</dt>
        <dd>x{session.multiplier}</dd>
        <dt>Bet charged</dt>
        <dd>0 credits</dd>
        <dt>Won in free games</dt>
        <dd>{session.wonTotal} credits</dd>
      </dl>
    </div>
  )
}
