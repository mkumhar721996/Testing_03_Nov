import { CalcError, evaluate, formatResult } from './evaluate'

describe('evaluate', () => {
  it('computes each scientific function family (AC1)', () => {
    expect(evaluate('cos(0)', 'rad')).toBe(1)
    expect(evaluate('tan(0)', 'rad')).toBe(0)
    expect(evaluate('log(1000)', 'rad')).toBeCloseTo(3, 10)
    expect(evaluate('ln(1)', 'rad')).toBe(0)
    expect(evaluate('8^(1/3)', 'rad')).toBeCloseTo(2, 10)
  })

  it('evaluates a power plus a root (AC2)', () => {
    expect(formatResult(evaluate('2^(1+2)+sqrt(16)', 'rad'))).toBe('12')
  })

  it('applies operator precedence', () => {
    expect(evaluate('-2^2', 'rad')).toBe(-4)
    expect(evaluate('2^3^2', 'rad')).toBe(512)
    expect(evaluate('1+2*3', 'rad')).toBe(7)
    expect(evaluate('pi', 'rad')).toBeCloseTo(Math.PI, 10)
  })

  it('names the function and valid range for log and ln of 0 (AC3)', () => {
    expect(() => evaluate('log(0)', 'rad')).toThrow(/log: input must be greater than 0/)
    expect(() => evaluate('ln(0)', 'rad')).toThrow(/ln: input must be greater than 0/)
    expect(() => evaluate('log(0)', 'rad')).toThrow(CalcError)
  })

  it('names the function and valid range for sqrt of a negative (AC4)', () => {
    expect(() => evaluate('sqrt(-4)', 'rad')).toThrow(/sqrt: input must be 0 or greater, but you entered -4/)
  })

  it('uses radians for sin(90) (AC5)', () => {
    expect(evaluate('sin(90)', 'rad')).toBeCloseTo(0.894, 3)
  })

  it('uses degrees for sin(90) when asked (AC6)', () => {
    expect(evaluate('sin(90)', 'deg')).toBe(1)
  })

  it('rejects other invalid input with a plain message', () => {
    expect(() => evaluate('tan(90)', 'deg')).toThrow(/tan: undefined at 90°/)
    expect(() => evaluate('0^(-1)', 'rad')).toThrow(/\^: 0 cannot be raised/)
    expect(() => evaluate('1/0', 'rad')).toThrow(/divide by zero/)
    expect(() => evaluate('foo(1)', 'rad')).toThrow(/Unknown function "foo"/)
    expect(() => evaluate('sin(1', 'rad')).toThrow(/Missing closing parenthesis/)
    expect(() => evaluate('', 'rad')).toThrow(/Enter an expression/)
    expect(() => evaluate('2+', 'rad')).toThrow(/incomplete/)
    expect(() => evaluate('2$', 'rad')).toThrow(/Unexpected "\$"/)
    expect(() => evaluate('sin', 'rad')).toThrow(/sin needs brackets/)
    expect(() => evaluate('10^400', 'rad')).toThrow(/too large/)
  })
})

describe('formatResult', () => {
  it('rounds to 12 significant digits and shows -0 as 0', () => {
    expect(formatResult(evaluate('sin(90)', 'rad'))).toBe('0.893996663601')
    expect(formatResult(-0)).toBe('0')
    expect(formatResult(evaluate('sin(180)', 'deg'))).toBe('0')
  })
})
