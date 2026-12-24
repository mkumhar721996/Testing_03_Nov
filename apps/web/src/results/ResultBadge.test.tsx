import { render, screen } from '@testing-library/react'
import { ResultBadge } from './ResultBadge'

describe('ResultBadge', () => {
  it.each([
    ['passed', 'Passed', 'badge-success'],
    ['failed', 'Failed', 'badge-danger'],
    ['not_run', 'Not run', 'badge-neutral'],
  ] as const)('shows %s as the word %s with an icon', (outcome, word, cls) => {
    render(<ResultBadge outcome={outcome} />)
    const badge = screen.getByText(word)
    expect(badge).toHaveClass('badge', cls)
    expect(badge.querySelector('svg')).not.toBeNull()
  })
})
