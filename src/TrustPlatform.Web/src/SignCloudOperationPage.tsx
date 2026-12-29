import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Download, Play } from 'lucide-react'
import {
  executeSignCloudOperation,
  getSignCloudDefaults,
  SignCloudRequestError,
  uploadSignCloudOperation,
  type SignCloudApiError,
  type SignCloudOperation,
  type SignCloudResult,
} from './api/signCloudClient'
import RawJsonViewer from '@/components/RawJsonViewer'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function resolveTemplate(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{([^}]+)\}\}/g, (_, name: string) =>
    values[name] ?? '',
  )
}

function escapeJsonString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export default function SignCloudOperationPage({
  operation,
}: {
  operation: SignCloudOperation
}) {
  const [defaultsLoading, setDefaultsLoading] = useState(true)
  const [bodyValues, setBodyValues] = useState<Record<string, string>>({})
  const [pathValues, setPathValues] = useState<Record<string, string>>({})
  const [queryValues, setQueryValues] = useState<Record<string, string>>({})
  const [bodyText, setBodyText] = useState(operation.bodyTemplate ?? '')
  const [files, setFiles] = useState<Record<string, File>>({})
  const [isExecuting, setIsExecuting] = useState(false)
  const [error, setError] = useState<SignCloudApiError | null>(null)
  const [result, setResult] = useState<SignCloudResult | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void getSignCloudDefaults(controller.signal)
      .then((defaults) => {
        const values = { ...defaults }
        if (operation.area === 'insertEnvelop' || !values.EnvelopeID) {
          values.EnvelopeID =
            globalThis.crypto?.randomUUID?.() ??
            `envelope-${Date.now()}`
        }
        setBodyValues(values)
        setPathValues(
          Object.fromEntries(
            operation.pathParameters.map((name) => [name, values[name] ?? '']),
          ),
        )
        setQueryValues(
          Object.fromEntries(
            operation.queryParameters.map((parameter) => [
              parameter.name,
              resolveTemplate(parameter.defaultValue ?? '', values),
            ]),
          ),
        )
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError({
            title: 'InfoCert Sign Cloud unavailable',
            status: 0,
            message:
              loadError instanceof Error
                ? loadError.message
                : 'Sign Cloud defaults could not be loaded.',
          })
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDefaultsLoading(false)
        }
      })
    return () => controller.abort()
  }, [operation])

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
      const resolvedBodyText = operation.bodyTemplate === null
        ? ''
        : Object.entries(bodyValues).reduce(
            (template, [name, value]) =>
              template.replaceAll(
                `{{${name}}}`,
                escapeJsonString(value),
              ),
            bodyText,
          )

      const resolvedPathParameters = Object.fromEntries(
        operation.pathParameters.map((name) => [
          name,
          resolveTemplate(pathValues[name] ?? '', bodyValues),
        ]),
      )
      const resolvedQueryParameters = Object.fromEntries(
        operation.queryParameters.map((parameter) => [
          parameter.name,
          resolveTemplate(queryValues[parameter.name] ?? '', bodyValues),
        ]),
      )

      if (operation.fileFields.length > 0) {
        const resolvedFiles: Record<string, File> = {}
        for (const fileField of operation.fileFields) {
          const fieldName = resolveTemplate(fileField, bodyValues)
          const file = files[fileField]
          if (!file) {
            throw new Error(`Select a file for ${fieldName}.`)
          }
          resolvedFiles[fieldName] = file
        }
        setResult(await uploadSignCloudOperation(
          operation.id,
          resolvedPathParameters,
          resolvedQueryParameters,
          resolvedBodyText,
          resolvedFiles,
        ))
        return
      }

      let body: unknown = null
      if (operation.bodyTemplate !== null) {
        try {
          body = JSON.parse(resolvedBodyText)
        } catch {
          throw new Error('The request body must be valid JSON.')
        }
      }
      setResult(await executeSignCloudOperation(
        operation.id,
        resolvedPathParameters,
        resolvedQueryParameters,
        body,
      ))
    } catch (requestError: unknown) {
      setError(
        requestError instanceof SignCloudRequestError
          ? requestError.signCloudError
          : {
              title: 'InfoCert Sign Cloud unavailable',
              status: 0,
              message:
                requestError instanceof Error
                  ? requestError.message
                  : 'The Sign Cloud request could not be completed.',
            },
      )
    } finally {
      setIsExecuting(false)
    }
  }

  return (
    <section aria-labelledby="sign-cloud-operation-heading" className="space-y-6">
      <div>
        <p className="eyebrow">InfoCert Sign Cloud</p>
        <h1 id="sign-cloud-operation-heading">{operation.label}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {operation.area} · {operation.method}
        </p>
      </div>

      {defaultsLoading && <p role="status">Loading Sign Cloud defaults…</p>}

      <Card>
        <CardHeader>
          <CardTitle>Operation request</CardTitle>
          <CardDescription>
            Request fields come from the attached InfoCert Sign Cloud collection.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="signing-form" onSubmit={(event) => void execute(event)}>
            {operation.pathParameters.map((name) => (
              <div className="form-field" key={name}>
                <label htmlFor={`sign-cloud-path-${name}`}>{name}</label>
                <input
                  id={`sign-cloud-path-${name}`}
                  onChange={(event) =>
                    setPathValues((values) => ({
                      ...values,
                      [name]: event.target.value,
                    }))
                  }
                  required
                  value={pathValues[name] ?? ''}
                />
              </div>
            ))}

            {operation.queryParameters.map((parameter) => (
              <div className="form-field" key={parameter.name}>
                <label htmlFor={`sign-cloud-query-${parameter.name}`}>
                  {parameter.name}
                </label>
                <input
                  id={`sign-cloud-query-${parameter.name}`}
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

            {operation.bodyParameters.map((name) => (
              <div className="form-field" key={name}>
                <label htmlFor={`sign-cloud-body-${name}`}>{name}</label>
                <input
                  id={`sign-cloud-body-${name}`}
                  onChange={(event) =>
                    setBodyValues((values) => ({
                      ...values,
                      [name]: event.target.value,
                    }))
                  }
                  required
                  value={bodyValues[name] ?? ''}
                />
              </div>
            ))}

            {operation.bodyTemplate !== null && (
              <div className="form-field">
                <label htmlFor="sign-cloud-body">Request body (JSON)</label>
                <textarea
                  id="sign-cloud-body"
                  onChange={(event) => setBodyText(event.target.value)}
                  rows={14}
                  value={bodyText}
                />
              </div>
            )}

            {operation.fileFields.map((fileField) => (
              <div className="form-field" key={fileField}>
                <label htmlFor={`sign-cloud-file-${fileField}`}>
                  {resolveTemplate(fileField, bodyValues)}
                </label>
                <input
                  accept="application/pdf"
                  id={`sign-cloud-file-${fileField}`}
                  onChange={(event) =>
                    setFiles((current) => ({
                      ...current,
                      [fileField]: event.target.files?.[0] as File,
                    }))
                  }
                  required
                  type="file"
                />
              </div>
            ))}

            <Button disabled={defaultsLoading || isExecuting} type="submit">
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
          </CardHeader>
          <CardContent>
            <a
              className="primary-button download-button"
              download={result.fileName ?? 'sign-cloud-response'}
              href={downloadUrl}
            >
              <Download aria-hidden="true" className="size-4" />
              Download Sign Cloud response
            </a>
          </CardContent>
        </Card>
      )}

      {result && result.rawResponse !== undefined && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Sign Cloud response</CardTitle>
            </CardHeader>
            <CardContent>
              <JsonResponse value={result.result} />
            </CardContent>
          </Card>
          <RawJsonViewer
            className="space-y-3"
            id="sign-cloud-raw-response"
            title="Raw Sign Cloud response"
            value={result.rawResponse}
          />
        </>
      )}
    </section>
  )
}

function JsonResponse({ value }: { value: unknown }) {
  if (Array.isArray(value)) {
    return (
      <pre className="validation-raw-json">
        <code>{JSON.stringify(value, null, 2)}</code>
      </pre>
    )
  }
  if (value && typeof value === 'object') {
    return (
      <dl className="summary-list">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{typeof item === 'object' ? JSON.stringify(item) : String(item ?? '—')}</dd>
          </div>
        ))}
      </dl>
    )
  }
  return <p>{String(value ?? '—')}</p>
}
