// Stand-in for the typed-expression story's evaluator (not yet in the repository):
// numbers, + - * / and parentheses. Returns null for anything that is not a finite number.
export function evaluate(expression: string): string | null {
  const tokens = expression.match(/\d+\.?\d*|\.\d+|[-+*/()]|\S/g) ?? []
  let pos = 0

  const peek = () => tokens[pos]
  function primary(): number {
    const t = tokens[pos++]
    if (t === '(') {
      const v = sum()
      if (tokens[pos++] !== ')') throw new Error('missing )')
      return v
    }
    if (t === '-') return -primary()
    if (t === '+') return primary()
    const n = Number(t)
    if (t === undefined || Number.isNaN(n)) throw new Error('unexpected token')
    return n
  }
  function product(): number {
    let v = primary()
    while (peek() === '*' || peek() === '/') v = tokens[pos++] === '*' ? v * primary() : v / primary()
    return v
  }
  function sum(): number {
    let v = product()
    while (peek() === '+' || peek() === '-') v = tokens[pos++] === '+' ? v + product() : v - product()
    return v
  }

  try {
    const value = sum()
    if (pos < tokens.length || !Number.isFinite(value)) return null
    return String(Math.round(value * 1e6) / 1e6)
  } catch {
    return null
  }
}
