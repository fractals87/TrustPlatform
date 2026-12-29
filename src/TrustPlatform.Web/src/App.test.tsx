import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

describe('TrustPlatform application shell', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows loading and success states for backend health', async () => {
    let resolveResponse: ((response: Response) => void) | undefined
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        resolveResponse = resolve
      }),
    )

    render(<App />)

    expect(screen.getByRole('status')).toHaveTextContent(
      'Checking the TrustPlatform API…',
    )
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ credentials: 'same-origin' }),
    )

    resolveResponse?.(Response.json({ status: 'Healthy' }))
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'The TrustPlatform API health check succeeded.',
      )
    })
  })

  it('shows a safe error and can retry the health check', async () => {
    let healthCalls = 0
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/safe/operations') {
        return Response.json([])
      }
      healthCalls++
      if (healthCalls === 1) {
        throw new TypeError('internal network detail')
      }
      return Response.json({ status: 'Healthy' })
    })

    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to connect to the TrustPlatform backend.',
    )
    expect(screen.getByRole('alert')).not.toHaveTextContent(
      'internal network detail',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Retry health check' }))

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'The TrustPlatform API health check succeeded.',
      )
    })
  })

  it('provides the requested navigation and renders the signing form', async () => {
    fetchMock.mockResolvedValue(Response.json({ status: 'Healthy' }))
    render(<App />)

    for (const page of ['Overview', 'eSignature', 'SAFE']) {
      expect(
        screen.getByRole('button', { name: page }),
      ).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: 'Diagnostics' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'eSignature' }))
    expect(screen.getByRole('button', { name: 'Signing' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Validation' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Certificates list' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'System Info' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Signing' }))

    expect(await screen.findByRole('heading', { name: 'Signing' })).toBeInTheDocument()
    expect(screen.getByLabelText('Certificate type')).toHaveValue('AUTOMATIC')
  })

  it('opens the responsive navigation and closes it after selecting a page', () => {
    fetchMock.mockResolvedValue(Response.json({ status: 'Healthy' }))
    render(<App />)

    const navigationButton = screen.getByRole('button', { name: 'Open navigation' })
    expect(navigationButton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(navigationButton)

    const mobileNavigation = document.getElementById('mobile-navigation')
    if (!mobileNavigation) {
      throw new Error('The mobile navigation panel was not rendered.')
    }
    expect(navigationButton).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(within(mobileNavigation).getByRole('button', { name: 'eSignature' }))
    fireEvent.click(within(mobileNavigation).getByRole('button', { name: 'Validation' }))

    expect(screen.getByRole('heading', { name: 'Validation' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('opens the SAFE submenu and navigates to a dedicated operation page', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }
      if (input === '/api/safe/operations') {
        return Response.json([
          {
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
          },
        ])
      }
      return Response.json({ status: 'Healthy' })
    })

    render(<App />)

    expect(screen.queryByRole('button', { name: 'Get company list' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'SAFE' }))
    expect(await screen.findByRole('button', { name: 'MANAGER' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'ENDUSER' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'AUDITOR' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'MANAGER' }))
    expect(await screen.findByRole('button', { name: 'Get company list' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Signing' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Get company list' }))
    expect(await screen.findByRole('heading', { name: 'Get company list' })).toBeInTheDocument()
    expect(screen.getByLabelText('companyGroup')).toBeInTheDocument()
    expect(screen.getByLabelText('size')).toHaveValue('9999')
  })

  it('opens InfoCert Sign and navigates to a dedicated operation page', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }
      if (input === '/api/sign-cloud/operations') {
        return Response.json([
          {
            id: 'get-envelope-status',
            label: 'getEnvelopeStatus',
            area: 'getEnvelop',
            method: 'GET',
            pathParameters: ['EnvelopeID'],
            queryParameters: [],
            bodyTemplate: null,
            bodyParameters: [],
            fileFields: [],
          },
        ])
      }
      if (input === '/api/safe/operations') {
        return Response.json([])
      }
      return Response.json({ status: 'Healthy' })
    })
    render(<App />)

    expect(screen.queryByRole('button', { name: 'getEnvelopeStatus' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'InfoCert Sign' }))
    expect(await screen.findByRole('button', { name: 'getEnvelopeStatus' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'getEnvelopeStatus' }))
    expect(await screen.findByRole('heading', { name: 'getEnvelopeStatus' })).toBeInTheDocument()
    expect(screen.getByLabelText('EnvelopeID')).toBeInTheDocument()
  })

  it('tests SIGN API authentication and displays only safe metadata', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }

      return Response.json({
        authenticated: true,
        tokenAcquired: true,
        tokenType: 'Bearer',
        expiresIn: 300,
        cached: true,
        error: null,
      })
    })

    const { container } = render(<App />)
    expect(screen.getByRole('button', { name: 'Diagnostics' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Test authentication' }),
    )

    const result = await screen.findByRole('status', {
      name: 'SIGN API authentication result',
    })
    expect(result).toHaveClass('sign-auth-success')
    expect(result).toHaveTextContent(/Authentication:\s*SUCCESS/)
    expect(result).toHaveTextContent(/Token acquired:\s*YES/)
    expect(result).toHaveTextContent(/Token type:\s*Bearer/)
    expect(result).toHaveTextContent(/Expires in:\s*300 seconds/)
    expect(result).toHaveTextContent(/Cached:\s*YES/)
    expect(container).not.toHaveTextContent('test-access-token')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/diagnostics/sign-auth',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('shows a safe SIGN authentication failure message', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }

      return Response.json(
        {
          authenticated: false,
          tokenAcquired: false,
          tokenType: null,
          expiresIn: null,
          cached: false,
          error: 'SIGN API authentication failed.',
        },
        { status: 502 },
      )
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'eSignature' }))
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Test authentication' }),
    )

    const result = await screen.findByRole('alert')
    expect(result).toHaveClass('sign-auth-error')
    expect(result).toHaveTextContent('Authentication: FAILED')
    expect(result).toHaveTextContent('SIGN API authentication failed.')
  })

  it('tests SAFE authentication for configured profiles without exposing tokens', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }
      return Response.json({
        authenticated: true,
        tokenAcquired: true,
        tokenType: 'Bearer',
        expiresIn: 300,
        cached: true,
      })

    })

    const { container } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'eSignature' }))
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }))
    fireEvent.click(screen.getByRole('button', { name: 'Test SAFE authentication' }))

    expect(await screen.findByRole('status', {
      name: 'SAFE API authentication result',
    })).toHaveTextContent(/Profile:\s*MANAGER/)
    expect(container).not.toHaveTextContent('safe-access-token')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/safe/authenticate',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ profile: 'MANAGER' }),
      }),
    )
  })

  it('tests InfoCert Sign Cloud authentication without exposing tokens', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/health') {
        return Response.json({ status: 'Healthy' })
      }
      if (input === '/api/sign-cloud/operations') {
        return Response.json([])
      }
      return Response.json({
        authenticated: true,
        tokenAcquired: true,
        tokenType: 'Bearer',
        expiresIn: 300,
        cached: true,
      })
    })

    const { container } = render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }))
    fireEvent.click(
      screen.getByRole('button', { name: 'Test Sign Cloud authentication' }),
    )

    expect(await screen.findByRole('status', {
      name: 'InfoCert Sign Cloud authentication result',
    })).toHaveTextContent(/Authentication:\s*SUCCESS/)
    expect(container).not.toHaveTextContent('sign-cloud-access-token')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sign-cloud/authenticate',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('shows an authenticating status and disables the button while waiting', async () => {
    let resolveResponse: ((response: Response) => void) | undefined
    fetchMock.mockImplementation((input) => {
      if (input === '/api/health') {
        return Promise.resolve(Response.json({ status: 'Healthy' }))
      }

      return new Promise((resolve) => {
        resolveResponse = resolve
      })
    })

    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'eSignature' }))
    fireEvent.click(screen.getByRole('button', { name: 'Diagnostics' }))
    const button = screen.getByRole('button', { name: 'Test authentication' })
    fireEvent.click(button)

    expect(screen.getByText('Authenticating...', { selector: 'p' })).toBeInTheDocument()
    expect(button).toBeDisabled()

    resolveResponse?.(
      Response.json({
        authenticated: true,
        tokenAcquired: true,
        tokenType: 'Bearer',
        expiresIn: 300,
        cached: true,
      }),
    )
    expect(
      await screen.findByRole('status', {
        name: 'SIGN API authentication result',
      }),
    ).toHaveTextContent(/Authentication:\s*SUCCESS/)
  })
})
