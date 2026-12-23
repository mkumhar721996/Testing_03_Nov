import { fireEvent, render, screen } from '@testing-library/react'
import { CalculatorPage } from './CalculatorPage'

const status = () => screen.getByRole('status')
const type = (value: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Expression' }), { target: { value } })
const equals = () => fireEvent.click(screen.getByRole('button', { name: 'Equals' }))
const tap = (...keys: string[]) => keys.forEach((k) => fireEvent.click(screen.getByRole('button', { name: k })))

describe('CalculatorPage', () => {
  it('shows an idle hint at first', () => {
    render(<CalculatorPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Calculator' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('Result appears here after you press =')
  })

  it.each([
    ['9 − 4', '5'],
    ['2 + 3 × 4', '14'],
    ['3 + 2', '5'],
    ['6 × 5', '30'],
    ['8 ÷ 2', '4'],
    ['2.5 × 4', '10'],
  ])('typing %s and pressing = shows %s (AC1, AC2, AC4, AC7)', (expr, result) => {
    render(<CalculatorPage />)
    type(expr)
    equals()
    expect(status()).toHaveTextContent(`${expr} =`)
    expect(status()).toHaveTextContent(new RegExp(`${result}$`))
  })

  it('evaluates keys tapped (AC3)', () => {
    render(<CalculatorPage />)
    tap('(', '2', '+', '3', ')', '×', '4')
    equals()
    expect(status()).toHaveTextContent(/20$/)
  })

  it('evaluates on Enter', () => {
    render(<CalculatorPage />)
    type('9 − 4')
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Expression' }), { key: 'Enter' })
    expect(status()).toHaveTextContent(/5$/)
  })

  it('shows an incomplete message (AC5)', () => {
    render(<CalculatorPage />)
    type('2 +')
    equals()
    expect(status()).toHaveTextContent(/incomplete/i)
    expect(status()).not.toHaveTextContent(/\d =/)
  })

  it('shows a divide-by-zero message and marks the field invalid (AC6)', () => {
    render(<CalculatorPage />)
    type('8 ÷ 0')
    equals()
    expect(status()).toHaveTextContent("Can't divide by zero")
    expect(screen.getByRole('textbox', { name: 'Expression' })).toHaveAttribute('aria-invalid', 'true')
  })

  it('asks for an expression when empty', () => {
    render(<CalculatorPage />)
    equals()
    expect(status()).toHaveTextContent('Enter an expression first')
  })

  it('shows no result before = and clears it on edit (AC8)', () => {
    render(<CalculatorPage />)
    type('9 − 4')
    expect(status()).toHaveTextContent('Press = to see the result')
    expect(status()).not.toHaveTextContent('5')
    equals()
    expect(status()).toHaveTextContent(/5$/)
    tap('+')
    expect(status()).toHaveTextContent('Press = to see the result')
  })

  it('normalises typed operators and supports clear and delete', () => {
    render(<CalculatorPage />)
    const input = screen.getByRole('textbox', { name: 'Expression' })
    type('6*3/2-1')
    expect(input).toHaveValue('6×3÷2−1')
    tap('Delete last character')
    expect(input).toHaveValue('6×3÷2−')
    tap('Clear expression')
    expect(input).toHaveValue('')
  })
})
