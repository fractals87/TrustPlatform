import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Download, Play } from 'lucide-react'
import {
  executeSafeApiOperation,
  SafeApiRequestError,
  uploadSafeApiOperation,
  type SafeApiApiError,
  type SafeApiOperation,
  type SafeApiResult,
} from './api/safeApiClient'
import RawJsonViewer from '@/components/RawJsonViewer'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function initializeValues(
  parameters: SafeApiOperation['pathParameters'],
): Record<string, string> {
  return Object.fromEntries(
    parameters.map((parameter) => [parameter.name, parameter.defaultValue ?? '']),
  )
}

export default function SafeApiPage({
  operation,
}: {
  operation: SafeApiOperation
}) {
  const [pathValues, setPathValues] = useState<Record<string, string>>(
    () => initializeValues(operation.pathParameters),
  )
  const [queryValues, setQueryValues] = useState<Record<string, string>>(
    () => initializeValues(operation.queryParameters),
  )
  const [bodyText, setBodyText] = useState(operation.bodyTemplate ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [isExecuting, setIsExecuting] = useState(false)
  const [error, setError] = useState<SafeApiApiError | null>(null)
  const [result, setResult] = useState<SafeApiResult | null>(null)

  const downloadUrl = useMemo(
    () => result?.blob ? URL.createObjectURL(result.blob) : null,
    [result],
  )
  useEffect(() => {
    return () => {
      if (downloadUrl) {
        URL.revokeObjectURL(downloadUrl)
      }
    }
  }, [downloadUrl])

  const execute = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isExecuting) {
      return
    }

    setIsExecuting(true)
    setError(null)
    setResult(null)

    try {
      if (operation.isUpload) {
        if (!file) {
          throw new Error('Select a file for this SAFE API operation.')
        }
        const response = await uploadSafeApiOperation(operation.id, {
          company: pathValues.company ?? '',
          documentClass: pathValues.documentClass ?? '',
          producer: queryValues.producer ?? '',
          submitter: queryValues.submitter ?? '',
          title: queryValues.title ?? '',
          mimeType: queryValues.mimeType ?? 'application/pdf',
          attributes: bodyText,
          externalReferenceId: queryValues.externalReferenceId ?? '',
        }, file)
        setResult(response)
        return
      }

      let body: unknown = null
      if (operation.bodyTemplate !== null) {
        try {
          body = JSON.parse(bodyText)
        } catch {
          throw new Error('The request body must be valid JSON.')
        }
      }
      setResult(await executeSafeApiOperation(
        operation.id,
        pathValues,
        queryValues,
        body,
        operation.isBinary,
      ))
    } catch (requestError: unknown) {
      setError(
        requestError instanceof SafeApiRequestError
          ? requestError.safeApiError
          : {
              title: 'SAFE API unavailable',
              status: 0,
              message:
                requestError instanceof Error
                  ? requestError.message
                  : 'The SAFE API request could not be completed.',
            },
      )
    } finally {
      setIsExecuting(false)
    }
  }

  return (
    <section aria-labelledby="safe-api-heading" className="space-y-6">
      <div>
        <p className="eyebrow">SAFE</p>
        <h1 id="safe-api-heading">{operation.label}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Execute the SAFE LTA operations configured for the selected profile.
        </p>
      </div>

      <Card>
          <CardHeader>
            <CardTitle>Operation request</CardTitle>
            <CardDescription>
              Requests are allowlisted and sent through the TrustPlatform backend.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="signing-form" onSubmit={(event) => void execute(event)}>
                  <p className="text-sm text-muted-foreground">
                    {operation.profile} · {operation.service} · {operation.method}
                  </p>
                  {operation.pathParameters.map((parameter) => (
                    <div className="form-field" key={parameter.name}>
                      <label htmlFor={`safe-path-${parameter.name}`}>{parameter.name}</label>
                      <input
                        id={`safe-path-${parameter.name}`}
                        onChange={(event) =>
                          setPathValues((values) => ({
                            ...values,
                            [parameter.name]: event.target.value,
                          }))
                        }
                        required={parameter.required}
                        value={pathValues[parameter.name] ?? ''}
                      />
                    </div>
                  ))}
                  {operation.queryParameters.map((parameter) => (
                    <div className="form-field" key={parameter.name}>
                      <label htmlFor={`safe-query-${parameter.name}`}>{parameter.name}</label>
                      <input
                        id={`safe-query-${parameter.name}`}
                        onChange={(event) =>
                          setQueryValues((values) => ({
                            ...values,
                            [parameter.name]: event.target.value,
                          }))
                        }
                        required={parameter.required}
                        value={queryValues[parameter.name] ?? ''}
                      />
                    </div>
                  ))}
                  {operation.bodyTemplate !== null && (
                    <div className="form-field">
                      <label htmlFor="safe-body">Request body (JSON)</label>
                      <textarea
                        id="safe-body"
                        onChange={(event) => setBodyText(event.target.value)}
                        rows={10}
                        value={bodyText}
                      />
                    </div>
                  )}
                  {operation.isUpload && (
                    <div className="form-field">
                      <label htmlFor="safe-file">File</label>
                      <input
                        accept="application/pdf,application/xml,text/xml"
                        id="safe-file"
                        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                        required
                        type="file"
                      />
                    </div>
                  )}
                  <Button disabled={isExecuting} type="submit">
                    <Play aria-hidden="true" className="size-4" />
                    {isExecuting ? 'Executing…' : 'Execute operation'}
                  </Button>
            </form>
          </CardContent>
      </Card>

      {error && (
        <div className="validation-server-error" role="alert">
          <h2>{error.title}</h2>
          <p>{error.message}</p>
          {error.status > 0 && <p>HTTP status: {error.status}</p>}
          {error.correlationId && <p>Correlation ID: {error.correlationId}</p>}
        </div>
      )}

      {result?.blob && downloadUrl && (
        <Card>
          <CardHeader>
            <CardTitle>Download response</CardTitle>
            <CardDescription>The SAFE API returned a binary response.</CardDescription>
          </CardHeader>
          <CardContent>
            <a
              className="primary-button download-button"
              download={result.fileName ?? 'safe-response'}
              href={downloadUrl}
            >
              <Download aria-hidden="true" className="size-4" />
              Download SAFE response
            </a>
          </CardContent>
        </Card>
      )}

      {result && result.rawResponse !== undefined && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>SAFE response</CardTitle>
              <CardDescription>Human-readable response returned by the selected operation.</CardDescription>
            </CardHeader>
            <CardContent>
              <JsonResponse value={result.result} />
            </CardContent>
          </Card>
          <RawJsonViewer
            className="space-y-3"
            id="safe-api-raw-response"
            title="Raw SAFE response"
            value={result.rawResponse}
          />
        </>
      )}
    </section>
  )
}

function JsonResponse({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <p className="text-sm text-muted-foreground">No records returned.</p>
    }
    const columns = Array.from(
      new Set(value.flatMap((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? Object.keys(item)
          : [],
      )),
    )
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>{columns.map((column) => <th className="p-2" key={column}>{column}</th>)}</tr>
          </thead>
          <tbody>
            {value.map((item, index) => (
              <tr key={index}>
                {columns.map((column) => (
                  <td className="p-2" key={column}>
                    {formatCell(item && typeof item === 'object' ? (item as Record<string, unknown>)[column] : item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  if (value && typeof value === 'object') {
    return (
      <dl className="summary-list">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{formatCell(item)}</dd>
          </div>
        ))}
      </dl>
    )
  }
  return <p>{String(value ?? '—')}</p>
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '—'
  }
  if (typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value)
}
