export type SignCloudParameter = {
  name: string
  defaultValue: string | null
  required: boolean
}

export type SignCloudOperation = {
  id: string
  label: string
  area: string
  method: string
  pathParameters: string[]
  queryParameters: SignCloudParameter[]
  bodyTemplate: string | null
  bodyParameters: string[]
  fileFields: string[]
}

export type SignCloudDefaults = Record<string, string>

export type SignCloudResult = {
  result?: unknown
  rawResponse?: unknown
  blob?: Blob
  fileName?: string
}

export type SignCloudApiError = {
  title: string
  status: number
  message: string
  correlationId?: string
}

export class SignCloudRequestError extends Error {
  readonly signCloudError: SignCloudApiError

  constructor(signCloudError: SignCloudApiError) {
    super(signCloudError.message)
    this.signCloudError = signCloudError
    this.name = 'SignCloudRequestError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function parseError(response: Response): Promise<SignCloudApiError> {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    payload = {}
  }
  const error = isRecord(payload) ? payload : {}
  return {
    title: typeof error.title === 'string' ? error.title : 'InfoCert Sign Cloud unavailable',
    status: typeof error.status === 'number' ? error.status : response.status,
    message:
      typeof error.message === 'string'
        ? error.message
        : 'The InfoCert Sign Cloud request could not be completed.',
    ...(typeof error.correlationId === 'string' ? { correlationId: error.correlationId } : {}),
  }
}

export async function getSignCloudOperations(
  signal?: AbortSignal,
): Promise<SignCloudOperation[]> {
  let response: Response
  try {
    response = await fetch('/api/sign-cloud/operations', {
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
    throw new SignCloudRequestError(await parseError(response))
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The TrustPlatform backend returned an invalid Sign Cloud operation list.')
  }
  if (!Array.isArray(payload)) {
    throw new Error('The TrustPlatform backend returned an invalid Sign Cloud operation list.')
  }

  return payload.filter(isRecord).map((operation) => ({
    id: typeof operation.id === 'string' ? operation.id : '',
    label: typeof operation.label === 'string' ? operation.label : '',
    area: typeof operation.area === 'string' ? operation.area : '',
    method: typeof operation.method === 'string' ? operation.method : '',
    pathParameters: Array.isArray(operation.pathParameters)
      ? operation.pathParameters.filter((item): item is string => typeof item === 'string')
      : [],
    queryParameters: Array.isArray(operation.queryParameters)
      ? operation.queryParameters.filter(isRecord).map((parameter) => ({
          name: typeof parameter.name === 'string' ? parameter.name : '',
          defaultValue:
            typeof parameter.defaultValue === 'string'
              ? decodeQueryValue(parameter.defaultValue)
              : null,
          required: parameter.required === true,
        }))
      : [],
    bodyTemplate:
      typeof operation.bodyTemplate === 'string' ? operation.bodyTemplate : null,
    bodyParameters: Array.isArray(operation.bodyParameters)
      ? operation.bodyParameters.filter((item): item is string => typeof item === 'string')
      : [],
    fileFields: Array.isArray(operation.fileFields)
      ? operation.fileFields.filter((item): item is string => typeof item === 'string')
      : [],
  }))
}

function decodeQueryValue(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export async function getSignCloudDefaults(
  signal?: AbortSignal,
): Promise<SignCloudDefaults> {
  let response: Response
  try {
    response = await fetch('/api/sign-cloud/defaults', {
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
    throw new SignCloudRequestError(await parseError(response))
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The TrustPlatform backend returned invalid Sign Cloud defaults.')
  }
  if (!isRecord(payload)) {
    throw new Error('The TrustPlatform backend returned invalid Sign Cloud defaults.')
  }

  return Object.fromEntries(
    Object.entries(payload).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  )
}

export async function executeSignCloudOperation(
  operationId: string,
  pathParameters: Record<string, string>,
  queryParameters: Record<string, string>,
  body: unknown,
): Promise<SignCloudResult> {
  let response: Response
  try {
    response = await fetch(`/api/sign-cloud/operations/${encodeURIComponent(operationId)}`, {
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
    throw new SignCloudRequestError(await parseError(response))
  }
  if (!response.headers.get('Content-Type')?.includes('json')) {
    const disposition = response.headers.get('Content-Disposition')
    return {
      blob: await response.blob(),
      fileName: disposition?.match(/filename="?([^";]+)"?/i)?.[1] ?? 'sign-cloud-response',
    }
  }

  const payload: unknown = await response.json()
  if (!isRecord(payload) || !('result' in payload) || !('rawResponse' in payload)) {
    throw new Error('The TrustPlatform backend returned an invalid Sign Cloud response.')
  }
  return {
    result: payload.result,
    rawResponse: payload.rawResponse,
  }
}

export async function uploadSignCloudOperation(
  operationId: string,
  pathParameters: Record<string, string>,
  queryParameters: Record<string, string>,
  body: string,
  files: Record<string, File>,
): Promise<SignCloudResult> {
  const formData = new FormData()
  formData.append('pathParameters', JSON.stringify(pathParameters))
  formData.append('queryParameters', JSON.stringify(queryParameters))
  formData.append('body', body)
  Object.entries(files).forEach(([fieldName, file]) =>
    formData.append(fieldName, file),
  )

  let response: Response
  try {
    response = await fetch(
      `/api/sign-cloud/operations/${encodeURIComponent(operationId)}/upload`,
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
    throw new SignCloudRequestError(await parseError(response))
  }
  const payload: unknown = await response.json()
  if (!isRecord(payload) || !('result' in payload) || !('rawResponse' in payload)) {
    throw new Error('The TrustPlatform backend returned an invalid Sign Cloud response.')
  }
  return {
    result: payload.result,
    rawResponse: payload.rawResponse,
  }
}

export async function authenticateSignCloud(): Promise<{
  authenticated: boolean
  tokenType: string | null
  expiresIn: number | null
  cached: boolean
}> {
  let response: Response
  try {
    response = await fetch('/api/sign-cloud/authenticate', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  if (!response.ok) {
    throw new SignCloudRequestError(await parseError(response))
  }
  const payload: unknown = await response.json()
  if (!isRecord(payload)) {
    throw new Error('The TrustPlatform backend returned an invalid Sign Cloud authentication response.')
  }
  return {
    authenticated: payload.authenticated === true,
    tokenType: typeof payload.tokenType === 'string' ? payload.tokenType : null,
    expiresIn: typeof payload.expiresIn === 'number' ? payload.expiresIn : null,
    cached: payload.cached === true,
  }
}
