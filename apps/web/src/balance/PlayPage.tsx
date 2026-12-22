import { SlotGamePage } from '../slot/SlotGamePage'
import { WalletPanel } from './WalletPanel'
import { useGuestWallet } from './useGuestWallet'

export function PlayPage({ operator }: { operator: string }) {
  const { state, reset, retry } = useGuestWallet(operator)

  if (state.status === 'loading') {
    return (
      <main className="p-[var(--space-3)] text-[var(--color-fg)]" aria-busy="true">
        <p>Loading your wallet</p>
      </main>
    )
  }
  if (state.status === 'invalid-link') {
    return (
      <main className="stack p-[var(--space-3)] text-[var(--color-fg)]">
        <h1>This link is not valid</h1>
        <div className="alert alert-danger" role="alert">
          <p>Check the link you were given, or ask the operator for a new one.</p>
        </div>
      </main>
    )
  }
  if (state.status === 'error') {
    return (
      <main className="stack p-[var(--space-3)] text-[var(--color-fg)]">
        <div className="alert alert-danger" role="alert">
          <p>We could not start your session.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={retry}>
          Try again
        </button>
      </main>
    )
  }
  return (
    <>
      <div className="mx-auto w-full max-w-[640px] p-[var(--space-3)]">
        <WalletPanel
          balance={state.balance}
          onReset={() => void reset()}
          resetting={state.resetting}
          error={state.resetError}
        />
      </div>
      <SlotGamePage key={state.balance} startBalance={state.balance} />
    </>
  )
}
