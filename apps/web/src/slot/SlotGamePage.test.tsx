import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { SlotGamePage } from './SlotGamePage'
import { BetRejectedError, type SpinOutcome } from './spinApi'

const grid = [0, 1, 2].map(() => ['S1', 'S2', 'S3', 'S4', 'S5']) as SpinOutcome['grid']
const outcome = (totalWin = 0): SpinOutcome => ({ spinId: 'spin-1', grid, bet: 1, evaluation: { totalWin }, jackpotTrigger: false })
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

  it('locks both bet buttons during free games (AC7)', () => {
    render(<SlotGamePage spin={vi.fn()} freeGamesActive />)
    expect(screen.getByRole('button', { name: 'Decrease bet' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
    expect(screen.getByText('The bet is locked while they play.', { exact: false })).toBeInTheDocument()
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

  it('deducts the bet at once and leaves the win pending (AC23, AC24)', async () => {
    const { spin, resolve } = held()
    render(<SlotGamePage spin={spin} />)
    fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
    expect(balanceText()).toHaveTextContent('999.00')
    resolve(outcome(25))
    await screen.findByRole('button', { name: /Collect/ })
    expect(balanceText()).toHaveTextContent('999.00')
    expect(screen.getByText('Last win').nextSibling).toHaveTextContent('25.00')
  })

  describe('collect', () => {
    const reply = { credited: 10, balance: 130, alreadyCollected: false }
    async function pending(collect = vi.fn().mockResolvedValue(reply)) {
      render(<SlotGamePage spin={vi.fn().mockResolvedValue(outcome(10))} collect={collect} />)
      fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
      await screen.findByRole('button', { name: /Collect/ })
      return collect
    }

    it('disables the plain Spin button while a win is pending (AC4)', async () => {
      await pending()
      expect(screen.getByRole('button', { name: 'Spin' })).toBeDisabled()
      expect(screen.getByText('You won 10.00. Collect it before you spin again.')).toHaveAttribute('role', 'status')
      expect(screen.getByRole('button', { name: 'Collect 10.00' })).toBeEnabled()
    })

    it('shows the collected banner and no Collect after success (AC1, AC5, AC6)', async () => {
      await pending()
      fireEvent.click(screen.getByRole('button', { name: /Collect/ }))
      expect(await screen.findByText(/added to your balance/)).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /Collect|Try again/ })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Spin' })).toBeEnabled()
      expect(balanceText()).toHaveTextContent('1009.00')
    })

    it('keeps the win collectable and shows an alert after a failure (AC7, AC8)', async () => {
      await pending(vi.fn().mockRejectedValue(new Error('boom')))
      fireEvent.click(screen.getByRole('button', { name: /Collect/ }))
      expect(await screen.findByRole('alert')).toHaveTextContent('The win could not be collected')
      expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Spin' })).toBeDisabled()
      expect(balanceText()).toHaveTextContent('999.00')
    })

    it('credits the win when the first collect response was lost and the retry reports it already collected', async () => {
      const collect = vi.fn().mockResolvedValue({ credited: 0, balance: 1009, alreadyCollected: true })
      await pending(collect)
      fireEvent.click(screen.getByRole('button', { name: /Collect/ }))
      await screen.findByText(/added to your balance/)
      expect(balanceText()).toHaveTextContent('1009.00')
    })

    it('still offers Collect when the stake leaves the balance below the lowest bet (AC1, AC7)', async () => {
      const lowReply = { credited: 10, balance: 10.5, alreadyCollected: false }
      const collect = vi.fn().mockResolvedValue(lowReply)
      render(
        <SlotGamePage spin={vi.fn().mockResolvedValue(outcome(10))} collect={collect} startBalance={1.5} />,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
      fireEvent.click(await screen.findByRole('button', { name: /Collect/ }))
      expect(await screen.findByText(/added to your balance/)).toBeInTheDocument()
      expect(balanceText()).toHaveTextContent('10.50')
    })

    it('shows Collect, not the low-balance alert, while a win is pending below the lowest bet', async () => {
      render(
        <SlotGamePage
          spin={vi.fn().mockResolvedValue(outcome(10))}
          collect={vi.fn().mockResolvedValue(reply)}
          startBalance={1.5}
        />,
      )
      fireEvent.click(screen.getByRole('button', { name: 'Spin' }))
      expect(await screen.findByRole('button', { name: 'Collect 10.00' })).toBeEnabled()
      expect(screen.queryByText(/below the lowest bet/)).not.toBeInTheDocument()
    })

    it('credits once when a retry succeeds after a failure (AC9)', async () => {
      const collect = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(reply)
      await pending(collect)
      fireEvent.click(screen.getByRole('button', { name: /Collect/ }))
      await screen.findByRole('alert')
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await screen.findByText(/added to your balance/)
      expect(balanceText()).toHaveTextContent('1009.00')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })
})
