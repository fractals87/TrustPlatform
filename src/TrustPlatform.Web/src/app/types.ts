export type PageId =
  | 'home'
  | 'signing'
  | 'validation'
  | 'certificates-list'
  | 'certificate-details'
  | 'certificate-chain'
  | 'authenticators'
  | 'system-info'
  | 'diagnostics'
  | `safe:${string}`
  | `sign-cloud:${string}`

export function toSafeOperationPageId(operationId: string): PageId {
  return `safe:${operationId}`
}

export function getSafeOperationId(page: PageId): string | null {
  return page.startsWith('safe:') ? page.slice('safe:'.length) : null
}

export function toSignCloudOperationPageId(operationId: string): PageId {
  return `sign-cloud:${operationId}`
}

export function getSignCloudOperationId(page: PageId): string | null {
  return page.startsWith('sign-cloud:')
    ? page.slice('sign-cloud:'.length)
    : null
}

export type HealthState =
  | { status: 'loading' }
  | { status: 'success' }
  | { status: 'error'; message: string }
