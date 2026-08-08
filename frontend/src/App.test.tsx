import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

function mockFetch(body: unknown, ok = true, status = 200) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response)
}

describe('calculator', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('enters an expression using the keypad', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '7' }))
    await user.click(screen.getByRole('button', { name: 'Multiply' }))
    await user.click(screen.getByRole('button', { name: '8' }))
    await user.click(screen.getByRole('button', { name: 'Decimal point' }))
    await user.click(screen.getByRole('button', { name: '5' }))

    expect(screen.getByTestId('expression')).toHaveTextContent('7×8.5')
  })

  it('supports keyboard entry, backspace, and clear', () => {
    render(<App />)

    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '+' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(screen.getByTestId('expression')).toHaveTextContent('1+')

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('expression')).toHaveTextContent('0')

    fireEvent.keyDown(window, { key: '5' })
    fireEvent.keyDown(window, { key: '0' })
    fireEvent.keyDown(window, { key: '%' })
    expect(screen.getByTestId('expression')).toHaveTextContent('50%')
  })

  it('submits the complete expression and displays the result', async () => {
    const fetchMock = mockFetch({ result: 9 })
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Square root' }))
    await user.click(screen.getByRole('button', { name: '9' }))
    await user.click(screen.getByRole('button', { name: 'Close parenthesis' }))
    await user.click(screen.getByRole('button', { name: 'Power' }))
    await user.click(screen.getByRole('button', { name: '2' }))
    await user.click(screen.getByRole('button', { name: 'Calculate result' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('= 9'))
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/calculations', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ expression: 'sqrt(9)^2' }),
    }))
  })

  it('submits a postfix percentage from the keypad', async () => {
    const fetchMock = mockFetch({ result: 0.5 })
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '5' }))
    await user.click(screen.getByRole('button', { name: '0' }))
    await user.click(screen.getByRole('button', { name: 'Percentage' }))
    await user.click(screen.getByRole('button', { name: 'Calculate result' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('= 0.5'))
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/calculations', expect.objectContaining({
      body: JSON.stringify({ expression: '50%' }),
    }))
  })

  it('keeps API details in a dismissible toast and a short code in the display', async () => {
    mockFetch({
      error: {
        code: 'math_error',
        message: 'Division by zero is not allowed for this calculation',
      },
    }, false, 422)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '4' }))
    await user.click(screen.getByRole('button', { name: 'Divide' }))
    await user.click(screen.getByRole('button', { name: '0' }))
    await user.click(screen.getByRole('button', { name: 'Calculate result' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('MATH ERROR'))
    expect(screen.getByRole('status')).not.toHaveTextContent('Division by zero')
    expect(screen.getByRole('alert')).toHaveTextContent('math_error')
    expect(screen.getByRole('alert')).toHaveTextContent('Division by zero is not allowed for this calculation')
    expect(screen.getByTestId('expression')).toHaveTextContent('4÷0')

    await user.click(screen.getByRole('button', { name: 'Dismiss error' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('MATH ERROR')
  })

  it('automatically dismisses error details without removing the display code', async () => {
    let resolveFetch!: (response: Response) => void
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => {
      resolveFetch = resolve
    }))
    vi.useFakeTimers()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(screen.getByRole('button', { name: 'Calculate result' }))
    await act(async () => resolveFetch({
      ok: false,
      status: 400,
      json: vi.fn().mockResolvedValue({
        error: {
          code: 'invalid_expression',
          message: 'The expression is incomplete. Add a number or another expression to complete it.',
          position: 2,
        },
      }),
    } as unknown as Response))

    expect(screen.getByRole('alert')).toHaveTextContent('The expression is incomplete')
    expect(screen.getByRole('alert')).not.toHaveTextContent('position 2')
    await act(() => vi.advanceTimersByTimeAsync(7999))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(1))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('SYNTAX ERROR')
  })

  it('avoids flashing the calculating state for a fast response', async () => {
    let resolveFetch!: (response: Response) => void
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => {
      resolveFetch = resolve
    }))
    vi.useFakeTimers()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '6' }))
    fireEvent.click(screen.getByRole('button', { name: 'Multiply' }))
    fireEvent.click(screen.getByRole('button', { name: '6' }))
    fireEvent.click(screen.getByRole('button', { name: 'Calculate result' }))

    expect(screen.getByRole('button', { name: '6' })).toBeEnabled()
    expect(screen.getByRole('button', { name: '6' })).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(screen.getByRole('button', { name: '9' }))
    expect(screen.getByTestId('expression')).toHaveTextContent('6×6')
    expect(screen.queryByText('CALCULATING')).not.toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(47))
    await act(async () => resolveFetch({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ result: 36 }),
    } as unknown as Response))

    expect(screen.queryByText('CALCULATING')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('= 36')
  })

  it('keeps a visible calculating state long enough to transition smoothly', async () => {
    let resolveFetch!: (response: Response) => void
    vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise((resolve) => {
      resolveFetch = resolve
    }))
    vi.useFakeTimers()
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: '9' }))
    fireEvent.click(screen.getByRole('button', { name: 'Calculate result' }))

    await act(() => vi.advanceTimersByTimeAsync(149))
    expect(screen.queryByText('CALCULATING')).not.toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByText('CALCULATING')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '9' })).toBeDisabled()

    await act(async () => resolveFetch({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ result: 9 }),
    } as unknown as Response))
    await act(() => vi.advanceTimersByTimeAsync(299))
    expect(screen.getByText('CALCULATING')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(1))

    expect(screen.queryByText('CALCULATING')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('= 9')
    expect(screen.getByRole('button', { name: '9' })).toBeEnabled()
  })
})
