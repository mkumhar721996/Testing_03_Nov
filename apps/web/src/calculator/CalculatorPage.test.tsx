import { fireEvent, render, screen, within } from '@testing-library/react'
import { CalculatorPage } from './CalculatorPage'

beforeEach(() => sessionStorage.clear())

function calculate(expression: string) {
  fireEvent.change(screen.getByLabelText('Type an expression'), { target: { value: expression } })
  fireEvent.click(screen.getByRole('button', { name: 'Calculate' }))
}

describe('CalculatorPage', () => {
  it('lists a completed calculation in the history (AC1)', async () => {
    render(<CalculatorPage />)
    calculate('2 * (7 + 13) - 5')
    const list = await screen.findByRole('list', { name: 'Calculations in this session' })
    expect(within(list).getByText('2 * (7 + 13) - 5')).toBeInTheDocument()
    expect(within(list).getByText('= 35')).toBeInTheDocument()
  })

  it('does not list an invalid expression', async () => {
    render(<CalculatorPage />)
    await screen.findByText('No calculations in this session')
    calculate('2 +')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid expression')
    expect(screen.queryByRole('list', { name: 'Calculations in this session' })).not.toBeInTheDocument()
  })

  it('reuse fills the input without adding an entry (AC2)', async () => {
    render(<CalculatorPage />)
    calculate('1250 / 8')
    calculate('1 + 1')
    const list = await screen.findByRole('list', { name: 'Calculations in this session' })
    const before = within(list).getAllByRole('listitem').length
    fireEvent.click(screen.getByRole('button', { name: 'Reuse 1250 / 8' }))
    const input = screen.getByLabelText('Type an expression')
    expect(input).toHaveValue('1250 / 8')
    expect(input).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('Expression ready to use again')
    expect(within(list).getAllByRole('listitem')).toHaveLength(before)
  })

  it('shows history with no sign-in and no network call (AC4)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    render(<CalculatorPage />)
    await screen.findByText('No calculations in this session')
    calculate('1 + 1')
    expect(await screen.findByText('Open to everyone, no sign-in needed. Newest first.')).toBeInTheDocument()
    expect(screen.queryByText(/sign in/i)).not.toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('starts empty in a new session (AC3)', async () => {
    render(<CalculatorPage />)
    expect(await screen.findByText('No calculations in this session')).toBeInTheDocument()
  })

  it('focuses the input from the empty state', async () => {
    render(<CalculatorPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Type an expression' }))
    expect(screen.getByLabelText('Type an expression')).toHaveFocus()
  })
})
