import { useEffect, useRef, useState, type FormEvent } from 'react'
import { RadioTower } from 'lucide-react'
import {
  getAuthenticators,
  AuthenticatorsRequestError,
  type AuthenticatorsApiError,
  type AuthenticatorsResponse,
} from './api/authenticatorsClient'
import { getCertificateQueryDefaults } from './api/certificateClient'
import RawJsonViewer from '@/components/RawJsonViewer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function AuthenticatorsPage() {
  const submitting = useRef(false)
  const [xSignerId, setXSignerId] = useState('')
  const [defaultsLoading, setDefaultsLoading] = useState(true)
  const [defaultsError, setDefaultsError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<AuthenticatorsApiError | null>(null)
  const [result, setResult] = useState<AuthenticatorsResponse | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void getCertificateQueryDefaults(controller.signal)
      .then((defaults) => setXSignerId(defaults.xSignerId))
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setDefaultsError(
            loadError instanceof Error
              ? loadError.message
              : 'The X-Signer-Id default could not be loaded.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDefaultsLoading(false)
        }
      })

    return () => controller.abort()
  }, [])

  const retrieveAuthenticators = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const signerId = xSignerId.trim()
    if (!signerId || submitting.current) {
      return
    }

    submitting.current = true
    setIsLoading(true)
    setError(null)
    setResult(null)

    try {
      const response = await getAuthenticators(signerId)
      setResult(response)
    } catch (requestError: unknown) {
      setError(
        requestError instanceof AuthenticatorsRequestError
          ? requestError.authenticatorsError
          : {
              title: 'Authenticators unavailable',
              status: 0,
              message:
                requestError instanceof Error
                  ? requestError.message
                  : 'The authenticators request could not be completed.',
            },
      )
    } finally {
      setIsLoading(false)
      submitting.current = false
    }
  }

  return (
    <section aria-labelledby="authenticators-heading" className="space-y-6">
      <div>
        <p className="eyebrow">SIGN operations</p>
        <h1 id="authenticators-heading">Authenticators</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Retrieve the authenticators available for a signer.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Signer request</CardTitle>
          <CardDescription>
            The request is sent explicitly to the configured TrustPlatform backend.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="signing-form" onSubmit={(event) => void retrieveAuthenticators(event)}>
            <div className="form-field">
              <label htmlFor="authenticators-x-signer-id">X-Signer-Id</label>
              <input
                autoComplete="off"
                disabled={defaultsLoading}
                id="authenticators-x-signer-id"
                maxLength={256}
                onChange={(event) => setXSignerId(event.target.value)}
                required
                value={xSignerId}
              />
            </div>

            {defaultsLoading && <p role="status">Loading X-Signer-Id default…</p>}
            {defaultsError && (
              <p className="field-error" role="alert">
                {defaultsError} Enter the X-Signer-Id manually.
              </p>
            )}

            <Button
              disabled={defaultsLoading || isLoading || xSignerId.trim() === ''}
              type="submit"
            >
              <RadioTower aria-hidden="true" className="size-4" />
              {isLoading ? 'Getting authenticators…' : 'Get authenticators'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading && <p role="status">Loading authenticators…</p>}

      {error && (
        <div className="validation-server-error" role="alert">
          <h2>{error.title}</h2>
          <p>{error.message}</p>
          {error.status > 0 && <p>HTTP status: {error.status}</p>}
          {error.correlationId && <p>Correlation ID: {error.correlationId}</p>}
        </div>
      )}

      {result && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Available authenticators</CardTitle>
              <CardDescription>
                Values returned by the SIGN API for the requested signer.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {result.authenticators.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No authenticators available for this signer.
                </p>
              ) : (
                <div className="grid gap-3">
                  {result.authenticators.map((authenticator, index) => (
                    <article
                      className="grid min-w-0 gap-2 rounded-lg border border-border p-4"
                      key={`${authenticator.id ?? 'authenticator'}-${index}`}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <strong>Authenticator</strong>
                        {authenticator.authType && (
                          <Badge variant="secondary">{authenticator.authType}</Badge>
                        )}
                      </div>
                      <dl className="summary-list">
                        <div>
                          <dt>ID</dt>
                          <dd>{authenticator.id ?? '—'}</dd>
                        </div>
                        <div>
                          <dt>Authentication type</dt>
                          <dd>{authenticator.authType ?? '—'}</dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <RawJsonViewer
            className="space-y-3"
            id="authenticators-raw-response"
            title="Raw authenticators response"
            value={result.rawResponse}
          />
        </>
      )}
    </section>
  )
}
