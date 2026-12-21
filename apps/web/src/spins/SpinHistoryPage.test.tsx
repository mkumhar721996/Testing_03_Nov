import { fireEvent, render, screen, within } from '@testing-library/react'
import { SpinHistoryPage } from './SpinHistoryPage'
import type { SpinHistoryApi, SpinHistoryRow } from './spinHistoryApi'

function spin(over: Partial<SpinHistoryRow>): SpinHistoryRow {
  return { id: 'x', spunAt: '2026-03-09T10:00:00.000Z', stake: 1, result: 'No win', winAmount: 0, jackpot: false, ...over }
}

const newest = spin({ id: 'c', spunAt: '2026-12-20T10:05:00.000Z', stake: 2, result: 'Win on 2 lines', winAmount: 250, jackpot: true })
const middle = spin({ id: 'b', spunAt: '2026-06-01T09:00:00.000Z', stake: 5 })
const oldest = spin({ id: 'a', spunAt: '2026-03-09T08:00:00.000Z', stake: 10 })

function apiOf(rows: SpinHistoryRow[]): SpinHistoryApi {
  return { fetchSpinHistory: vi.fn().mockResolvedValue(rows) }
}

describe('SpinHistoryPage', () => {
  it('lists the spins newest first with the footer back to the first spin (AC1, AC3, AC9)', async () => {
    render(<SpinHistoryPage api={apiOf([newest, middle, oldest])} />)
    await screen.findByRole('table')
    const rows = screen.getAllByRole('row')
    expect(rows).toHaveLength(4)
    expect(within(rows[1]).getByText('2.00')).toBeInTheDocument()
    expect(within(rows[3]).getByText('10.00')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Showing all 3 spins, back to your first spin on 9 Mar 2026.')
  })

  it('shows time, stake, result and win in a row (AC4)', async () => {
    render(<SpinHistoryPage api={apiOf([newest])} />)
    await screen.findByRole('table')
    const row = screen.getAllByRole('row')[1]
    expect(within(row).getByText('2.00')).toBeInTheDocument()
    expect(within(row).getByText('Win on 2 lines')).toBeInTheDocument()
    expect(within(row).getByText('250.00')).toBeInTheDocument()
    expect(within(row).getByText(/20 Dec 2026/)).toBeInTheDocument()
  })

  it('flags only the jackpot spin (AC5, AC6)', async () => {
    render(<SpinHistoryPage api={apiOf([newest, middle])} />)
    await screen.findByRole('table')
    const [, jackpotRow, plainRow] = screen.getAllByRole('row')
    expect(within(jackpotRow).getByText('Jackpot')).toBeInTheDocument()
    expect(within(plainRow).queryByText('Jackpot')).toBeNull()
  })

  it('shows a message and a Play now link, no table, with no spins (AC7, AC8)', async () => {
    render(<SpinHistoryPage api={apiOf([])} />)
    expect(await screen.findByText('No spins yet')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Play now' })).toHaveAttribute('href', '#/slot')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows a loading status and no table while loading', () => {
    render(<SpinHistoryPage api={{ fetchSpinHistory: () => new Promise(() => {}) }} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading your spins')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('shows an error and retries', async () => {
    const fetchSpinHistory = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue([newest])
    render(<SpinHistoryPage api={{ fetchSpinHistory }} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('We could not load your spins.')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByRole('table')
    expect(fetchSpinHistory).toHaveBeenCalledTimes(2)
  })
})
