import { render, screen } from '@testing-library/react'
import { FailureLabelBadge } from './FailureLabelBadge'

describe('FailureLabelBadge', () => {
  it.each([
    ['real_defect', 'Real defect', 'badge-danger'],
    ['flaky', 'Flaky', 'badge-warning'],
    ['outdated', 'Outdated', 'badge'],
  ] as const)('shows %s as "%s" (AC6)', (label, text, cls) => {
    render(<FailureLabelBadge label={label} />)
    const el = screen.getByText(text)
    expect(el).toHaveClass('badge')
    expect(el).toHaveClass(cls)
  })
})
