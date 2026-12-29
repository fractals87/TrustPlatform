export type Authenticator = {
  id: string | null
  authType: string | null
}

export type AuthenticatorsResponse = {
  authenticators: Authenticator[]
  rawResponse: unknown[]
}

export type AuthenticatorsApiError = {
  title: string
  status: number
  message: string
  correlationId?: string
}

export class AuthenticatorsRequestError extends Error {
  readonly authenticatorsError: AuthenticatorsApiError

  constructor(authenticatorsError: AuthenticatorsApiError) {
    super(authenticatorsError.message)
    this.authenticatorsError = authenticatorsError
    this.name = 'AuthenticatorsRequestError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function getAuthenticators(
  xSignerId: string,
  signal?: AbortSignal,
): Promise<AuthenticatorsResponse> {
  let response: Response
  const encodedSignerId = encodeURIComponent(xSignerId.trim())

  try {
    response = await fetch(`/api/authenticators?xSignerId=${encodedSignerId}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    })
  } catch {
    if (signal?.aborted) {
      throw new Error('Authenticators request was cancelled.')
    }
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The TrustPlatform backend returned an invalid authenticators response.')
  }

  if (!response.ok) {
    const error = isRecord(payload) ? payload : {}
    throw new AuthenticatorsRequestError({
      title: typeof error.title === 'string' ? error.title : 'Authenticators unavailable',
      status: typeof error.status === 'number' ? error.status : response.status,
      message:
        typeof error.message === 'string'
          ? error.message
          : 'The authenticators request could not be completed.',
      ...(typeof error.correlationId === 'string' ? { correlationId: error.correlationId } : {}),
    })
  }

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.authenticators) ||
    !Array.isArray(payload.rawResponse)
  ) {
    throw new Error('The TrustPlatform backend returned an invalid authenticators response.')
  }

  return {
    authenticators: payload.authenticators.map((item) => {
      if (!isRecord(item)) {
        return { id: null, authType: null }
      }
      return {
        id: typeof item.id === 'string' ? item.id : null,
        authType: typeof item.authType === 'string' ? item.authType : null,
      }
    }),
    rawResponse: payload.rawResponse,
  }
}
