'use client'

import { useEffect } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Never log user content — only the digest and message shape.
    console.error('[sentinel] render error', error.digest ?? error.name)
  }, [error])

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div className="card card-pad" style={{ maxWidth: 520, display: 'grid', gap: 14 }}>
        <span className="chip danger">
          <AlertTriangle size={12} /> Something failed safely
        </span>
        <h1 style={{ fontSize: 22 }}>This screen could not be rendered.</h1>
        <p className="muted" style={{ fontSize: 14 }}>
          No data was submitted. If you were screening a document, nothing was stored. Retry, or sign in again if your
          session expired.
        </p>
        <div className="row">
          <button type="button" className="btn primary" onClick={reset}>
            <RotateCcw size={14} /> Try again
          </button>
          <a className="btn ghost" href="/">
            Back to start
          </a>
        </div>
        {error.digest && <p className="section-label">reference {error.digest}</p>}
      </div>
    </main>
  )
}
