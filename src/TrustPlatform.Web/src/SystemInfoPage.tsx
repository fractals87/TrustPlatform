import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { getSystemInfo, SystemInfoRequestError, type SystemInfoResponse } from './api/systemInfoClient'
import RawJsonViewer from '@/components/RawJsonViewer'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import type { SystemInfoApiError } from './api/systemInfoClient'

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return 'Not provided'
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }

  return JSON.stringify(value) ?? 'Not provided'
}

function formatBuildTime(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return formatValue(value)
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return value
  }

  return `${date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZoneName: 'short',
  })} (${date.toISOString()})`
}

function SystemInfoPage() {
  const [requestNumber, setRequestNumber] = useState(0)
  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null)
  const [error, setError] = useState<SystemInfoApiError | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const controller = new AbortController()

    void getSystemInfo(controller.signal)
      .then(setSystemInfo)
      .catch((requestError: unknown) => {
        if (controller.signal.aborted) {
          return
        }

        setError(
          requestError instanceof SystemInfoRequestError
            ? requestError.systemInfoError
            : {
                title: 'System information unavailable',
                status: 0,
                message: 'The system information request could not be completed.',
              },
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      })

    return () => controller.abort()
  }, [requestNumber])

  const build = systemInfo?.build

  return (
    <section aria-labelledby="system-info-heading" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">System</p>
          <h1 id="system-info-heading">System Info</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Build metadata returned by the configured SIGN API.
          </p>
        </div>
        <Button
          disabled={isLoading}
          onClick={() => {
            setIsLoading(true)
            setError(null)
            setRequestNumber((number) => number + 1)
          }}
          variant="outline"
        >
          <RefreshCw aria-hidden="true" className="size-4" />
          {isLoading ? 'Loading…' : 'Refresh'}
        </Button>
      </div>

      {isLoading && !systemInfo && <p role="status">Loading system information…</p>}
      {isLoading && systemInfo && <p role="status">Refreshing system information…</p>}

      {error && (
        <div className="validation-server-error" role="alert">
          <h2>{error.title}</h2>
          <p>{error.message}</p>
          {error.status > 0 && <p>HTTP status: {error.status}</p>}
          {error.correlationId && <p>Correlation ID: {error.correlationId}</p>}
        </div>
      )}

      {systemInfo && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Build information</CardTitle>
              <CardDescription>
                Values shown here come directly from the SIGN API response.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {build ? (
                <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <BuildField label="Artifact" value={formatValue(build.artifact)} />
                  <BuildField label="Name" value={formatValue(build.name)} />
                  <BuildField label="Version" value={formatValue(build.version)} />
                  <BuildField label="Group" value={formatValue(build.group)} />
                  <BuildField label="Build time" value={formatBuildTime(build.time)} />
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Build metadata was not included in the provider response.
                </p>
              )}
            </CardContent>
          </Card>

          <RawJsonViewer
            className="space-y-3"
            id="system-info-raw-response"
            title="Raw SIGN API response"
            value={systemInfo.rawResponse}
          />
        </>
      )}
    </section>
  )
}

function BuildField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-foreground">{value}</dd>
    </div>
  )
}

export default SystemInfoPage
