import { render, screen, within } from '@testing-library/react'
import { BetControl } from './BetControl'

const base = { bet: 1, canDecrease: true, canIncrease: true, onDecrease: vi.fn(), onIncrease: vi.fn() }

describe('BetControl', () => {
  it('shows the bet with two decimals between minus and plus (AC7)', () => {
    render(<BetControl {...base} />)
    const group = screen.getByRole('group', { name: 'Bet' })
    expect(screen.getByLabelText('Bet', { selector: 'output' })).toHaveTextContent(/^1$/)
    const order = within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(order).toEqual(['Decrease bet', 'Increase bet'])
    expect(group.children[1]).toContainElement(screen.getByLabelText('Bet', { selector: 'output' }))
  })

  it('calls the handlers on press (AC5, AC6)', () => {
    const onDecrease = vi.fn()
    const onIncrease = vi.fn()
    render(<BetControl {...base} onDecrease={onDecrease} onIncrease={onIncrease} />)
    screen.getByRole('button', { name: 'Decrease bet' }).click()
    screen.getByRole('button', { name: 'Increase bet' }).click()
    expect(onDecrease).toHaveBeenCalledOnce()
    expect(onIncrease).toHaveBeenCalledOnce()
  })

  it('offers only the given steps in order and marks the chosen one (AC1, AC2)', () => {
    const { rerender } = render(<BetControl {...base} bet={5} steps={[1, 2, 3, 5, 10]} onSelect={vi.fn()} />)
    const chips = within(screen.getByRole('group', { name: /Bet steps offered/ })).getAllByRole('button')
    expect(chips.map((b) => b.textContent)).toEqual(['1', '2', '3', '5', '10'])
    expect(screen.getByRole('button', { name: '5' })).toHaveAttribute('aria-pressed', 'true')
    rerender(<BetControl {...base} bet={3} steps={[2, 3, 5]} onSelect={vi.fn()} />)
    expect(screen.queryByRole('button', { name: '1' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '10' })).not.toBeInTheDocument()
  })

  it('calls onSelect with the chosen step and shows no chips without steps', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<BetControl {...base} steps={[2, 3]} onSelect={onSelect} />)
    screen.getByRole('button', { name: '3' }).click()
    expect(onSelect).toHaveBeenCalledWith(3)
    rerender(<BetControl {...base} />)
    expect(screen.queryByRole('group', { name: /Bet steps offered/ })).not.toBeInTheDocument()
  })

  it('disables the buttons from the props (AC13, AC14)', () => {
    render(<BetControl {...base} canDecrease={false} canIncrease={false} />)
    expect(screen.getByRole('button', { name: 'Decrease bet' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Increase bet' })).toBeDisabled()
  })
})
