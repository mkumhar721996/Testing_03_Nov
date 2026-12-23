export type CalcErrorKind = 'empty' | 'incomplete' | 'divide-by-zero'

export class CalcError extends Error {
  constructor(public kind: CalcErrorKind) {
    super(kind)
  }
}

const NUMBER = /^\d+(\.\d+)?|^\.\d+/

export function evaluate(expression: string): number {
  const s = expression.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/\s+/g, '')
  if (!s) throw new CalcError('empty')
  // Stripping spaces would otherwise glue "2 3" into 23.
  if (/[\d.]\s+[\d.]/.test(expression)) throw new CalcError('incomplete')
  let i = 0

  const expr = (): number => {
    let v = term()
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++]
      const r = term()
      v = op === '+' ? v + r : v - r
    }
    return v
  }
  const term = (): number => {
    let v = factor()
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++]
      const r = factor()
      if (op === '/') {
        if (r === 0) throw new CalcError('divide-by-zero')
        v /= r
      } else v *= r
    }
    return v
  }
  const factor = (): number => {
    if (s[i] === '(') {
      i++
      const v = expr()
      if (s[i] !== ')') throw new CalcError('incomplete')
      i++
      return v
    }
    const m = NUMBER.exec(s.slice(i))
    if (!m) throw new CalcError('incomplete')
    i += m[0].length
    return parseFloat(m[0])
  }

  const value = expr()
  if (i < s.length) throw new CalcError('incomplete')
  return Number(value.toPrecision(12))
}
