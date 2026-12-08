'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react'

/** One-click demo entry used on the landing page and the sign-in screen. */
export function DemoEntry({ label = 'Open the console with a demo session', variant = 'primary' }: { label?: string; variant?: 'primary' | 'ghost' }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function enter() {
    setError('')
    setPending(true)
    try {
      const response = await fetch('/api/session/demo', { method: 'POST' })
      const data = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(data?.error ?? 'Demo entry is unavailable on this deployment.')
        return
      }
      router.push('/console')
      router.refresh()
    } catch {
      setError('Demo entry could not be started. Check your connection.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span style={{ display: 'inline-grid', gap: 6 }}>
      <button type="button" className={`btn ${variant}`} onClick={() => void enter()} disabled={pending}>
        {pending ? <Loader2 size={15} className="spin" /> : <ShieldCheck size={15} />}
        {pending ? 'Opening console…' : label}
        {!pending && <ArrowRight size={14} />}
      </button>
      {error && (
        <span role="alert" style={{ fontSize: 11.5, color: 'var(--danger)', maxWidth: 280, lineHeight: 1.4 }}>
          {error}
        </span>
      )}
    </span>
  )
}
