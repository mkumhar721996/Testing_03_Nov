import { useEffect, useRef, useState, type FormEvent } from 'react'
import { evaluate } from './evaluate'
import { SessionHistoryList } from './SessionHistoryList'
import { useCalculationHistory } from './useCalculationHistory'

const TOAST_MS = 3000

export function CalculatorPage() {
  const { entries, record, status } = useCalculationHistory()
  const [expression, setExpression] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [toast, setToast] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(false), TOAST_MS)
    return () => clearTimeout(timer)
  }, [toast])

  function calculate(ev: FormEvent) {
    ev.preventDefault()
    const text = expression.trim()
    const value = text ? evaluate(text) : null
    if (value === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setResult(`${text} = ${value}`)
    record(text, value)
  }

  function reuse(past: string) {
    setExpression(past)
    setInvalid(false)
    input.current?.focus()
    setToast(true)
  }

  return (
    <main className="app-main">
      <div className="page-head">
        <h1 className="text-[length:var(--font-size-xl)] font-[var(--font-weight-bold)]">Calculator</h1>
      </div>
      <div className="calc-grid">
        <section className="card" aria-labelledby="calc-t">
          <h2 className="card-title" id="calc-t">
            Expression
          </h2>
          <form className="stack" onSubmit={calculate} noValidate>
            <div className="field">
              <label htmlFor="expr">Type an expression</label>
              <div className="input-row">
                <input
                  className={`input${invalid ? ' is-invalid' : ''}`}
                  id="expr"
                  ref={input}
                  autoComplete="off"
                  placeholder="e.g. (18.5 + 4.25) * 3"
                  aria-describedby={invalid ? 'expr-hint expr-err' : 'expr-hint'}
                  aria-invalid={invalid || undefined}
                  value={expression}
                  onChange={(e) => setExpression(e.target.value)}
                />
                <button className="btn btn-primary" type="submit">
                  Calculate
                </button>
              </div>
              <span className="field-hint" id="expr-hint">
                Use numbers and + - * / ( ).
              </span>
              {invalid && (
                <span className="field-error" id="expr-err" role="alert">
                  Enter a valid expression, for example 12 * (3 + 4).
                </span>
              )}
            </div>
            <div className="muted" aria-live="polite">
              {result ?? 'Result appears here.'}
            </div>
          </form>
        </section>
        <SessionHistoryList
          entries={entries}
          status={status}
          onReuse={reuse}
          onStartTyping={() => input.current?.focus()}
        />
      </div>
      {toast && (
        <div className="toast" role="status">
          Expression ready to use again
        </div>
      )}
    </main>
  )
}
