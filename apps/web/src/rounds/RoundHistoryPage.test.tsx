import { fireEvent, render, screen, within } from '@testing-library/react'
import { RoundHistoryPage } from './RoundHistoryPage'
import type { Round } from './roundsApi'

const round = (i: number, over: Partial<Round> = {}): Round => ({
  id: `r${i}`,
  bet: 5,
  result: 'loss',
  win: 0,
  balanceAfter: 100 - i,
  playedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 30 - i)).toISOString(),
  ...over,
})

describe('RoundHistoryPage', () => {
  it('shows a loading state while the list loads (AC2)', () => {
    render(<RoundHistoryPage fetchRounds={() => new Promise(() => {})} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your recent rounds')
  })

  it('shows each round with bet, result, win and balance after, in the order given (AC2, AC3, AC7)', async () => {
    const rounds = [round(0, { result: 'win', win: 12.5, balanceAfter: 107.5 }), round(1, { balanceAfter: 95 })]
    render(<RoundHistoryPage fetchRounds={async () => rounds} />)
    const body = (await screen.findAllByRole('row')).slice(1)
    expect(body).toHaveLength(2)
    expect(within(body[0]).getByText('Win')).toBeInTheDocument()
    expect(within(body[0]).getByText('12.50')).toBeInTheDocument()
    expect(within(body[0]).getByText('107.50')).toBeInTheDocument()
    expect(within(body[0]).getByText('5.00')).toBeInTheDocument()
    expect(within(body[1]).getByText('Loss')).toBeInTheDocument()
    expect(within(body[1]).getByText('95.00')).toBeInTheDocument()
  })

  it('renders every row it is given: 20 rounds show 20 rows (AC4, AC5)', async () => {
    render(<RoundHistoryPage fetchRounds={async () => Array.from({ length: 20 }, (_, i) => round(i))} />)
    expect(await screen.findAllByRole('row')).toHaveLength(21)
  })

  it('shows "No rounds yet" and no table or rows when there are none (AC8, AC9)', async () => {
    render(<RoundHistoryPage fetchRounds={async () => []} />)
    expect(await screen.findByRole('heading', { name: 'No rounds yet' })).toBeVisible()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryAllByRole('row')).toHaveLength(0)
  })

  it('shows an error with Retry that reloads the list', async () => {
    const fetchRounds = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue([round(0)])
    render(<RoundHistoryPage fetchRounds={fetchRounds} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Your rounds did not load')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('table')).toBeVisible()
    expect(fetchRounds).toHaveBeenCalledTimes(2)
  })

  it('marks a legacy round without a stored balance', async () => {
    render(<RoundHistoryPage fetchRounds={async () => [round(0, { balanceAfter: null })]} />)
    expect(await screen.findByText('Not recorded')).toBeInTheDocument()
  })

  it('Back to game returns to the game', async () => {
    const onBack = vi.fn()
    render(<RoundHistoryPage fetchRounds={async () => [round(0)]} onBack={onBack} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Back to game' }))
    expect(onBack).toHaveBeenCalled()
  })
})
