export interface CalculationRequest {
  expression: string
}

export interface CalculationResponse {
  result: number
}

interface ErrorResponse {
  error?: {
    code?: string
    message?: string
    position?: number
  }
  message?: string
}

export class CalculationError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly position?: number,
  ) {
    super(message)
    this.name = 'CalculationError'
  }
}

export async function calculate(
  request: CalculationRequest,
  signal?: AbortSignal,
): Promise<CalculationResponse> {
  const response = await fetch('/api/v1/calculations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  })

  if (!response.ok) {
    let details: ErrorResponse = {}
    try {
      details = (await response.json()) as ErrorResponse
    } catch {
      // A non-JSON error still gets a useful status-based message.
    }
    throw new CalculationError(
      details.error?.code ?? 'request_error',
      details.error?.message ?? details.message ?? `Calculation failed (${response.status})`,
      details.error?.position,
    )
  }

  const data = (await response.json()) as Partial<CalculationResponse>
  if (typeof data.result !== 'number' || !Number.isFinite(data.result)) {
    throw new CalculationError('invalid_response', 'The server returned an invalid result')
  }

  return { result: data.result }
}
