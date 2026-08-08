import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  afterEach(() => vi.unstubAllGlobals())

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

  it('shows an API error and preserves the expression', async () => {
    mockFetch({ error: { code: 'math_error', message: 'Division by zero' } }, false, 422)
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: '4' }))
    await user.click(screen.getByRole('button', { name: 'Divide' }))
    await user.click(screen.getByRole('button', { name: '0' }))
    await user.click(screen.getByRole('button', { name: 'Calculate result' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Division by zero'))
    expect(screen.getByTestId('expression')).toHaveTextContent('4÷0')
  })
})
