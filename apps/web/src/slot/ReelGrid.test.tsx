import { render, screen } from '@testing-library/react'
import { ReelGrid } from './ReelGrid'
import { SYMBOL_LABELS } from './symbols'
import type { ApiSymbol } from './symbols'

const grid = [
  ['S1', 'S2', 'S3', 'S4', 'S5'],
  ['S6', 'S7', 'S8', 'S9', 'S10'],
  ['WILD', 'SCATTER', 'S1', 'S2', 'S3'],
] as ApiSymbol[][]

const cells = () => screen.getAllByRole('img', { name: /^Reel \d, row \d/ })

describe('ReelGrid', () => {
  it('shows 15 cells in 5 reels by 3 rows after a spin (AC3)', () => {
    render(<ReelGrid grid={grid} />)
    expect(screen.getByRole('group', { name: /Result grid/ })).toBeInTheDocument()
    expect(cells()).toHaveLength(15)
  })

  it('shows one of the game symbols in every cell', () => {
    render(<ReelGrid grid={grid} />)
    cells().forEach((c) => expect(SYMBOL_LABELS).toContain(c.getAttribute('aria-label')!.split(': ')[1]))
    expect(screen.getByRole('img', { name: 'Reel 1, row 1: A' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Reel 2, row 3: Scatter' })).toBeInTheDocument()
  })

  it('shows 15 skeleton cells and no invented symbols before the first spin', () => {
    const { container } = render(<ReelGrid grid={null} />)
    expect(container.querySelectorAll('.skeleton')).toHaveLength(15)
    expect(screen.queryAllByRole('img', { name: /^Reel \d, row \d/ })).toHaveLength(0)
  })

  it('marks the winning payline cells and paying scatters (AC4, AC16)', () => {
    render(<ReelGrid grid={grid} winCells={[[0, 0], [0, 1]]} scatterCells={[[2, 1]]} />)
    const won = cells().filter((c) => c.getAttribute('aria-label')!.endsWith('part of a win'))
    expect(won).toHaveLength(3)
    expect(screen.getByRole('img', { name: 'Reel 2, row 3: Scatter, part of a win' })).toBeInTheDocument()
  })
})
