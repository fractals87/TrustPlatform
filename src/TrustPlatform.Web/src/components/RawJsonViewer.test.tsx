import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import RawJsonViewer from './RawJsonViewer'

describe('RawJsonViewer', () => {
  it('starts closed and toggles an indented JSON panel accessibly', () => {
    const { container } = render(
      <RawJsonViewer
        id="test-raw-response"
        title="Raw response"
        value={{ url: 'https://example.test/a/very/long/identifier' }}
      />,
    )

    const button = screen.getByRole('button', { name: 'Show raw response' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-controls', 'test-raw-response')
    expect(container.querySelector('pre')).not.toBeInTheDocument()

    fireEvent.click(button)
    expect(screen.getByRole('button', { name: 'Hide raw response' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText(/"url": "https:\/\/example\.test\/a\/very\/long\/identifier"/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeInTheDocument()
  })

  it('can hide copy and formats null responses', () => {
    render(
      <RawJsonViewer
        id="test-null-response"
        showCopyButton={false}
        title="Raw response"
        value={null}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Show raw response' }))
    expect(screen.getByText('null')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy JSON' })).not.toBeInTheDocument()
  })
})
