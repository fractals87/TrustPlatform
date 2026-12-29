import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SafeApiPage from './SafeApiPage'

describe('SafeApiPage', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const operation = {
    id: 'manager-company-list',
    label: 'Get company list',
    area: 'Manager / Provisioning',
    profile: 'MANAGER',
    service: 'Backoffice',
    method: 'GET',
    pathParameters: [
      { name: 'companyGroup', defaultValue: null, required: true },
    ],
    queryParameters: [
      { name: 'size', defaultValue: '9999', required: true },
    ],
    bodyTemplate: null,
    isUpload: false,
    isBinary: false,
    accept: 'application/json',
  }

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('executes an allowlisted request for the selected operation', async () => {
    fetchMock.mockImplementation(async () => {
      return Response.json({
        result: [{ id: 'company-1', title: 'Company One' }],
        rawResponse: [{ id: 'company-1', title: 'Company One', unknown: 'preserved' }],
      })
    })

    const user = userEvent.setup()
    render(<SafeApiPage operation={operation} />)

    const companyGroup = await screen.findByLabelText('companyGroup')
    await user.type(companyGroup, 'company-group')
    await user.click(screen.getByRole('button', { name: 'Execute operation' }))

    expect(await screen.findByText('Company One')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/safe/operations/manager-company-list',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          pathParameters: { companyGroup: 'company-group' },
          queryParameters: { size: '9999' },
          body: null,
        }),
      }),
    )

    await user.click(screen.getByRole('button', { name: 'Show raw response' }))
    expect(document.querySelector('#safe-api-raw-response code')?.textContent)
      .toContain('"unknown": "preserved"')
  })

  it('shows a safe error and does not retain a previous result', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({
        result: [{ id: 'old-result' }],
        rawResponse: [{ id: 'old-result' }],
      }))
      .mockResolvedValueOnce(Response.json(
        {
          title: 'SAFE API unavailable',
          status: 502,
          message: 'The SAFE API request failed.',
        },
        { status: 502 },
      ))

    const user = userEvent.setup()
    render(<SafeApiPage operation={{ ...operation, queryParameters: [] }} />)
    const companyGroup = await screen.findByLabelText('companyGroup')
    await user.type(companyGroup, 'first')
    await user.click(screen.getByRole('button', { name: 'Execute operation' }))
    expect(await screen.findByText('old-result')).toBeInTheDocument()

    await user.clear(companyGroup)
    await user.type(companyGroup, 'second')
    await user.click(screen.getByRole('button', { name: 'Execute operation' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The SAFE API request failed.',
    )
    expect(screen.queryByText('old-result')).not.toBeInTheDocument()
  })
})
