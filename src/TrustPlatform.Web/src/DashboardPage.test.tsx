import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import DashboardPage from './DashboardPage'

describe('DashboardPage', () => {
  it('shows the live API status and offers real workflow navigation', () => {
    const onNavigate = vi.fn()

    render(
      <DashboardPage
        health={{ status: 'success' }}
        onNavigate={onNavigate}
        onRetry={vi.fn()}
      />,
    )

    expect(screen.getByText('The TrustPlatform API health check succeeded.')).toBeInTheDocument()
    expect(screen.getByText('Available')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your workflows' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Open validation' }))

    expect(onNavigate).toHaveBeenCalledWith('validation')
  })

  it('shows an unavailable API message and lets the user retry', () => {
    const onRetry = vi.fn()

    render(
      <DashboardPage
        health={{ status: 'error', message: 'Unable to connect to the TrustPlatform backend.' }}
        onNavigate={vi.fn()}
        onRetry={onRetry}
      />,
    )

    expect(screen.getByText('Unavailable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry health check' }))

    expect(onRetry).toHaveBeenCalledOnce()
  })
})
