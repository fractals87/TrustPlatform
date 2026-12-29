import { useState } from 'react'

interface RawJsonViewerProps {
  title: string
  value: unknown
  id: string
  className?: string
  buttonClassName?: string
  preClassName?: string
  showCopyButton?: boolean
}

export default function RawJsonViewer({
  title,
  value,
  id,
  className,
  buttonClassName = 'primary-button',
  preClassName = 'validation-raw-json',
  showCopyButton = true,
}: RawJsonViewerProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const formattedJson = JSON.stringify(value, null, 2) ?? 'null'

  const copyJson = async () => {
    if (!navigator.clipboard) {
      setCopyState('error')
      return
    }

    try {
      await navigator.clipboard.writeText(formattedJson)
      setCopyState('copied')
    } catch {
      setCopyState('error')
    }
  }

  return (
    <section
      aria-labelledby={`${id}-heading`}
      className={['raw-json-viewer', className].filter(Boolean).join(' ')}
    >
      <h2 id={`${id}-heading`}>{title}</h2>
      <button
        aria-controls={id}
        aria-expanded={isExpanded}
        className={buttonClassName}
        onClick={() => {
          setIsExpanded((expanded) => !expanded)
          setCopyState('idle')
        }}
        type="button"
      >
        {isExpanded ? 'Hide raw response' : 'Show raw response'}
      </button>
      {isExpanded && (
        <div className="raw-json-viewer-panel" id={id}>
          {showCopyButton && (
            <>
              <button className="secondary-button" onClick={() => void copyJson()} type="button">
                Copy JSON
              </button>
              {copyState === 'copied' && <p role="status">JSON copied to clipboard.</p>}
              {copyState === 'error' && (
                <p role="alert">Clipboard access is unavailable. Select and copy the JSON instead.</p>
              )}
            </>
          )}
          <pre className={preClassName}>
            <code>{formattedJson}</code>
          </pre>
        </div>
      )}
    </section>
  )
}
