import { fireEvent, render, screen } from '@testing-library/react'
import { WalletPanel } from './WalletPanel'

describe('WalletPanel', () => {
  it('shows the balance in credits and the play-money note (AC7)', () => {
    render(<WalletPanel balance={40} onReset={vi.fn()} />)
    expect(screen.getByText('40 credits')).toBeInTheDocument()
    expect(screen.getByText(/play money only/i)).toBeInTheDocument()
  })

  it('has no reset above zero and no deposit or withdraw control (AC6, AC9)', () => {
    render(<WalletPanel balance={40} onReset={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /reset/i })).toBeNull()
    expect(screen.queryByRole('button', { name: /deposit|withdraw|add money|cash out/i })).toBeNull()
  })

  it('offers the reset at zero and calls onReset (AC5, AC18)', () => {
    const onReset = vi.fn()
    render(<WalletPanel balance={0} onReset={onReset} />)
    fireEvent.click(screen.getByRole('button', { name: 'Reset to starting balance' }))
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /deposit|withdraw|add money|cash out/i })).toBeNull()
  })

  it('disables the reset while it is running', () => {
    render(<WalletPanel balance={0} onReset={vi.fn()} resetting />)
    expect(screen.getByRole('button', { name: 'Reset to starting balance' })).toBeDisabled()
  })

  it('shows a failed reset as an alert (AC16)', () => {
    render(<WalletPanel balance={0} onReset={vi.fn()} error="Reset failed" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Reset failed')
  })
})
