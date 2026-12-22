import { act, renderHook, waitFor } from '@testing-library/react'
import { InvalidLinkError } from './guestSession'
import * as guestSession from './guestSession'
import * as playerBalance from './playerBalance'
import { useGuestWallet } from './useGuestWallet'

vi.mock('./guestSession', async (orig) => ({ ...(await orig<typeof import('./guestSession')>()), enterGuestSession: vi.fn() }))
vi.mock('./playerBalance', async (orig) => ({ ...(await orig<typeof import('./playerBalance')>()), claimReset: vi.fn() }))

const enter = vi.mocked(guestSession.enterGuestSession)
const claim = vi.mocked(playerBalance.claimReset)

beforeEach(() => vi.resetAllMocks())

describe('useGuestWallet', () => {
  it('becomes ready with the server balance and operator name', async () => {
    enter.mockResolvedValue({ guestId: 'g', balance: 250, operator: { slug: 'acme', name: 'Acme' } })
    const { result } = renderHook(() => useGuestWallet('acme'))
    await waitFor(() => expect(result.current.state.status).toBe('ready'))
    expect(result.current.state).toMatchObject({ balance: 250, operatorName: 'Acme', resetting: false })
  })

  it('reports an invalid link apart from other errors', async () => {
    enter.mockRejectedValue(new InvalidLinkError('x'))
    const { result } = renderHook(() => useGuestWallet('nope'))
    await waitFor(() => expect(result.current.state.status).toBe('invalid-link'))
  })

  it('takes the balance the server returns from a reset', async () => {
    enter.mockResolvedValue({ guestId: 'g', balance: 0, operator: { slug: 'acme', name: 'Acme' } })
    claim.mockResolvedValue(100)
    const { result } = renderHook(() => useGuestWallet('acme'))
    await waitFor(() => expect(result.current.state.status).toBe('ready'))
    await act(() => result.current.reset())
    expect(result.current.state).toMatchObject({ balance: 100, resetting: false, resetError: null })
  })
})
