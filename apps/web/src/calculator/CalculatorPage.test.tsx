import { fireEvent, render, screen } from '@testing-library/react'
import { CalculatorPage } from './CalculatorPage'

function calculate(expression: string) {
  fireEvent.change(screen.getByLabelText('Expression'), { target: { value: expression } })
  fireEvent.click(screen.getByRole('button', { name: 'Calculate' }))
}

describe('CalculatorPage', () => {
  beforeEach(() => render(<CalculatorPage />))

  it('shows the idle hint before anything is calculated', () => {
    expect(screen.getByRole('heading', { level: 1, name: 'Calculator' })).toBeInTheDocument()
    expect(screen.getByText('Enter an expression and press Calculate. The result appears here.')).toBeVisible()
  })

  it('shows the result of a scientific function (AC1)', () => {
    calculate('cos(0)')
    expect(screen.getByText('= 1')).toBeVisible()
  })

  it('shows 12 for 2^(1+2)+sqrt(16) (AC2)', () => {
    calculate('2^(1+2)+sqrt(16)')
    expect(screen.getByText('= 12')).toBeVisible()
  })

  it('names the function and range for log(0) (AC3)', () => {
    calculate('log(0)')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('log')
    expect(alert).toHaveTextContent('greater than 0')
    expect(screen.getByLabelText('Expression')).toHaveAttribute('aria-invalid', 'true')
  })

  it('names the power and the angle for other invalid input (AC3)', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Degrees' }))
    calculate('tan(90)')
    expect(screen.getByRole('alert')).toHaveTextContent('tan')
    expect(screen.getByRole('alert')).toHaveTextContent('90°')
    calculate('0^(-1)')
    expect(screen.getByRole('alert')).toHaveTextContent('^')
  })

  it('names the function and range for the sqrt(-4) example chip (AC4)', () => {
    fireEvent.click(screen.getByRole('button', { name: 'sqrt(-4)' }))
    expect(screen.getByRole('alert')).toHaveTextContent('sqrt')
    expect(screen.getByRole('alert')).toHaveTextContent('0 or greater')
  })

  it('uses radians by default (AC5)', () => {
    expect(screen.getByRole('button', { name: 'Radians' })).toHaveAttribute('aria-pressed', 'true')
    calculate('sin(90)')
    expect(screen.getByText(/^= 0\.8939/)).toBeVisible()
  })

  it('re-runs in degrees when the toggle changes (AC6)', () => {
    calculate('sin(90)')
    fireEvent.click(screen.getByRole('button', { name: 'Degrees' }))
    expect(screen.getByText('= 1')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Degrees' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Radians' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('inserts a function key at the caret and keeps focus in the input', () => {
    const input = screen.getByLabelText('Expression') as HTMLInputElement
    fireEvent.change(input, { target: { value: '2+3' } })
    input.setSelectionRange(2, 2)
    fireEvent.click(screen.getByRole('button', { name: 'Insert sqrt(' }))
    expect(input.value).toBe('2+sqrt(3')
    expect(input).toHaveFocus()
  })

  it('clears the expression and result', () => {
    calculate('log(0)')
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(screen.getByLabelText('Expression')).toHaveValue('')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Expression')).not.toHaveAttribute('aria-invalid')
  })
})
