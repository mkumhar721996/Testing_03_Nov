import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SlotGamePage } from './SlotGamePage'
import { BetRejectedError, NetworkError, type HistoryRow, type SpinApi, type SpinOutcome } from './spinApi'

const grid = [0, 1, 2].map(() => ['S1', 'S2', 'S3', 'S4', 'S5']) as SpinOutcome['grid']
const NO_WIN = { totalWin: 0, wins: [], scatterWin: null }
const outcome = (over: Partial<SpinOutcome> = {}): SpinOutcome => ({
  spinId: 'x',
  grid,
  bet: 5,
  evaluation: NO_WIN,
  jackpotTrigger: false,
  balance: 15,
  payout: 0,
  ...over,
})
const PAYLINE_10: [number, number][] = [
  [2, 0],
  [1, 1],
  [0, 2],
]
const win = (payout: number, balance: number) =>
  outcome({
    payout,
    balance,
    evaluation: {
      totalWin: payout,
      wins: [{ payline: 10, symbol: 'S3', count: 3, win: payout, positions: PAYLINE_10 }],
      scatterWin: null,
    },
  })

function fakeApi(over: Partial<SpinApi> = {}, config = { steps: [1, 2, 3, 5, 10], balance: 20 }, history: HistoryRow[] = []): SpinApi {
  return {
    postSpin: vi.fn().mockResolvedValue(outcome()),
    fetchSpinConfig: vi.fn().mockResolvedValue(config),
    fetchSpinHistory: vi.fn().mockResolvedValue(history),
    fetchSpin: vi.fn().mockResolvedValue(null),
    ...over,
  }
}

const balance = () => screen.getByLabelText('Balance (play money)')
const stepGroup = () => screen.getByRole('group', { name: /Bet steps offered/ })
const choose = (n: number) => fireEvent.click(within(stepGroup()).getByRole('button', { name: String(n) }))

async function open(api: SpinApi) {
  render(<SlotGamePage api={api} />)
  await screen.findByRole('button', { name: 'Spin' })
}

beforeEach(() => sessionStorage.clear())

describe('SlotGamePage', () => {
  it('offers every step when the operator limits nothing (AC2)', async () => {
    await open(fakeApi())
    expect(within(stepGroup()).getAllByRole('button').map((b) => b.textContent)).toEqual(['1', '2', '3', '5', '10'])
    expect(screen.getByText(/All bet steps are available/)).toBeInTheDocument()
  })

  it('offers only the steps within the operator limits (AC1)', async () => {
    await open(fakeApi({}, { steps: [2, 3, 5], balance: 20 }))
    expect(within(stepGroup()).queryByRole('button', { name: '1' })).not.toBeInTheDocument()
    expect(within(stepGroup()).queryByRole('button', { name: '10' })).not.toBeInTheDocument()
    expect(screen.getByText(/The operator allows bets of 2 to 5 credits/)).toBeInTheDocument()
  })

  it('shows play money only and no deposit or withdrawal (AC8)', async () => {
    await open(fakeApi())
    expect(screen.getByText('Play money only')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Slot game' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /deposit|withdraw/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /deposit|withdraw/i })).not.toBeInTheDocument()
  })

  it('shows a loading state, then the server balance', async () => {
    render(<SlotGamePage api={fakeApi()} />)
    expect(screen.getByText('Loading your balance and bet limits')).toBeInTheDocument()
    await screen.findByRole('button', { name: 'Spin' })
    expect(balance()).toHaveTextContent('20 credits')
  })

  it('switches spinning off and offers Try again when loading fails', async () => {
    const config = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue({ steps: [1, 2, 3, 5, 10], balance: 20 })
    render(<SlotGamePage api={fakeApi({ fetchSpinConfig: config })} />)
    expect(await screen.findByText('The game could not load.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Spin' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Spin' })).toBeEnabled()
  })

  it('shows the grid skeleton, then 5 reels by 3 rows after a spin (AC3)', async () => {
    await open(fakeApi())
    expect(screen.queryAllByRole('img', { name: /^Reel \d, row \d/ })).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    await screen.findByRole('group', { name: /Result grid/ })
    expect(screen.getAllByRole('img', { name: /^Reel \d, row \d/ })).toHaveLength(15)
  })

  it('shows balance minus bet while spinning and locks the controls (AC12)', async () => {
    await open(fakeApi({ postSpin: vi.fn().mockReturnValue(new Promise(() => {})) }))
    choose(5)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(balance()).toHaveTextContent('15 credits')
    expect(screen.getByRole('button', { name: /Spinning/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
    expect(screen.getByText('Spin in progress')).toBeInTheDocument()
  })

  it('shows the winning payline 10, the payout and the marked cells (AC4, AC5, AC6)', async () => {
    const config = vi
      .fn()
      .mockResolvedValueOnce({ steps: [1, 2, 3, 5, 10], balance: 20 })
      .mockResolvedValue({ steps: [1, 2, 3, 5, 10], balance: 35 })
    await open(fakeApi({ postSpin: vi.fn().mockResolvedValue(win(20, 35)), fetchSpinConfig: config }))
    choose(5)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('Winning payline 10')).toBeInTheDocument()
    expect(screen.getByText('You won 20 credits')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /part of a win/ })).toHaveLength(3)
    await waitFor(() => expect(balance()).toHaveTextContent('35 credits'))
  })

  it('shows a scatter win as "3 Scatters" (AC16)', async () => {
    const scatter = outcome({
      payout: 10,
      balance: 25,
      evaluation: { totalWin: 10, wins: [], scatterWin: { count: 3, win: 10, positions: [[0, 0], [1, 1], [2, 2]] } },
    })
    await open(fakeApi({ postSpin: vi.fn().mockResolvedValue(scatter) }))
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('3 Scatters')).toBeInTheDocument()
    expect(screen.getByText('You won 10 credits')).toBeInTheDocument()
  })

  it('says so when there is no win', async () => {
    await open(fakeApi())
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('No win this spin')).toBeInTheDocument()
  })

  it('enables Spin when the balance equals the bet and says what happens next (AC11)', async () => {
    await open(fakeApi({}, { steps: [1, 2, 3, 5, 10], balance: 5 }))
    choose(5)
    const spin = screen.getByRole('button', { name: 'Spin' })
    expect(spin).toBeEnabled()
    expect(spin).toHaveAttribute('aria-describedby', 'exact-note')
  })

  it('disables Spin when the balance is below the bet (AC9)', async () => {
    await open(fakeApi({}, { steps: [1, 2, 3, 5, 10], balance: 3 }))
    choose(5)
    expect(screen.getByRole('button', { name: 'Spin' })).toBeDisabled()
  })

  it('names the refusal and keeps the balance unchanged (AC9, AC10)', async () => {
    const postSpin = vi.fn().mockRejectedValue(new BetRejectedError('Bet must be one of 1, 2, 3 and not above your balance.'))
    await open(fakeApi({ postSpin }, { steps: [1, 2, 3, 5, 10], balance: 3 }))
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Spin refused')
    expect(alert).toHaveTextContent('Your balance is unchanged at 3 credits')
    expect(balance()).toHaveTextContent('3 credits')
    expect(screen.getByRole('button', { name: 'Spin' })).toHaveAttribute('aria-describedby', 'bet-error')
  })

  it('shows the reconnecting state and then the recovered result with the win (AC13, AC14)', async () => {
    const postSpin = vi.fn().mockRejectedValueOnce(new NetworkError('lost')).mockResolvedValueOnce(win(20, 35))
    const config = vi
      .fn()
      .mockResolvedValueOnce({ steps: [1, 2, 3, 5, 10], balance: 20 })
      .mockResolvedValue({ steps: [1, 2, 3, 5, 10], balance: 35 })
    await open(fakeApi({ postSpin, fetchSpinConfig: config }))
    choose(5)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(await screen.findByText('Connection lost')).toBeInTheDocument()
    fireEvent(window, new Event('online'))
    expect(await screen.findByText('Your spin finished while you were offline')).toBeInTheDocument()
    await waitFor(() => expect(balance()).toHaveTextContent('35 credits'))
    expect(postSpin.mock.calls[1][2]).toBe(postSpin.mock.calls[0][2])
  })

  it('lists recent spins with bet, result and payout (AC7)', async () => {
    const rows: HistoryRow[] = [
      { id: 'aaaaaaaa-1111-4111-8111-111111111111', spunAt: '2026-01-01T14:32:00Z', bet: 5, result: 'Payline 10', payout: 20 },
    ]
    await open(fakeApi({}, { steps: [1, 2, 3, 5, 10], balance: 20 }, rows))
    const table = screen.getByRole('table')
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Spin',
      'Time',
      'Bet',
      'Result',
      'Payout',
    ])
    expect(within(table).getByText('Payline 10')).toBeInTheDocument()
  })

  it('invites a new player to spin instead of showing an empty table (AC7)', async () => {
    await open(fakeApi())
    expect(screen.getByText('No spins yet.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('locks the bet during free games', async () => {
    render(<SlotGamePage api={fakeApi()} freeGamesActive />)
    await screen.findByRole('button', { name: 'Spin' })
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
    expect(screen.getByText('The bet is locked while they play.', { exact: false })).toBeInTheDocument()
  })
})
