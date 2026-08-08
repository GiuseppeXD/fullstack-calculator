import { useEffect, useRef, useState } from 'react'
import { calculate, CalculationError } from './api/calculations'

type KeyTone = 'number' | 'function' | 'operator' | 'equals'

interface CalculatorKey {
  label: string
  value: string
  ariaLabel?: string
  tone?: KeyTone
  wide?: boolean
}

interface DisplayError {
  code: string
  message: string
}

const keys: CalculatorKey[] = [
  { label: 'AC', value: 'clear', ariaLabel: 'Clear all', tone: 'function' },
  { label: '⌫', value: 'backspace', ariaLabel: 'Backspace', tone: 'function' },
  { label: '(', value: '(', ariaLabel: 'Open parenthesis', tone: 'function' },
  { label: ')', value: ')', ariaLabel: 'Close parenthesis', tone: 'function' },
  { label: '√', value: 'sqrt', ariaLabel: 'Square root', tone: 'operator' },
  { label: '7', value: '7' },
  { label: '8', value: '8' },
  { label: '9', value: '9' },
  { label: '÷', value: '/', ariaLabel: 'Divide', tone: 'operator' },
  { label: 'xʸ', value: '^', ariaLabel: 'Power', tone: 'operator' },
  { label: '4', value: '4' },
  { label: '5', value: '5' },
  { label: '6', value: '6' },
  { label: '×', value: '*', ariaLabel: 'Multiply', tone: 'operator' },
  { label: '−', value: '-', ariaLabel: 'Subtract', tone: 'operator' },
  { label: '1', value: '1' },
  { label: '2', value: '2' },
  { label: '3', value: '3' },
  { label: '+', value: '+', ariaLabel: 'Add', tone: 'operator' },
  { label: '=', value: 'equals', ariaLabel: 'Calculate result', tone: 'equals' },
  { label: '0', value: '0', wide: true },
  { label: '.', value: '.', ariaLabel: 'Decimal point' },
  { label: '%', value: '%', ariaLabel: 'Percentage', tone: 'operator' },
]

const operators = new Set(['+', '-', '*', '/', '^'])
const postfixOperators = new Set(['%'])
const loadingDelayMs = 150
const minimumLoadingDurationMs = 300
const toastDurationMs = 8000
const errorLabels: Record<string, string> = {
  calculation_failed: 'SERVER ERROR',
  invalid_expression: 'SYNTAX ERROR',
  invalid_request: 'REQUEST ERROR',
  invalid_response: 'RESPONSE ERROR',
  math_error: 'MATH ERROR',
  network_error: 'NETWORK ERROR',
  request_error: 'REQUEST ERROR',
}

function delay(duration: number) {
  return new Promise((resolve) => window.setTimeout(resolve, duration))
}

function formatExpression(expression: string) {
  return expression.replaceAll('*', '×').replaceAll('/', '÷').replaceAll('sqrt', '√')
}

function appendDecimal(expression: string) {
  const currentNumber = expression.split(/[+\-*/^()%]/).at(-1) ?? ''
  return currentNumber.includes('.') ? expression : `${expression}${currentNumber ? '.' : '0.'}`
}

function displayErrorLabel(code: string) {
  return errorLabels[code] ?? 'ERROR'
}

function errorTitle(code: string) {
  const label = displayErrorLabel(code)
  return label === 'ERROR' ? 'Calculation error' : label.toLowerCase().replace(/^./, (letter) => letter.toUpperCase())
}

export default function App() {
  const [expression, setExpression] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<DisplayError | null>(null)
  const [toast, setToast] = useState<DisplayError | null>(null)
  const [loading, setLoading] = useState(false)
  const [showCalculating, setShowCalculating] = useState(false)
  const [displayRevision, setDisplayRevision] = useState(0)
  const [justEvaluated, setJustEvaluated] = useState(false)
  const requestRef = useRef<AbortController | null>(null)

  const submit = async () => {
    if (!expression || loading) return

    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setShowCalculating(false)
    setError(null)
    setToast(null)

    let calculatingShownAt: number | null = null
    const loadingTimer = window.setTimeout(() => {
      calculatingShownAt = performance.now()
      setShowCalculating(true)
    }, loadingDelayMs)

    try {
      const response = await calculate({ expression }, controller.signal)
      window.clearTimeout(loadingTimer)
      if (calculatingShownAt !== null) {
        await delay(Math.max(0, minimumLoadingDurationMs - (performance.now() - calculatingShownAt)))
      }
      if (controller.signal.aborted) return
      setResult(String(response.result))
      setDisplayRevision((current) => current + 1)
      setJustEvaluated(true)
    } catch (caughtError) {
      if (caughtError instanceof DOMException && caughtError.name === 'AbortError') return
      window.clearTimeout(loadingTimer)
      if (calculatingShownAt !== null) {
        await delay(Math.max(0, minimumLoadingDurationMs - (performance.now() - calculatingShownAt)))
      }
      if (controller.signal.aborted) return
      setResult(null)
      const failure = caughtError instanceof CalculationError
        ? { code: caughtError.code, message: caughtError.message }
        : {
            code: 'network_error',
            message: caughtError instanceof Error ? caughtError.message : 'Unable to calculate',
          }
      setError(failure)
      setToast(failure)
      setDisplayRevision((current) => current + 1)
    } finally {
      window.clearTimeout(loadingTimer)
      if (requestRef.current === controller) {
        setShowCalculating(false)
        setLoading(false)
      }
    }
  }

  const pressKey = (value: string) => {
    if (loading) return
    setError(null)
    setToast(null)

    if (value === 'clear') {
      setExpression('')
      setResult(null)
      setJustEvaluated(false)
      return
    }
    if (value === 'backspace') {
      setExpression((current) => current.slice(0, -1))
      setResult(null)
      setJustEvaluated(false)
      return
    }
    if (value === 'equals') {
      void submit()
      return
    }

    const shouldContinueResult = justEvaluated && (operators.has(value) || postfixOperators.has(value)) && result !== null
    const base = shouldContinueResult ? result : justEvaluated ? '' : expression
    let next = base

    if (value === 'sqrt') {
      next = `${base}sqrt(`
    } else if (value === '.') {
      next = appendDecimal(base)
    } else if (operators.has(value)) {
      if (!base && value !== '-') return
      next = operators.has(base.at(-1) ?? '') ? `${base.slice(0, -1)}${value}` : `${base}${value}`
    } else if (postfixOperators.has(value)) {
      if (!base || operators.has(base.at(-1) ?? '') || base.at(-1) === '(') return
      next = `${base}${value}`
    } else {
      next = `${base}${value}`
    }

    setExpression(next)
    setResult(null)
    setJustEvaluated(false)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return

      let value: string | undefined
      if (/^[0-9.+\-*/^()%]$/.test(event.key)) value = event.key
      if (event.key === 'Enter' || event.key === '=') value = 'equals'
      if (event.key === 'Backspace' || event.key === 'Delete') value = 'backspace'
      if (event.key === 'Escape') value = 'clear'
      if (event.key.toLowerCase() === 's') value = 'sqrt'

      if (value) {
        event.preventDefault()
        pressKey(value)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  useEffect(() => () => requestRef.current?.abort(), [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toastDurationMs)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-3 py-5 font-panel text-slate-100 sm:px-6 sm:py-10">
      <div className="ambient-grid" aria-hidden="true" />
      <section
        className="instrument relative w-full max-w-[29rem] rounded-[2rem] border border-white/10 p-3 shadow-instrument sm:p-5"
        aria-label="Calculator"
      >
        <header className="flex items-center justify-between px-2 pb-4 pt-1">
          <div>
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.3em] text-cyan-300/70">Radian Instruments</p>
            <h1 className="mt-1 text-sm font-semibold tracking-[0.16em] text-slate-200">MODEL CX-08</h1>
          </div>
          <div className="flex items-center gap-2 text-[0.62rem] uppercase tracking-[0.2em] text-slate-500">
            <span className={`status-light ${showCalculating ? 'animate-pulse bg-amber-300' : 'bg-emerald-400'}`} />
            {showCalculating ? 'Compute' : 'Ready'}
          </div>
        </header>

        <div className="display-screen mb-4 min-h-36 rounded-2xl border border-cyan-900/80 px-4 py-4 sm:min-h-40 sm:px-5">
          <div className="flex items-start justify-between gap-4 text-[0.62rem] uppercase tracking-[0.24em] text-cyan-200/40">
            <span>Expression</span>
            <span>Deg / Float</span>
          </div>
          <div className="flex min-h-20 flex-col justify-end overflow-hidden py-2 text-right font-display">
            <p
              className="break-all text-xl leading-relaxed text-cyan-100/70 sm:text-2xl"
              aria-label="Expression"
              data-testid="expression"
            >
              {formatExpression(expression) || '0'}
            </p>
            <p
              className={`mt-1 min-h-9 break-all text-3xl font-semibold tracking-tight sm:text-4xl ${error ? 'text-rose-300' : 'text-cyan-50'}`}
              role="status"
              aria-live="polite"
            >
              {showCalculating ? (
                <span className="scan-text display-state text-lg tracking-[0.22em]">CALCULATING</span>
              ) : error ? (
                <span key={`error-${displayRevision}`} className="display-state text-xl tracking-[0.14em] sm:text-2xl">
                  {displayErrorLabel(error.code)}
                </span>
              ) : result !== null ? (
                <span key={`result-${displayRevision}`} className="display-state">= {result}</span>
              ) : null}
            </p>
          </div>
        </div>

        <div className="mb-3 flex items-center justify-between px-2 text-[0.58rem] uppercase tracking-[0.2em] text-slate-600">
          <span>Scientific input</span>
          <span>Keyboard enabled</span>
        </div>

        <div className="grid grid-cols-5 gap-2 sm:gap-2.5" aria-label="Calculator keypad">
          {keys.map((key) => (
            <button
              key={key.value}
              type="button"
              className={`calculator-key key-${key.tone ?? 'number'} ${key.wide ? 'col-span-2' : ''}`}
              aria-label={key.ariaLabel ?? key.label}
              aria-disabled={loading}
              disabled={showCalculating}
              onClick={() => pressKey(key.value)}
            >
              {key.label}
            </button>
          ))}
        </div>

        <footer className="flex items-center justify-between px-2 pb-1 pt-4 text-[0.55rem] uppercase tracking-[0.2em] text-slate-600">
          <span>S = square root</span>
          <span>Esc = clear</span>
        </footer>
      </section>

      {toast ? (
        <aside className="error-toast fixed inset-x-4 bottom-4 z-20 ml-auto max-w-sm sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-6 sm:w-full" role="alert">
          <div className="flex items-start gap-3">
            <span className="error-toast-icon" aria-hidden="true">!</span>
            <div className="min-w-0 flex-1">
              <p className="break-all text-[0.58rem] font-bold uppercase tracking-[0.2em] text-rose-300/70">{toast.code}</p>
              <h2 className="mt-1 text-sm font-semibold tracking-wide text-rose-100">{errorTitle(toast.code)}</h2>
              <p className="mt-2 max-h-32 overflow-auto break-words pr-2 text-sm leading-relaxed text-slate-300">{toast.message}</p>
            </div>
            <button className="error-toast-close" type="button" aria-label="Dismiss error" onClick={() => setToast(null)}>×</button>
          </div>
          <span className="error-toast-timer" aria-hidden="true" />
        </aside>
      ) : null}
    </main>
  )
}
