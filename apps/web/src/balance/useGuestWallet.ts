import { useCallback, useEffect, useState } from 'react'
import { enterGuestSession, InvalidLinkError } from './guestSession'
import { claimReset } from './playerBalance'

export type GuestWalletState =
  | { status: 'loading' }
  | { status: 'invalid-link' }
  | { status: 'error' }
  | { status: 'ready'; balance: number; operatorName: string; resetting: boolean; resetError: string | null }

export function useGuestWallet(operator: string) {
  const [state, setState] = useState<GuestWalletState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    enterGuestSession(operator, controller.signal).then(
      (session) => {
        if (controller.signal.aborted) return
        setState({
          status: 'ready',
          balance: session.balance,
          operatorName: session.operator.name,
          resetting: false,
          resetError: null,
        })
      },
      (err: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: err instanceof InvalidLinkError ? 'invalid-link' : 'error' })
      },
    )
    return () => controller.abort()
  }, [operator, attempt])

  const reset = useCallback(async () => {
    setState((s) => (s.status === 'ready' ? { ...s, resetting: true, resetError: null } : s))
    try {
      const balance = await claimReset()
      setState((s) => (s.status === 'ready' ? { ...s, balance, resetting: false } : s))
    } catch {
      setState((s) =>
        s.status === 'ready' ? { ...s, resetting: false, resetError: 'Reset failed. Please try again.' } : s,
      )
    }
  }, [])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, reset, retry }
}
