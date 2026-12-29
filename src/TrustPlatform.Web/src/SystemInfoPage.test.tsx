import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SystemInfoPage from './SystemInfoPage'

describe('SystemInfoPage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders provider build values and a collapsed, copyable raw response', async () => {
    const providerResponse = {
      build: {
        artifact: 'trust-sign',
        name: 'Trust SIGN API',
        time: '2026-03-10T12:30:00Z',
        version: '2.4.1',
        group: 'com.infocert',
      },
      rawResponse: {
        build: { artifact: 'trust-sign', version: '2.4.1' },
        deployment: 'stage',
      },
    }
    fetchMock.mockResolvedValue(Response.json(providerResponse))
    const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) }
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: clipboard,
    })

    render(<SystemInfoPage />)

    expect(await screen.findByText('2.4.1')).toBeInTheDocument()
    expect(screen.getByText('trust-sign')).toBeInTheDocument()
    expect(screen.getByText(/2026-03-10T12:30:00.000Z/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Show raw response' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show raw response' }))
    const rawJson = JSON.stringify(providerResponse.rawResponse, null, 2)
    const rawJsonElement = document.querySelector('#system-info-raw-response code')
    expect(rawJsonElement).toBeInTheDocument()
    expect(rawJsonElement?.textContent).toBe(rawJson)

    fireEvent.click(screen.getByRole('button', { name: 'Copy JSON' }))
    expect(await screen.findByText('JSON copied to clipboard.')).toBeInTheDocument()
    expect(clipboard.writeText).toHaveBeenCalledWith(rawJson)
  })

  it('shows valid responses without build metadata and does not invent values', async () => {
    fetchMock.mockResolvedValue(Response.json({
      build: null,
      rawResponse: { status: 'available' },
    }))

    render(<SystemInfoPage />)

    expect(await screen.findByText('Build metadata was not included in the provider response.'))
      .toBeInTheDocument()
    expect(screen.queryByText('2.4.1')).not.toBeInTheDocument()
  })

  it('retains the last result if refresh fails', async () => {
    fetchMock
      .mockResolvedValueOnce(Response.json({
        build: { version: '2.4.1' },
        rawResponse: { build: { version: '2.4.1' } },
      }))
      .mockResolvedValueOnce(Response.json(
        {
          title: 'System information unavailable',
          status: 502,
          message: 'The SIGN API system information request failed.',
          correlationId: 'system-info-correlation',
        },
        { status: 502 },
      ))

    render(<SystemInfoPage />)

    expect(await screen.findByText('2.4.1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The SIGN API system information request failed.',
    )
    expect(screen.getByText('2.4.1')).toBeInTheDocument()
    expect(screen.getByText('Correlation ID: system-info-correlation')).toBeInTheDocument()
  })
})
