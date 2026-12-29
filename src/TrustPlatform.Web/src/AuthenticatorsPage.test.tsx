import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AuthenticatorsPage from './AuthenticatorsPage'

describe('AuthenticatorsPage', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads the backend default, renders authenticators, and collapses raw JSON', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/certificates/defaults') {
        return Response.json({ certificateId: 'certificate-default', xSignerId: 'MA489532' })
      }
      return Response.json({
        authenticators: [
          { id: '1157350', authType: 'SMSP' },
          { id: '2468', authType: 'OTP' },
        ],
        rawResponse: [
          { id: '1157350', authType: 'SMSP', providerField: 'preserved' },
          { id: '2468', authType: 'OTP' },
        ],
      })
    })

    const user = userEvent.setup()
    render(<AuthenticatorsPage />)

    const input = await screen.findByLabelText('X-Signer-Id')
    expect(input).toHaveValue('MA489532')
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/certificates/defaults',
      expect.objectContaining({ cache: 'no-store' }),
    )
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await user.clear(input)
    await user.type(input, '  signer-edited  ')
    await user.click(screen.getByRole('button', { name: 'Get authenticators' }))

    expect(await screen.findByText('1157350')).toBeInTheDocument()
    expect(screen.getAllByText('SMSP')).toHaveLength(2)
    expect(screen.getByText('2468')).toBeInTheDocument()
    expect(screen.getAllByText('OTP')).toHaveLength(2)
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/authenticators?xSignerId=signer-edited',
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
    )

    const showButton = screen.getByRole('button', { name: 'Show raw response' })
    expect(showButton).toHaveAttribute('aria-expanded', 'false')
    await user.click(showButton)
    expect(screen.getByRole('button', { name: 'Hide raw response' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('does not call automatically, blocks empty values and prevents duplicate submit', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/certificates/defaults') {
        return Response.json({ certificateId: 'certificate-default', xSignerId: 'MA489532' })
      }
      return new Promise(() => undefined)
    })

    const user = userEvent.setup()
    render(<AuthenticatorsPage />)
    const input = await screen.findByLabelText('X-Signer-Id')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await user.clear(input)
    expect(screen.getByRole('button', { name: 'Get authenticators' })).toBeDisabled()

    await user.type(input, 'MA489532')
    await user.click(screen.getByRole('button', { name: 'Get authenticators' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Getting authenticators…' })).toBeDisabled()
    })
    await user.click(screen.getByRole('button', { name: 'Getting authenticators…' }))
    expect(fetchMock.mock.calls.filter(([request]) =>
      typeof request === 'string' && request.startsWith('/api/authenticators'),
    )).toHaveLength(1)
  })

  it('renders an empty array and replaces a prior result with an error', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/certificates/defaults') {
        return Response.json({ certificateId: 'certificate-default', xSignerId: 'MA489532' })
      }
      if (typeof input === 'string' && input.includes('first')) {
        return Response.json({
          authenticators: [{ id: 'old-id', authType: 'OLD' }],
          rawResponse: [{ id: 'old-id', authType: 'OLD' }],
        })
      }
      return Response.json(
        {
          title: 'Authenticators unavailable',
          status: 502,
          message: 'The SIGN API authenticators request failed.',
        },
        { status: 502 },
      )
    })

    const user = userEvent.setup()
    render(<AuthenticatorsPage />)
    const input = await screen.findByLabelText('X-Signer-Id')
    await user.clear(input)
    await user.type(input, 'first')
    await user.click(screen.getByRole('button', { name: 'Get authenticators' }))
    expect(await screen.findByText('old-id')).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'second')
    await user.click(screen.getByRole('button', { name: 'Get authenticators' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The SIGN API authenticators request failed.',
    )
    expect(screen.queryByText('old-id')).not.toBeInTheDocument()
  })

  it('renders the empty provider array as an empty state', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/certificates/defaults') {
        return Response.json({ certificateId: 'certificate-default', xSignerId: 'MA489532' })
      }
      return Response.json({ authenticators: [], rawResponse: [] })
    })

    const user = userEvent.setup()
    render(<AuthenticatorsPage />)
    await screen.findByLabelText('X-Signer-Id')
    await user.click(screen.getByRole('button', { name: 'Get authenticators' }))

    expect(await screen.findByText('No authenticators available for this signer.')).toBeInTheDocument()
    expect(screen.queryByText('old-id')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show raw response' }))
    const code = document.querySelector('#authenticators-raw-response code')
    expect(code?.textContent).toBe('[]')
  })

  it('does not expose request credentials in the page', async () => {
    fetchMock.mockImplementation(async (input) => {
      if (input === '/api/certificates/defaults') {
        return Response.json({ certificateId: 'certificate-default', xSignerId: 'MA489532' })
      }
      return Response.json({
        authenticators: [{ id: '1157350', authType: 'SMSP' }],
        rawResponse: [{ id: '1157350', authType: 'SMSP' }],
      })
    })

    const { container } = render(<AuthenticatorsPage />)
    await screen.findByLabelText('X-Signer-Id')
    fireEvent.click(screen.getByRole('button', { name: 'Get authenticators' }))
    await screen.findByText('1157350')

    expect(container).not.toHaveTextContent('test-access-token')
    expect(container).not.toHaveTextContent('Authorization')
  })
})
