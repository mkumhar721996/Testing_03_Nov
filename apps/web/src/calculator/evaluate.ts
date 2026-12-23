export type AngleUnit = 'rad' | 'deg'
export class CalcError extends Error {}

const FUNCTIONS = ['sin', 'cos', 'tan', 'sqrt', 'log', 'ln']
const CLOSING = 'Missing closing parenthesis. Add ")" to finish the expression.'

const round = (v: number) => parseFloat(v.toPrecision(12))

/** Shows a value to 12 significant digits, with -0 as 0. */
export function formatResult(value: number): string {
  const r = round(value)
  return Object.is(r, -0) ? '0' : String(r)
}

function applyFunction(name: string, x: number, angle: AngleUnit): number {
  const shown = round(x)
  if (name === 'sqrt') {
    if (x < 0) throw new CalcError(`sqrt: input must be 0 or greater, but you entered ${shown}.`)
    return Math.sqrt(x)
  }
  if (name === 'log' || name === 'ln') {
    if (x <= 0) throw new CalcError(`${name}: input must be greater than 0, but you entered ${shown}.`)
    return name === 'log' ? Math.log10(x) : Math.log(x)
  }
  const deg = angle === 'deg'
  const a = deg ? (x * Math.PI) / 180 : x
  if (name === 'tan' && Math.abs(Math.cos(a)) < 1e-12) {
    throw new CalcError(
      `tan: undefined at ${shown}${deg ? '°' : ' rad'}. Choose an angle that is not an odd multiple of ${deg ? '90°' : 'π/2'}.`,
    )
  }
  const v = name === 'sin' ? Math.sin(a) : name === 'cos' ? Math.cos(a) : Math.tan(a)
  // Degrees convert through PI, so exact zeros such as sin(180°) come out as float noise.
  return deg && Math.abs(v) < 1e-15 ? 0 : v
}

/** Recursive-descent evaluator; throws CalcError with a plain "what happened and how to fix it" message. */
export function evaluate(source: string, angle: AngleUnit): number {
  const s = source.replace(/\s+/g, '').replace(/π/g, 'pi')
  let i = 0
  const peek = () => s[i]
  const fail = (m: string): never => {
    throw new CalcError(m)
  }

  function expr(): number {
    let v = term()
    while (peek() === '+' || peek() === '-') {
      const op = s[i++]
      const r = term()
      v = op === '+' ? v + r : v - r
    }
    return v
  }

  function term(): number {
    let v = unary()
    while (peek() === '*' || peek() === '/') {
      const op = s[i++]
      const r = unary()
      if (op === '/' && r === 0) fail('Cannot divide by zero. Change the divisor to a non-zero number.')
      v = op === '*' ? v * r : v / r
    }
    return v
  }

  function unary(): number {
    if (peek() === '-') {
      i++
      return -unary()
    }
    return power()
  }

  function power(): number {
    const base = atom()
    if (peek() !== '^') return base
    i++
    const exp = unary()
    if (base === 0 && exp < 0) fail('^: 0 cannot be raised to a negative power. Use a base other than 0.')
    return Math.pow(base, exp)
  }

  function atom(): number {
    if (peek() === '(') {
      i++
      const v = expr()
      if (peek() !== ')') fail(CLOSING)
      i++
      return v
    }
    const num = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i))
    if (num) {
      i += num[0].length
      return parseFloat(num[0])
    }
    const word = /^[a-z]+/.exec(s.slice(i))
    if (word) {
      const name = word[0]
      i += name.length
      if (name === 'pi') return Math.PI
      if (name === 'e') return Math.E
      if (!FUNCTIONS.includes(name)) fail(`Unknown function "${name}". Use sin, cos, tan, sqrt, log or ln.`)
      if (peek() !== '(') fail(`${name} needs brackets, for example ${name}(2).`)
      i++
      const x = expr()
      if (peek() !== ')') fail(CLOSING)
      i++
      return applyFunction(name, x, angle)
    }
    if (i >= s.length) fail('The expression is incomplete. Finish it after the last operator.')
    return fail(`Unexpected "${s[i]}". Use numbers, + - * / ^ and the listed functions.`)
  }

  if (!s) fail('Enter an expression to calculate, for example 2^(1+2)+sqrt(16).')
  const v = expr()
  if (i < s.length) fail(`Unexpected "${s[i]}". Check the brackets and operators.`)
  if (!Number.isFinite(v)) fail('The result is too large to show. Use smaller numbers.')
  return v
}
