import { evaluate } from './evaluate'

describe('evaluate', () => {
  it('subtracts (AC1)', () => expect(evaluate('9 − 4')).toBe(5))
  it('respects operator precedence (AC2)', () => expect(evaluate('2 + 3 × 4')).toBe(14))
  it('respects brackets (AC3)', () => expect(evaluate('(2 + 3) × 4')).toBe(20))

  it.each([
    ['3 + 2', 5],
    ['7 − 4', 3],
    ['6 × 5', 30],
    ['8 ÷ 2', 4],
    ['8 / 2', 4],
    ['6 * 5', 30],
    ['7 - 4', 3],
  ])('%s = %d (AC4)', (e, r) => expect(evaluate(e)).toBe(r))

  it.each(['2 +', '(2 + 3', '2 + × 3', '2 3', '(2 + 3))', '()'])('%s is incomplete (AC5)', (e) => {
    expect(() => evaluate(e)).toThrowError(expect.objectContaining({ kind: 'incomplete' }))
  })

  it('rejects blank input as empty', () => {
    expect(() => evaluate('  ')).toThrowError(expect.objectContaining({ kind: 'empty' }))
  })

  it('rejects division by zero (AC6)', () => {
    expect(() => evaluate('8 ÷ 0')).toThrowError(expect.objectContaining({ kind: 'divide-by-zero' }))
  })

  it('accepts decimals (AC7)', () => {
    expect(evaluate('2.5 × 4')).toBe(10)
    expect(evaluate('0.1 + 0.2')).toBe(0.3)
  })
})
