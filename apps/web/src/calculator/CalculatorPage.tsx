import { useId, useState } from 'react'
import { CalcError, evaluate } from './evaluate'

type Outcome = { kind: 'idle' } | { kind: 'result'; expression: string; value: number } | { kind: 'error'; error: CalcError }

type Key = { id: string; label: string; ariaLabel?: string }

const KEYS: Key[] = [
  { id: 'clear', label: 'C', ariaLabel: 'Clear expression' },
  { id: 'open', label: '(' },
  { id: 'close', label: ')' },
  { id: 'divide', label: '÷' },
  { id: '7', label: '7' },
  { id: '8', label: '8' },
  { id: '9', label: '9' },
  { id: 'multiply', label: '×' },
  { id: '4', label: '4' },
  { id: '5', label: '5' },
  { id: '6', label: '6' },
  { id: 'subtract', label: '−' },
  { id: '1', label: '1' },
  { id: '2', label: '2' },
  { id: '3', label: '3' },
  { id: 'add', label: '+' },
  { id: '0', label: '0' },
  { id: 'point', label: '.' },
  { id: 'delete', label: '⌫', ariaLabel: 'Delete last character' },
  { id: 'equals', label: '=', ariaLabel: 'Equals' },
]

const OPERATORS = ['÷', '×', '−', '+']

const MESSAGES: Record<CalcError['kind'], string> = {
  'divide-by-zero': "Can't divide by zero. Change the divisor and press =.",
  incomplete: 'This expression is incomplete. Check for a missing number or bracket and press =.',
  empty: 'Enter an expression first, such as 9 − 4.',
}

const normalise = (text: string) => text.replace(/\*/g, '×').replace(/\//g, '÷').replace(/(\d|\)|\s)-/g, '$1−')

export function CalculatorPage() {
  const id = useId()
  const [expression, setExpression] = useState('')
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' })

  const edit = (next: string) => {
    setExpression(next)
    setOutcome({ kind: 'idle' })
  }

  const press = () => {
    try {
      setOutcome({ kind: 'result', expression, value: evaluate(expression) })
    } catch (e) {
      if (!(e instanceof CalcError)) throw e
      setOutcome({ kind: 'error', error: e })
    }
  }

  const onKey = (key: Key) => {
    if (key.id === 'equals') press()
    else if (key.id === 'clear') edit('')
    else if (key.id === 'delete') edit(expression.replace(/\s*.\s*$/, ''))
    else edit(expression + (OPERATORS.includes(key.label) ? ` ${key.label} ` : key.label))
  }

  const failed = outcome.kind === 'error'

  return (
    <main className="calc-page">
      <h1>Calculator</h1>
      <div className="calc">
        <div>
          <label htmlFor={`${id}-expr`}>Expression</label>
          <input
            id={`${id}-expr`}
            className="expr"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            value={expression}
            aria-invalid={failed ? true : undefined}
            aria-describedby={`${id}-out`}
            onChange={(e) => edit(normalise(e.target.value))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === '=') {
                e.preventDefault()
                press()
              }
            }}
          />
        </div>
        <div id={`${id}-out`} className={failed ? 'out is-error' : 'out'} role="status" aria-live="polite">
          {outcome.kind === 'idle' && (
            <span className="hint">{expression.trim() ? 'Press = to see the result' : 'Result appears here after you press ='}</span>
          )}
          {outcome.kind === 'result' && (
            <>
              <span className="hint">{outcome.expression} =</span>
              <span className="val">{outcome.value}</span>
            </>
          )}
          {outcome.kind === 'error' && <span className="err">{MESSAGES[outcome.error.kind]}</span>}
        </div>
        <div className="pad" role="group" aria-label="Keys">
          {KEYS.map((key) => (
            <button
              key={key.id}
              type="button"
              className={key.id === 'equals' ? 'btn btn-primary btn-lg' : 'btn btn-secondary btn-lg'}
              aria-label={key.ariaLabel}
              onClick={() => onKey(key)}
            >
              {key.label}
            </button>
          ))}
        </div>
      </div>
    </main>
  )
}
