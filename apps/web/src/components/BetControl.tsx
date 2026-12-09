interface BetControlProps {
  bet: number
  canDecrease: boolean
  canIncrease: boolean
  onDecrease: () => void
  onIncrease: () => void
  errorId?: string
  /** The bet steps the server offers; when given, a chip group lets the player pick one directly. */
  steps?: number[]
  onSelect?: (step: number) => void
  /** Locks the chips (the buttons are locked through `canDecrease` / `canIncrease`). */
  disabled?: boolean
}

const buttonClass = 'btn btn-secondary btn-icon btn-lg'
const chipClass =
  'min-h-[44px] min-w-[44px] cursor-pointer rounded-[var(--radius-md)] border border-solid border-[var(--color-border-strong)] bg-[var(--color-bg)] px-[var(--space-3)] font-[var(--font-weight-medium)] text-[var(--color-fg)] focus-visible:outline focus-visible:outline-[length:var(--focus-ring-width)] focus-visible:outline-[var(--color-focus)] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:border-[var(--color-primary)] aria-pressed:bg-[var(--color-info-bg)] aria-pressed:font-[var(--font-weight-bold)] aria-pressed:text-[var(--color-info)] aria-pressed:shadow-[inset_0_-3px_0_var(--color-primary)]'

export function BetControl({
  bet,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
  errorId,
  steps,
  onSelect,
  disabled = false,
}: BetControlProps) {
  return (
    <div className="flex flex-col gap-[var(--space-3)]">
      <div
        data-wf-id="bet-control"
        role="group"
        aria-label="Bet"
        aria-describedby={errorId}
        className="flex items-center gap-[var(--space-2)]"
      >
        <button type="button" className={buttonClass} aria-label="Decrease bet" disabled={!canDecrease} onClick={onDecrease}>
          <span aria-hidden="true">−</span>
        </button>
        <div className="flex min-w-[96px] flex-col text-center leading-[1.2]">
          <span id="bet-label" className="text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
            Bet
          </span>
          <output
            aria-labelledby="bet-label"
            className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)] tabular-nums"
          >
            {bet}
          </output>
        </div>
        <button type="button" className={buttonClass} aria-label="Increase bet" disabled={!canIncrease} onClick={onIncrease}>
          <span aria-hidden="true">+</span>
        </button>
      </div>
      {steps && (
        <fieldset className="m-0 flex flex-wrap gap-[var(--space-2)] border-0 p-0">
          <legend className="mb-[var(--space-1)] p-0 text-[length:var(--font-size-sm)] text-[var(--color-fg-muted)]">
            Bet steps offered (operator limits)
          </legend>
          {steps.map((step) => (
            <button
              key={step}
              type="button"
              className={chipClass}
              aria-pressed={step === bet}
              disabled={disabled}
              onClick={() => onSelect?.(step)}
            >
              {step}
            </button>
          ))}
        </fieldset>
      )}
    </div>
  )
}
