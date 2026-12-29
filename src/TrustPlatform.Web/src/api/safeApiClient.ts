export type SafeApiParameter = {
  name: string
  defaultValue: string | null
  required: boolean
}

export type SafeApiOperation = {
  id: string
  label: string
  area: string
  profile: string
  service: string
  method: string
  pathParameters: SafeApiParameter[]
  queryParameters: SafeApiParameter[]
  bodyTemplate: string | null
  isUpload: boolean
  isBinary: boolean
  accept: string
}

export type SafeApiResult = {
  result?: unknown
  rawResponse?: unknown
  blob?: Blob
  fileName?: string
}

export type SafeApiApiError = {
  title: string
  status: number
  message: string
  correlationId?: string
}

export class SafeApiRequestError extends Error {
  readonly safeApiError: SafeApiApiError

  constructor(safeApiError: SafeApiApiError) {
    super(safeApiError.message)
    this.safeApiError = safeApiError
    this.name = 'SafeApiRequestError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function parseError(response: Response): Promise<SafeApiApiError> {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = {}
  }
  const error = isRecord(payload) ? payload : {}
  return {
    title: typeof error.title === 'string' ? error.title : 'SAFE API unavailable',
    status: typeof error.status === 'number' ? error.status : response.status,
    message:
      typeof error.message === 'string'
        ? error.message
        : 'The SAFE API request could not be completed.',
    ...(typeof error.correlationId === 'string' ? { correlationId: error.correlationId } : {}),
  }
}

export async function getSafeApiOperations(
  signal?: AbortSignal,
): Promise<SafeApiOperation[]> {
  let response: Response
  try {
    response = await fetch('/api/safe/operations', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    })
  } catch {
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  if (!response.ok) {
    throw new SafeApiRequestError(await parseError(response))
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The TrustPlatform backend returned an invalid SAFE API operation list.')
  }
  if (!Array.isArray(payload)) {
    throw new Error('The TrustPlatform backend returned an invalid SAFE API operation list.')
  }

  return payload.filter(isRecord).map((operation) => ({
    id: typeof operation.id === 'string' ? operation.id : '',
    label: typeof operation.label === 'string' ? operation.label : '',
    area: typeof operation.area === 'string' ? operation.area : '',
    profile: typeof operation.profile === 'string' ? operation.profile : '',
    service: typeof operation.service === 'string' ? operation.service : '',
    method: typeof operation.method === 'string' ? operation.method : '',
    pathParameters: Array.isArray(operation.pathParameters)
      ? operation.pathParameters.filter(isRecord).map(parseParameter)
      : [],
    queryParameters: Array.isArray(operation.queryParameters)
      ? operation.queryParameters.filter(isRecord).map(parseParameter)
      : [],
    bodyTemplate: typeof operation.bodyTemplate === 'string' ? operation.bodyTemplate : null,
    isUpload: operation.isUpload === true,
    isBinary: operation.isBinary === true,
    accept: typeof operation.accept === 'string' ? operation.accept : 'application/json',
  }))
}

function parseParameter(value: Record<string, unknown>): SafeApiParameter {
  return {
    name: typeof value.name === 'string' ? value.name : '',
    defaultValue: typeof value.defaultValue === 'string' ? value.defaultValue : null,
    required: value.required === true,
  }
}

export async function executeSafeApiOperation(
  operationId: string,
  pathParameters: Record<string, string>,
  queryParameters: Record<string, string>,
  body: unknown,
  isBinary: boolean,
): Promise<SafeApiResult> {
  let response: Response
  try {
    response = await fetch(`/api/safe/operations/${encodeURIComponent(operationId)}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({
        pathParameters,
        queryParameters,
        body,
      }),
    })
  } catch {
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  if (!response.ok) {
    throw new SafeApiRequestError(await parseError(response))
  }

  if (isBinary || !response.headers.get('Content-Type')?.includes('json')) {
    const disposition = response.headers.get('Content-Disposition')
    const fileName = disposition?.match(/filename="?([^";]+)"?/i)?.[1]
    return {
      blob: await response.blob(),
      fileName: fileName ?? 'safe-response',
    }
  }

  const payload: unknown = await response.json()
  if (
    !isRecord(payload) ||
    !('result' in payload) ||
    !('rawResponse' in payload)
  ) {
    throw new Error('The TrustPlatform backend returned an invalid SAFE API response.')
  }
  return {
    result: payload.result,
    rawResponse: payload.rawResponse,
  }
}

export async function uploadSafeApiOperation(
  operationId: string,
  fields: Record<string, string>,
  file: File,
): Promise<SafeApiResult> {
  const formData = new FormData()
  Object.entries(fields).forEach(([key, value]) => formData.append(key, value))
  formData.append('file', file)

  let response: Response
  try {
    response = await fetch(
      `/api/safe/operations/${encodeURIComponent(operationId)}/upload`,
      {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        body: formData,
      },
    )
  } catch {
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  if (!response.ok) {
    throw new SafeApiRequestError(await parseError(response))
  }
  const payload: unknown = await response.json()
  if (!isRecord(payload) || !('result' in payload) || !('rawResponse' in payload)) {
    throw new Error('The TrustPlatform backend returned an invalid SAFE API response.')
  }
  return {
    result: payload.result,
    rawResponse: payload.rawResponse,
  }
}

export async function authenticateSafeApi(
  profile: 'MANAGER' | 'ENDUSER',
): Promise<{
  authenticated: boolean
  tokenType: string | null
  expiresIn: number | null
  cached: boolean
}> {
  let response: Response
  try {
    response = await fetch('/api/safe/authenticate', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({ profile }),
    })
  } catch {
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  if (!response.ok) {
    throw new SafeApiRequestError(await parseError(response))
  }
  const payload: unknown = await response.json()
  if (!isRecord(payload)) {
    throw new Error('The TrustPlatform backend returned an invalid SAFE authentication response.')
  }
  return {
    authenticated: payload.authenticated === true,
    tokenType: typeof payload.tokenType === 'string' ? payload.tokenType : null,
    expiresIn: typeof payload.expiresIn === 'number' ? payload.expiresIn : null,
    cached: payload.cached === true,
  }
}
