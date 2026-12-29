export interface SystemInfoBuildInfo extends Record<string, unknown> {
  artifact?: unknown
  name?: unknown
  time?: unknown
  version?: unknown
  group?: unknown
}

export interface SystemInfoResponse {
  build: SystemInfoBuildInfo | null
  rawResponse: Record<string, unknown>
}

export interface SystemInfoApiError {
  title: string
  status: number
  message: string
  correlationId?: string
}

export class SystemInfoRequestError extends Error {
  readonly systemInfoError: SystemInfoApiError

  constructor(systemInfoError: SystemInfoApiError) {
    super(systemInfoError.message)
    this.systemInfoError = systemInfoError
    this.name = 'SystemInfoRequestError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function getSystemInfo(signal?: AbortSignal): Promise<SystemInfoResponse> {
  let response: Response

  try {
    response = await fetch('/api/system/info', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      signal,
    })
  } catch {
    if (signal?.aborted) {
      throw new Error('System information request was cancelled.')
    }

    throw new Error('Unable to connect to the TrustPlatform backend.')
  }

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('The TrustPlatform backend returned an invalid system information response.')
  }

  if (!response.ok) {
    const error = isRecord(payload) ? payload : {}
    throw new SystemInfoRequestError({
      title: typeof error.title === 'string' ? error.title : 'System information unavailable',
      status: typeof error.status === 'number' ? error.status : response.status,
      message:
        typeof error.message === 'string'
          ? error.message
          : 'The system information request could not be completed.',
      ...(typeof error.correlationId === 'string' ? { correlationId: error.correlationId } : {}),
    })
  }

  if (!isRecord(payload) || !isRecord(payload.rawResponse)) {
    throw new Error('The TrustPlatform backend returned an invalid system information response.')
  }

  const build = payload.build
  if (build !== null && build !== undefined && !isRecord(build)) {
    throw new Error('The TrustPlatform backend returned an invalid system information response.')
  }

  return {
    build: build === null || build === undefined ? null : build,
    rawResponse: payload.rawResponse,
  }
}
