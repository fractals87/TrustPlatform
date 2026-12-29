import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SignCloudOperationPage from './SignCloudOperationPage'

describe('SignCloudOperationPage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders operation-specific fields and executes the collection request', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/sign-cloud/defaults') {
        return Response.json({
          EnvelopeID: 'envelope-default',
          corporateUser: 'corporate-user',
          Stranger_email: 'stranger@example.test',
          Stranger_Phone: '',
          Stranger_Name: '',
          Stranger_Surename: '',
          Doc1_Title: 'Document',
          Doc1_FName: 'document.pdf',
          Doc1_Tag: 'TAG',
          externalRedirect: 'http://www.google.com',
          loadedFor: 'ts.presales',
          useType: 'CORPORATE',
          sendingMode: 'IMMEDIATE',
          mimeType: 'application/pdf',
        })
      }
      return Response.json({
        result: { envelopeId: 'envelope-default' },
        rawResponse: { envelopeId: 'envelope-default', providerField: 'preserved' },
      })
    })

    const operation = {
      id: 'insert-envelop-test',
      label: 'Test envelope',
      area: 'insertEnvelop',
      method: 'POST',
      pathParameters: [],
      queryParameters: [],
      bodyTemplate: '{"envelope":{"externalId":"{{EnvelopeID}}","subject":"{{Doc1_Title}}"}}',
      bodyParameters: ['EnvelopeID', 'Doc1_Title'],
      fileFields: ['{{EnvelopeID}}_1'],
    }

    render(<SignCloudOperationPage operation={operation} />)

    const envelopeId = await screen.findByLabelText('EnvelopeID')
    expect(envelopeId).not.toHaveValue('envelope-default')
    const generatedEnvelopeId = (envelopeId as HTMLInputElement).value
    expect(screen.getByLabelText('Doc1_Title')).toHaveValue('Document')
    expect(screen.getByLabelText(`${generatedEnvelopeId}_1`)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(`${generatedEnvelopeId}_1`), {
      target: {
        files: [new File(['pdf'], 'document.pdf', { type: 'application/pdf' })],
      },
    })
    fireEvent.submit(
      screen.getByRole('button', { name: 'Execute operation' }).closest('form')!,
    )

    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/sign-cloud/operations/insert-envelop-test/upload',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(await screen.findByText('envelope-default', { selector: 'dd' })).toBeInTheDocument()
  })
})
