import { useRef, useState, type FormEvent } from 'react'
import { TechniciansShell } from '../technicians/TechniciansShell'
import { CalcError, evaluate, formatResult, type AngleUnit } from './evaluate'

type Outcome =
  | { kind: 'idle' }
  | { kind: 'result'; expr: string; value: number; angle: AngleUnit }
  | { kind: 'error'; message: string }

const ANGLE_UNITS: { id: AngleUnit; label: string }[] = [
  { id: 'rad', label: 'Radians' },
  { id: 'deg', label: 'Degrees' },
]

const FUNCTION_KEYS = ['sin(', 'cos(', 'tan(', '^', 'sqrt(', 'log(', 'ln(', '(', ')']
const EXAMPLES = ['2^(1+2)+sqrt(16)', 'sin(90)', 'log(0)', 'sqrt(-4)']

const REFERENCE = [
  { name: 'sin, cos, tan', example: 'sin(90)', valid: 'Any number; tan is undefined at odd multiples of 90° (π/2 rad)' },
  { name: 'x^y (power)', example: '2^(1+2)', valid: 'Any number; 0^negative is undefined' },
  { name: 'sqrt( )', example: 'sqrt(16)', valid: '0 or greater' },
  { name: 'log( ) base 10', example: 'log(1000)', valid: 'Greater than 0' },
  { name: 'ln( ) natural', example: 'ln(2.718)', valid: 'Greater than 0' },
]

function run(expr: string, angle: AngleUnit): Outcome {
  try {
    return { kind: 'result', expr, value: evaluate(expr, angle), angle }
  } catch (e) {
    if (!(e instanceof CalcError)) throw e
    return { kind: 'error', message: e.message }
  }
}

export function CalculatorPage() {
  const [expression, setExpression] = useState('')
  const [angle, setAngle] = useState<AngleUnit>('rad')
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })
  const inputRef = useRef<HTMLInputElement>(null)

  function submit(e: FormEvent) {
    e.preventDefault()
    setOutcome(run(expression, angle))
  }

  function changeAngle(next: AngleUnit) {
    setAngle(next)
    if (outcome.kind !== 'idle') setOutcome(run(expression, next))
  }

  function insert(text: string) {
    const input = inputRef.current
    const start = input?.selectionStart ?? expression.length
    const end = input?.selectionEnd ?? start
    setExpression(expression.slice(0, start) + text + expression.slice(end))
    const caret = start + text.length
    input?.focus()
    // The controlled value updates on the next render; move the caret after it.
    requestAnimationFrame(() => input?.setSelectionRange(caret, caret))
  }

  function tryExample(example: string) {
    setExpression(example)
    setOutcome(run(example, angle))
    inputRef.current?.focus()
  }

  function clear() {
    setExpression('')
    setOutcome({ kind: 'idle' })
    inputRef.current?.focus()
  }

  return (
    <TechniciansShell current="items">
      <main className="stack stack-lg" aria-label="Calculator">
        <h1>Calculator</h1>
        <div className="calc-layout">
          <section className="card" aria-label="Calculator expression">
            <form className="stack" noValidate onSubmit={submit}>
              <div className="calc-row">
                <div className="field">
                  <label htmlFor="calc-expression">Expression</label>
                  <input
                    ref={inputRef}
                    id="calc-expression"
                    className="input calc-input"
                    autoComplete="off"
                    spellCheck={false}
                    aria-describedby="calc-hint"
                    aria-invalid={outcome.kind === 'error' ? true : undefined}
                    value={expression}
                    onChange={(e) => setExpression(e.target.value)}
                  />
                  <span className="field-hint" id="calc-hint">
                    Use ^ for powers and sqrt( ) for roots. Press Enter to calculate.
                  </span>
                </div>
                <div className="field">
                  <span className="field-label" id="calc-angle-label">
                    Angle unit
                  </span>
                  <div className="unit" role="group" aria-labelledby="calc-angle-label">
                    {ANGLE_UNITS.map((u) => (
                      <button key={u.id} type="button" aria-pressed={angle === u.id} onClick={() => changeAngle(u.id)}>
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="fkeys" role="group" aria-label="Insert a function">
                {FUNCTION_KEYS.map((k) => (
                  <button key={k} type="button" className="btn btn-secondary" aria-label={`Insert ${k}`} onClick={() => insert(k)}>
                    {k}
                  </button>
                ))}
              </div>
              <div className="cluster">
                <button className="btn btn-primary" type="submit">
                  Calculate
                </button>
                <button className="btn btn-ghost" type="button" onClick={clear}>
                  Clear
                </button>
              </div>
              <div className="cluster" role="group" aria-label="Try an example">
                <span className="field-hint">Try:</span>
                {EXAMPLES.map((ex) => (
                  <button key={ex} type="button" className="btn btn-ghost btn-sm mono" onClick={() => tryExample(ex)}>
                    {ex}
                  </button>
                ))}
              </div>
              <div className="result" aria-live="polite">
                {outcome.kind === 'idle' && (
                  <div className="field-hint">Enter an expression and press Calculate. The result appears here.</div>
                )}
                {outcome.kind === 'result' && (
                  <>
                    <div className="result-expr">
                      {outcome.expr} <span className="badge">{outcome.angle === 'deg' ? 'degrees' : 'radians'}</span>
                    </div>
                    <div className="result-value">= {formatResult(outcome.value)}</div>
                  </>
                )}
                {outcome.kind === 'error' && (
                  <div className="alert alert-danger" role="alert">
                    <strong>Can't calculate this.</strong> <span>{outcome.message}</span>
                  </div>
                )}
              </div>
            </form>
          </section>

          <section className="card" aria-labelledby="calc-ref-title">
            <h2 className="card-title" id="calc-ref-title">
              Scientific functions
            </h2>
            <p className="field-hint">Use them anywhere inside an expression.</p>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Function</th>
                    <th scope="col">Example</th>
                    <th scope="col">Valid input</th>
                  </tr>
                </thead>
                <tbody>
                  {REFERENCE.map((f) => (
                    <tr key={f.name}>
                      <td>{f.name}</td>
                      <td className="mono">{f.example}</td>
                      <td>{f.valid}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </TechniciansShell>
  )
}
