import { fireEvent, render, screen } from '@testing-library/react'
import { PlayPage } from './PlayPage'
import { InvalidLinkError } from './guestSession'
import * as guestSession from './guestSession'
import * as playerBalance from './playerBalance'

vi.mock('./guestSession', async (orig) => ({ ...(await orig<typeof import('./guestSession')>()), enterGuestSession: vi.fn() }))
vi.mock('./playerBalance', async (orig) => ({ ...(await orig<typeof import('./playerBalance')>()), claimReset: vi.fn() }))

const enter = vi.mocked(guestSession.enterGuestSession)
const claim = vi.mocked(playerBalance.claimReset)
const session = (balance: number) => ({ guestId: 'g', balance, operator: { slug: 'acme', name: 'Acme' } })

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('PlayPage', () => {
  it('starts a guest session without asking to register (AC1)', async () => {
    enter.mockResolvedValue(session(100))
    render(<PlayPage operator="acme" />)
    expect(await screen.findByText('100 credits')).toBeInTheDocument()
    expect(screen.queryByLabelText(/password|email/i)).toBeNull()
    expect(enter).toHaveBeenCalledWith('acme', expect.anything())
  })

  it('shows the server balance (AC7)', async () => {
    enter.mockResolvedValue(session(40))
    render(<PlayPage operator="acme" />)
    expect(await screen.findByText('40 credits')).toBeInTheDocument()
    expect(screen.getByText('Balance').nextSibling).toHaveTextContent('40.00')
  })

  it('shows an error page for an invalid link and stores no guest id (AC15)', async () => {
    enter.mockRejectedValue(new InvalidLinkError('This link is not valid'))
    render(<PlayPage operator="nope" />)
    expect(await screen.findByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(localStorage.getItem('guest-id')).toBeNull()
  })

  it('offers a retry on another failure', async () => {
    enter.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(session(100))
    render(<PlayPage operator="acme" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('100 credits')).toBeInTheDocument()
  })

  it('resets at zero and shows the starting balance (AC5, AC18)', async () => {
    enter.mockResolvedValue(session(0))
    claim.mockResolvedValue(100)
    render(<PlayPage operator="acme" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset to starting balance' }))
    expect(await screen.findByText('100 credits')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull()
  })

  it('shows an error when the reset is refused (AC16)', async () => {
    enter.mockResolvedValue(session(0))
    claim.mockRejectedValue(new Error('Reset failed: 400'))
    render(<PlayPage operator="acme" />)
    fireEvent.click(await screen.findByRole('button', { name: 'Reset to starting balance' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Reset failed')
    expect(screen.getByText('0 credits')).toBeInTheDocument()
  })
})
