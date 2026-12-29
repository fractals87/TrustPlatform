import { useCallback, useEffect, useState } from 'react'
import AppShell from '@/components/app-shell'
import DashboardPage from '@/DashboardPage'
import { getHealth } from './api/healthClient'
import { testSignApiAuthentication } from './api/signApiDiagnosticsClient'
import { testValidationApiAuthentication } from './api/validationApiDiagnosticsClient'
import { authenticateSafeApi } from './api/safeApiClient'
import {
  authenticateSignCloud,
  getSignCloudOperations,
  type SignCloudOperation,
} from './api/signCloudClient'
import SigningPage from './SigningPage'
import ValidationPage from './ValidationPage'
import CertificatesListPage from './CertificatesListPage'
import CertificateDetailsPage from './CertificateDetailsPage'
import CertificateChainPage from './CertificateChainPage'
import AuthenticatorsPage from './AuthenticatorsPage'
import SafeApiPage from './SafeApiPage'
import SignCloudOperationPage from './SignCloudOperationPage'
import SystemInfoPage from './SystemInfoPage'
import {
  getSafeOperationId,
  getSignCloudOperationId,
  type HealthState,
  type PageId,
} from '@/app/types'
import { getSafeApiOperations, type SafeApiOperation } from './api/safeApiClient'
import './App.css'

type SignApiAuthenticationState =
  | { status: 'idle' | 'loading' }
  | {
      status: 'success'
      tokenAcquired: boolean
      tokenType: 'Bearer'
      expiresIn: number
      cached: boolean
    }
  | { status: 'error'; message: string }

type ValidationApiAuthenticationState =
  | { status: 'idle' | 'loading' }
  | {
      status: 'success'
      tokenAcquired: boolean
      tokenType: 'Bearer'
      expiresIn: number
      scope: string
      cached: boolean
    }
  | { status: 'error'; message: string }

type SafeApiAuthenticationState =
  | { status: 'idle' | 'loading' }
  | {
      status: 'success'
      tokenType: 'Bearer'
      expiresIn: number
      cached: boolean
    }
  | { status: 'error'; message: string }

type SignCloudAuthenticationState =
  | { status: 'idle' | 'loading' }
  | {
      status: 'success'
      tokenType: 'Bearer'
      expiresIn: number
      cached: boolean
    }
  | { status: 'error'; message: string }

function App() {
  const [page, setPage] = useState<PageId>('home')
  const [health, setHealth] = useState<HealthState>({ status: 'loading' })
  const [authenticationService, setAuthenticationService] =
    useState<'SIGN API' | 'VALIDATION API'>('SIGN API')
  const [signApiAuthentication, setSignApiAuthentication] =
    useState<SignApiAuthenticationState>({ status: 'idle' })
  const [validationApiAuthentication, setValidationApiAuthentication] =
    useState<ValidationApiAuthenticationState>({ status: 'idle' })
  const [safeApiProfile, setSafeApiProfile] = useState<'MANAGER' | 'ENDUSER'>('MANAGER')
  const [safeApiAuthentication, setSafeApiAuthentication] =
    useState<SafeApiAuthenticationState>({ status: 'idle' })
  const [safeOperations, setSafeOperations] = useState<SafeApiOperation[]>([])
  const [signCloudOperations, setSignCloudOperations] =
    useState<SignCloudOperation[]>([])
  const [signCloudAuthentication, setSignCloudAuthentication] =
    useState<SignCloudAuthenticationState>({ status: 'idle' })

  const requestHealth = useCallback(async (signal?: AbortSignal) => {
    try {
      await getHealth(signal)
      return { status: 'success' } as const
    } catch (error) {
      if (signal?.aborted) {
        return null
      }

      return {
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'The backend health check could not be completed.',
      } as const
    }
  }, [])

  const checkHealth = useCallback(async () => {
    setHealth({ status: 'loading' })
    const result = await requestHealth()
    if (result) {
      setHealth(result)
    }
  }, [requestHealth])

  const testSignAuthentication = useCallback(async () => {
    setSignApiAuthentication({ status: 'loading' })

    try {
      const result = await testSignApiAuthentication()
      if (result.authenticated) {
        setSignApiAuthentication({
          status: 'success',
          tokenAcquired: result.tokenAcquired,
          tokenType: result.tokenType,
          expiresIn: result.expiresIn,
          cached: result.cached,
        })
      } else {
        setSignApiAuthentication({ status: 'error', message: result.error })
      }
    } catch (error) {
      setSignApiAuthentication({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'SIGN API authentication could not be tested.',
      })
    }
  }, [])

  const testValidationAuthentication = useCallback(async () => {
    setValidationApiAuthentication({ status: 'loading' })

    try {
      const result = await testValidationApiAuthentication()
      if (result.authenticated) {
        setValidationApiAuthentication({
          status: 'success',
          tokenAcquired: result.tokenAcquired,
          tokenType: result.tokenType,
          expiresIn: result.expiresIn,
          scope: result.scope,
          cached: result.cached,
        })
      } else {
        setValidationApiAuthentication({ status: 'error', message: result.error })
      }
    } catch (error) {
      setValidationApiAuthentication({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'VALIDATION API authentication could not be tested.',
      })
    }
  }, [])

  const testAuthentication = useCallback(async () => {
    if (authenticationService === 'SIGN API') {
      await testSignAuthentication()
      return
    }

    await testValidationAuthentication()
  }, [authenticationService, testSignAuthentication, testValidationAuthentication])

  const testSafeAuthentication = useCallback(async () => {
    setSafeApiAuthentication({ status: 'loading' })
    try {
      const result = await authenticateSafeApi(safeApiProfile)
      if (result.authenticated && result.tokenType === 'Bearer' && result.expiresIn !== null) {
        setSafeApiAuthentication({
          status: 'success',
          tokenType: result.tokenType,
          expiresIn: result.expiresIn,
          cached: result.cached,
        })
      } else {
        setSafeApiAuthentication({
          status: 'error',
          message: 'SAFE API authentication failed.',
        })
      }
    } catch (error) {
      setSafeApiAuthentication({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'SAFE API authentication could not be tested.',
      })
    }
  }, [safeApiProfile])

  useEffect(() => {
    const controller = new AbortController()
    void requestHealth(controller.signal).then((result) => {
      if (result) {
        setHealth(result)
      }
    })

    return () => controller.abort()
  }, [requestHealth])

  useEffect(() => {
    const controller = new AbortController()
    void getSafeApiOperations(controller.signal)
      .then(setSafeOperations)
      .catch(() => {
        if (!controller.signal.aborted) {
          setSafeOperations([])
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void getSignCloudOperations(controller.signal)
      .then(setSignCloudOperations)
      .catch(() => {
        if (!controller.signal.aborted) {
          setSignCloudOperations([])
        }
      })
    return () => controller.abort()
  }, [])

  const safeOperationId = getSafeOperationId(page)
  const safeOperation = safeOperations.find(
    (operation) => operation.id === safeOperationId,
  )
  const signCloudOperationId = getSignCloudOperationId(page)
  const signCloudOperation = signCloudOperations.find(
    (operation) => operation.id === signCloudOperationId,
  )

  const testSignCloudAuthentication = useCallback(async () => {
    setSignCloudAuthentication({ status: 'loading' })
    try {
      const result = await authenticateSignCloud()
      if (
        result.authenticated &&
        result.tokenType === 'Bearer' &&
        result.expiresIn !== null
      ) {
        setSignCloudAuthentication({
          status: 'success',
          tokenType: result.tokenType,
          expiresIn: result.expiresIn,
          cached: result.cached,
        })
      } else {
        setSignCloudAuthentication({
          status: 'error',
          message: 'InfoCert Sign Cloud authentication failed.',
        })
      }
    } catch (error) {
      setSignCloudAuthentication({
        status: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'InfoCert Sign Cloud authentication could not be tested.',
      })
    }
  }, [])

  return (
    <AppShell
      page={page}
      onNavigate={setPage}
      safeOperations={safeOperations}
      signCloudOperations={signCloudOperations}
    >
      {page === 'home' && (
        <DashboardPage
          health={health}
          onNavigate={setPage}
          onRetry={() => void checkHealth()}
        />
      )}
      {page === 'signing' && <SigningPage />}
      {page === 'validation' && <ValidationPage />}
      {page === 'certificates-list' && <CertificatesListPage />}
      {page === 'certificate-details' && <CertificateDetailsPage />}
      {page === 'certificate-chain' && <CertificateChainPage />}
      {page === 'authenticators' && <AuthenticatorsPage />}
      {safeOperation && (
        <SafeApiPage key={safeOperation.id} operation={safeOperation} />
      )}
      {signCloudOperation && (
        <SignCloudOperationPage
          key={signCloudOperation.id}
          operation={signCloudOperation}
        />
      )}
      {page === 'system-info' && <SystemInfoPage />}
      {page === 'diagnostics' && (
        <section aria-labelledby="diagnostics-heading">
          <p className="eyebrow">System status</p>
          <h1 id="diagnostics-heading">Diagnostics</h1>
          <p className="lead">
            Check connectivity to the TrustPlatform backend and SIGN API identity provider.
          </p>
          <HealthCard health={health} onRetry={() => void checkHealth()} />
          <section aria-labelledby="sign-auth-heading" className="health-card">
            <div className="health-card-heading">
              <div>
                <p className="eyebrow">Provider connectivity</p>
                <h2 id="sign-auth-heading">Authentication service</h2>
              </div>
            </div>
            <div className="diagnostic-controls">
              <label htmlFor="authentication-service">Authentication service</label>
              <select
                id="authentication-service"
                onChange={(event) => {
                  setAuthenticationService(event.target.value as 'SIGN API' | 'VALIDATION API')
                }}
                value={authenticationService}
              >
                <option value="SIGN API">SIGN API</option>
                <option value="VALIDATION API">VALIDATION API</option>
              </select>
            </div>
            <p className="placeholder-message">
              {authenticationService === 'SIGN API'
                ? 'Test the backend connection to the configured SIGN API identity provider.'
                : 'Test the backend connection to the configured VALIDATION API identity provider.'}
            </p>
            <button
              className="secondary-button"
              disabled={
                (authenticationService === 'SIGN API' && signApiAuthentication.status === 'loading') ||
                (authenticationService === 'VALIDATION API' && validationApiAuthentication.status === 'loading')
              }
              onClick={() => void testAuthentication()}
              type="button"
            >
              {(authenticationService === 'SIGN API' && signApiAuthentication.status === 'loading') ||
              (authenticationService === 'VALIDATION API' && validationApiAuthentication.status === 'loading')
                ? 'Authenticating...'
                : 'Test authentication'}
            </button>
            {authenticationService === 'SIGN API' && signApiAuthentication.status === 'loading' && (
              <p role="status">Authenticating...</p>
            )}
            {authenticationService === 'VALIDATION API' && validationApiAuthentication.status === 'loading' && (
              <p role="status">Authenticating...</p>
            )}
            {authenticationService === 'SIGN API' && signApiAuthentication.status === 'success' && (
              <dl
                aria-label="SIGN API authentication result"
                className="sign-auth-result sign-auth-success"
                role="status"
              >
                <div><dt>Authentication:</dt><dd>SUCCESS</dd></div>
                <div><dt>Token acquired:</dt><dd>{signApiAuthentication.tokenAcquired ? 'YES' : 'NO'}</dd></div>
                <div><dt>Token type:</dt><dd>{signApiAuthentication.tokenType}</dd></div>
                <div><dt>Expires in:</dt><dd>{signApiAuthentication.expiresIn} seconds</dd></div>
                <div><dt>Cached:</dt><dd>{signApiAuthentication.cached ? 'YES' : 'NO'}</dd></div>
              </dl>
            )}
            {authenticationService === 'VALIDATION API' && validationApiAuthentication.status === 'success' && (
              <dl
                aria-label="VALIDATION API authentication result"
                className="sign-auth-result sign-auth-success"
                role="status"
              >
                <div><dt>Authentication:</dt><dd>SUCCESS</dd></div>
                <div><dt>Token acquired:</dt><dd>{validationApiAuthentication.tokenAcquired ? 'YES' : 'NO'}</dd></div>
                <div><dt>Token type:</dt><dd>{validationApiAuthentication.tokenType}</dd></div>
                <div><dt>Expires in:</dt><dd>{validationApiAuthentication.expiresIn} seconds</dd></div>
                <div><dt>Scope:</dt><dd>{validationApiAuthentication.scope}</dd></div>
                <div><dt>Cached:</dt><dd>{validationApiAuthentication.cached ? 'YES' : 'NO'}</dd></div>
              </dl>
            )}
            {authenticationService === 'SIGN API' && signApiAuthentication.status === 'error' && (
              <div className="sign-auth-result sign-auth-error" role="alert">
                <p>Authentication: FAILED</p>
                <p>{signApiAuthentication.message}</p>
              </div>
            )}
            {authenticationService === 'VALIDATION API' && validationApiAuthentication.status === 'error' && (
              <div className="sign-auth-result sign-auth-error" role="alert">
                <p>Authentication: FAILED</p>
                <p>{validationApiAuthentication.message}</p>
              </div>
            )}
          </section>
          <section aria-labelledby="safe-auth-heading" className="health-card">
            <div className="health-card-heading">
              <div>
                <p className="eyebrow">SAFE connectivity</p>
                <h2 id="safe-auth-heading">SAFE authentication</h2>
              </div>
            </div>
            <div className="diagnostic-controls">
              <label htmlFor="safe-auth-profile">SAFE profile</label>
              <select
                id="safe-auth-profile"
                onChange={(event) =>
                  setSafeApiProfile(event.target.value as 'MANAGER' | 'ENDUSER')
                }
                value={safeApiProfile}
              >
                <option value="MANAGER">MANAGER</option>
                <option value="ENDUSER">ENDUSER</option>
                <option disabled value="AUDITOR">AUDITOR — credentials unavailable</option>
                <option disabled value="BACKOFFICE">BACKOFFICE — credentials unavailable</option>
              </select>
            </div>
            <button
              className="secondary-button"
              disabled={safeApiAuthentication.status === 'loading'}
              onClick={() => void testSafeAuthentication()}
              type="button"
            >
              {safeApiAuthentication.status === 'loading'
                ? 'Authenticating SAFE…'
                : 'Test SAFE authentication'}
            </button>
            {safeApiAuthentication.status === 'loading' && (
              <p role="status">Authenticating SAFE…</p>
            )}
            {safeApiAuthentication.status === 'success' && (
              <dl
                aria-label="SAFE API authentication result"
                className="sign-auth-result sign-auth-success"
                role="status"
              >
                <div><dt>Authentication:</dt><dd>SUCCESS</dd></div>
                <div><dt>Profile:</dt><dd>{safeApiProfile}</dd></div>
                <div><dt>Token type:</dt><dd>{safeApiAuthentication.tokenType}</dd></div>
                <div><dt>Expires in:</dt><dd>{safeApiAuthentication.expiresIn} seconds</dd></div>
                <div><dt>Cached:</dt><dd>{safeApiAuthentication.cached ? 'YES' : 'NO'}</dd></div>
              </dl>
            )}
            {safeApiAuthentication.status === 'error' && (
              <div className="sign-auth-result sign-auth-error" role="alert">
                <p>Authentication: FAILED</p>
                <p>{safeApiAuthentication.message}</p>
              </div>
            )}
          </section>
          <section aria-labelledby="sign-cloud-auth-heading" className="health-card">
            <div className="health-card-heading">
              <div>
                <p className="eyebrow">InfoCert Sign Cloud</p>
                <h2 id="sign-cloud-auth-heading">Sign Cloud authentication</h2>
              </div>
            </div>
            <p className="placeholder-message">
              Test the configured InfoCert Sign Cloud OAuth2 authentication.
            </p>
            <button
              className="secondary-button"
              disabled={signCloudAuthentication.status === 'loading'}
              onClick={() => void testSignCloudAuthentication()}
              type="button"
            >
              {signCloudAuthentication.status === 'loading'
                ? 'Authenticating Sign Cloud…'
                : 'Test Sign Cloud authentication'}
            </button>
            {signCloudAuthentication.status === 'loading' && (
              <p role="status">Authenticating Sign Cloud…</p>
            )}
            {signCloudAuthentication.status === 'success' && (
              <dl
                aria-label="InfoCert Sign Cloud authentication result"
                className="sign-auth-result sign-auth-success"
                role="status"
              >
                <div><dt>Authentication:</dt><dd>SUCCESS</dd></div>
                <div><dt>Token type:</dt><dd>{signCloudAuthentication.tokenType}</dd></div>
                <div><dt>Expires in:</dt><dd>{signCloudAuthentication.expiresIn} seconds</dd></div>
                <div><dt>Cached:</dt><dd>{signCloudAuthentication.cached ? 'YES' : 'NO'}</dd></div>
              </dl>
            )}
            {signCloudAuthentication.status === 'error' && (
              <div className="sign-auth-result sign-auth-error" role="alert">
                <p>Authentication: FAILED</p>
                <p>{signCloudAuthentication.message}</p>
              </div>
            )}
          </section>
        </section>
      )}
    </AppShell>
  )
}

function HealthCard({
  health,
  onRetry,
}: {
  health: HealthState
  onRetry: () => void
}) {
  return (
    <section aria-labelledby="health-heading" className="health-card">
      <div className="health-card-heading">
        <div>
          <p className="eyebrow">Backend</p>
          <h2 id="health-heading">API health</h2>
        </div>
        {health.status === 'success' && (
          <span className="health-indicator" aria-label="Healthy">
            Healthy
          </span>
        )}
      </div>

      {health.status === 'loading' && (
        <p role="status">Checking backend health…</p>
      )}

      {health.status === 'success' && (
        <p role="status">The backend is available.</p>
      )}

      {health.status === 'error' && (
        <div className="health-error" role="alert">
          <p>{health.message}</p>
          <button className="secondary-button" onClick={onRetry} type="button">
            Retry health check
          </button>
        </div>
      )}
    </section>
  )
}

export default App
