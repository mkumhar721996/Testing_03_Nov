import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SlotGamePage } from './SlotGamePage'
import { BetRejectedError, type FreeGamesState, type FreeSpinOutcome, type SpinOutcome } from './spinApi'

const grid = [0, 1, 2].map(() => ['S1', 'S2', 'S3', 'S4', 'S5']) as SpinOutcome['grid']
const outcome = (totalWin = 0, freeGames: SpinOutcome['freeGames'] = null, g = grid): SpinOutcome => ({
  grid: g,
  bet: 1,
  evaluation: { totalWin },
  jackpotTrigger: false,
  freeGames,
})
const withScatters = (n: number) => {
  const g = grid.map((row) => [...row])
  for (let i = 0; i < n; i++) g[i % 3][i] = 'SCATTER'
  return g
}
const running = (spinsPlayed: number, wonTotal = 0): FreeGamesState => ({
  active: true,
  spinsTotal: 10,
  spinsPlayed,
  multiplier: 2,
  wonTotal,
  balance: 0,
})
const freeSpin = (index: number, paid = 0, extra: Partial<FreeSpinOutcome> = {}): FreeSpinOutcome => ({
  grid,
  evaluation: { totalWin: paid / 2 },
  multiplier: 2,
  paid,
  scatterCount: 0,
  freeSpin: { index, total: 10, remaining: 10 - index },
  completed: index === 10,
  balance: 0,
  replay: false,
  ...extra,
})
const api = (state: FreeGamesState, post = vi.fn()) => ({ getFreeGames: vi.fn().mockResolvedValue(state), postFreeSpin: post })
const balanceText = () => screen.getByText('Balance').nextSibling

function held() {
  let resolve!: (o: SpinOutcome) => void
  const spin = vi.fn().mockReturnValue(new Promise<SpinOutcome>((r) => (resolve = r)))
  return { spin, resolve }
}

describe('SlotGamePage', () => {
  it('shows the idle screen (AC1, AC8, AC10, AC12, AC13)', () => {
    render(<SlotGamePage spin={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Wheels Go round Tiger' })).toBeInTheDocument()
    expect(balanceText()).toHaveTextContent('1000.00')
    expect(screen.getByText('Last win').nextSibling).toHaveTextContent('0.00')
    expect(screen.getByLabelText('Bet', { selector: 'output' })).toHaveTextContent(/^1$/)
    expect(screen.getByRole('button', { name: 'Decrease bet' })).toBeDisabled()
  })

  it('shows the free-games block, locks the bet and offers free spin 1 (AC1, AC3, AC6)', async () => {
    render(<SlotGamePage spin={vi.fn()} freeApi={api(running(0))} />)
    expect(await screen.findByRole('button', { name: 'Play free spin 1 of 10' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Decrease bet' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
    expect(screen.getByText('Free spins left').nextSibling).toHaveTextContent('10')
    expect(screen.getByText('Win multiplier').nextSibling).toHaveTextContent('x2')
    expect(screen.getByText('Bet charged').nextSibling).toHaveTextContent('0 credits')
    expect(screen.getByRole('progressbar', { name: 'Free spins played' })).toHaveAttribute('value', '0')
    expect(screen.getByText('No free spins played yet.')).toBeInTheDocument()
  })

  it('announces free games after a spin with 3 scatters (AC1)', async () => {
    const spin = vi.fn().mockResolvedValue(outcome(0, { spins: 10, multiplier: 2 }, withScatters(3)))
    render(<SlotGamePage spin={spin} freeApi={api({ ...running(0), active: false })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('Free games start')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play free spin 1 of 10' })).toBeInTheDocument()
  })

  it('starts no free games after 2 scatters (AC2)', async () => {
    const spin = vi.fn().mockResolvedValue(outcome(0, null, withScatters(2)))
    render(<SlotGamePage spin={spin} freeApi={api({ ...running(0), active: false })} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('No free games this spin')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Spin' })).toBeInTheDocument()
    expect(screen.queryByText('Free games start')).not.toBeInTheDocument()
  })

  it('logs a free spin with no bet charged and shows the paid win (AC3, AC4, AC7)', async () => {
    const post = vi.fn().mockResolvedValue(freeSpin(4, 10))
    render(<SlotGamePage spin={vi.fn()} freeApi={api(running(3, 4), post)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Play free spin 4 of 10' }))
    expect(await screen.findByText('You won 10 credits')).toBeInTheDocument()
    const row = screen.getByRole('row', { name: /Free spin 4 of 10/ })
    expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual(['0', '5', 'x2', '10'])
    expect(balanceText()).toHaveTextContent('1014.00')
    expect(screen.getByRole('button', { name: 'Play free spin 5 of 10' })).toBeInTheDocument()
  })

  it('shows that scatters in free games start nothing new (AC5)', async () => {
    const post = vi.fn().mockResolvedValue(freeSpin(6, 0, { scatterCount: 3 }))
    render(<SlotGamePage spin={vi.fn()} freeApi={api(running(5), post)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Play free spin 6 of 10' }))
    expect(await screen.findByText('No new free games')).toBeInTheDocument()
    expect(screen.getByText('3 Scatters in free games')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Free spins played' })).toHaveAttribute('max', '10')
  })

  it('completes free games and goes back to the base game (AC6)', async () => {
    const post = vi.fn().mockResolvedValue(freeSpin(10, 4))
    render(<SlotGamePage spin={vi.fn()} freeApi={api(running(9, 6), post)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Play free spin 10 of 10' }))
    expect(await screen.findByText('Free games complete')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Back to base game' }))
    expect(screen.getByRole('button', { name: 'Spin' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeEnabled()
  })

  it('shows the finishing state while a free spin is in flight (AC8)', async () => {
    const post = vi.fn().mockReturnValue(new Promise(() => {}))
    render(<SlotGamePage spin={vi.fn()} freeApi={api(running(0), post)} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Play free spin 1 of 10' }))
    expect(screen.getByRole('button', { name: /Finishing free spin/ })).toBeDisabled()
  })

  it('keeps the session through a dropped connection and resumes at the next spin (AC8, AC9, AC10)', async () => {
    const getFreeGames = vi.fn().mockResolvedValueOnce(running(6)).mockResolvedValue(running(7, 14))
    const post = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    render(<SlotGamePage spin={vi.fn()} freeApi={{ getFreeGames, postFreeSpin: post }} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Play free spin 7 of 10' }))
    expect(await screen.findByText('Connection lost during free spin 7')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('already in your balance')
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }))
    expect(await screen.findByText('Free games resume at free spin 8 of 10')).toBeInTheDocument()
    expect(screen.getByText('Free games resume at free spin 8 of 10').closest('.alert')).toHaveTextContent('already in your balance')
    expect(balanceText()).toHaveTextContent('1014.00')
    expect(screen.getByRole('button', { name: 'Play free spin 8 of 10' })).toBeEnabled()
  })

  it('shows a rejection next to the bet controls and clears it on a bet change (AC12, AC13)', async () => {
    render(<SlotGamePage spin={vi.fn().mockRejectedValue(new BetRejectedError('Bet of 10 is more than your balance.'))} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Bet not accepted.')
    expect(alert).toHaveTextContent('Bet of 10 is more than your balance.')
    const card = screen.getByRole('group', { name: 'Bet' }).closest('.card') as HTMLElement
    expect(within(card).getByRole('alert')).toBe(alert)
    fireEvent.click(screen.getByRole('button', { name: 'Increase bet' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('paints the spin result on the grid (AC4)', async () => {
    render(<SlotGamePage spin={vi.fn().mockResolvedValue(outcome())} />)
    // Row 2, reel 1 is S5 ("Picture 1") on the idle grid but S1 ("A") in the spin outcome.
    expect(screen.getByRole('img', { name: 'Row 2, reel 1: Picture 1' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByRole('img', { name: 'Row 2, reel 1: A' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Row 2, reel 1: Picture 1' })).not.toBeInTheDocument()
  })

  it('locks the controls while spinning and unlocks after (AC17-AC20)', async () => {
    const { spin, resolve } = held()
    render(<SlotGamePage spin={spin} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(screen.getByRole('button', { name: 'Decrease bet' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Spinning/ })).toBeDisabled()
    resolve(outcome())
    expect(await screen.findByRole('button', { name: 'Spin' })).toBeEnabled()
  })

  it('deducts the bet at once and adds the win after (AC23, AC24)', async () => {
    const { spin, resolve } = held()
    render(<SlotGamePage spin={spin} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(balanceText()).toHaveTextContent('999.00')
    resolve(outcome(25))
    await waitFor(() => expect(balanceText()).toHaveTextContent('1024.00'))
    expect(screen.getByText('Last win').nextSibling).toHaveTextContent('25.00')
  })
})
