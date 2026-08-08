import { afterEach, describe, expect, it, vi } from 'vitest'
import { calculate, CalculationError } from './calculations'

describe('calculate', () => {
  afterEach(() => vi.restoreAllMocks())

  it('preserves the API error code and message', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      json: vi.fn().mockResolvedValue({
        error: {
          code: 'invalid_expression',
          message: 'The symbol "." cannot be used here.',
          position: 1,
        },
      }),
    } as unknown as Response)

    const error = await calculate({ expression: '.(' }).catch((caughtError: unknown) => caughtError)

    expect(error).toBeInstanceOf(CalculationError)
    expect(error).toMatchObject({
      code: 'invalid_expression',
      message: 'The symbol "." cannot be used here.',
      position: 1,
    })
  })

  it('uses a stable fallback code for a non-JSON error response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
      json: vi.fn().mockRejectedValue(new SyntaxError('Not JSON')),
    } as unknown as Response)

    await expect(calculate({ expression: '1+1' })).rejects.toMatchObject({
      code: 'request_error',
      message: 'Calculation failed (503)',
    })
  })
})
