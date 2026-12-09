import { render, screen } from '@testing-library/react'
import { TopBar } from './TopBar'

describe('TopBar', () => {
  it('shows the game name and no lobby or back control', () => {
    render(<TopBar gameName="Wheels Go round Tiger" balance={1000} lastWin={0} />)
    expect(screen.getByText('Wheels Go round Tiger')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /back|lobby/i })).not.toBeInTheDocument()
  })

  it('shows the server balance and the last payout in credits', () => {
    render(<TopBar gameName="G" balance={25.5} lastWin={10} />)
    expect(screen.getByText('Balance').nextSibling).toHaveTextContent('25.5 credits')
    expect(screen.getByText('Last payout').nextSibling).toHaveTextContent('10 credits')
  })
})
