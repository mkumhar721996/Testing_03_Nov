import { render, screen, within } from '@testing-library/react'
import { FreeSpinLog } from './FreeSpinLog'

describe('FreeSpinLog', () => {
  it('shows the empty state before the first free spin', () => {
    render(<FreeSpinLog rows={[]} />)
    expect(screen.getByText('No free spins played yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('lists bet charged, win, multiplier and paid for each spin (AC3, AC4, AC7)', () => {
    render(<FreeSpinLog rows={[{ index: 4, total: 10, win: 5, multiplier: 2, paid: 10 }]} />)
    const row = within(screen.getByRole('table')).getByRole('row', { name: /Free spin 4 of 10/ })
    const cells = within(row).getAllByRole('cell').map((c) => c.textContent)
    expect(cells).toEqual(['0', '5', 'x2', '10'])
    expect(screen.getByRole('columnheader', { name: 'Bet charged' })).toBeInTheDocument()
  })
})
