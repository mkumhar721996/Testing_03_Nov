import { render, screen } from '@testing-library/react'
import { FreeGamesPanel } from './FreeGamesPanel'

const session = { spinsTotal: 10, spinsPlayed: 3, multiplier: 2, wonTotal: 6, completed: false }

describe('FreeGamesPanel', () => {
  it('shows spins left, multiplier and no bet charged (AC3, AC6, AC7)', () => {
    render(<FreeGamesPanel session={session} />)
    expect(screen.getByText('Free games')).toBeInTheDocument()
    expect(screen.getByText('3 of 10 played')).toBeInTheDocument()
    expect(screen.getByText('Free spins left').nextSibling).toHaveTextContent('7')
    expect(screen.getByText('Win multiplier').nextSibling).toHaveTextContent('x2')
    expect(screen.getByText('Bet charged').nextSibling).toHaveTextContent('0 credits')
    expect(screen.getByText('Won in free games').nextSibling).toHaveTextContent('6 credits')
  })

  it('sets the progress bar to the spins played', () => {
    render(<FreeGamesPanel session={session} />)
    const bar = screen.getByRole('progressbar', { name: 'Free spins played' })
    expect(bar).toHaveAttribute('value', '3')
    expect(bar).toHaveAttribute('max', '10')
  })

  it('says how many spins there are before the first one', () => {
    render(<FreeGamesPanel session={{ ...session, spinsPlayed: 0, wonTotal: 0 }} />)
    expect(screen.getByText('10 free spins')).toBeInTheDocument()
  })

  it('says all spins are played when complete', () => {
    render(<FreeGamesPanel session={{ ...session, spinsPlayed: 10, completed: true }} />)
    expect(screen.getByText('All 10 free spins played')).toBeInTheDocument()
    expect(screen.getByText('Free spins left').nextSibling).toHaveTextContent('0')
  })
})
