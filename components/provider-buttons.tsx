'use client'

import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import type { ProviderId } from '@/lib/oauth'

/**
 * Social sign-in buttons.
 *
 * Marks are inline SVG: no external script, no remote font, no icon CDN — the
 * deployment's strict CSP (`script-src 'self'`) stays exactly as it is.
 *
 * The provider list arrives from the server, which only includes providers whose
 * credentials are present. One button per available provider; if the deployment
 * has none, this component renders nothing and the email form is the whole page.
 */

const MARKS: Record<ProviderId, () => React.ReactElement> = {
  google: () => (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  ),
  microsoft: () => (
    <svg width="15" height="15" viewBox="0 0 23 23" aria-hidden="true" focusable="false">
      <path fill="#f35325" d="M1 1h10v10H1z" />
      <path fill="#81bc06" d="M12 1h10v10H12z" />
      <path fill="#05a6f0" d="M1 12h10v10H1z" />
      <path fill="#ffba08" d="M12 12h10v10H12z" />
    </svg>
  ),
  github: () => (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  ),
  apple: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M17.05 12.54c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.61-1.7-3.18-1.73-1.35-.14-2.64.79-3.33.79-.69 0-1.75-.77-2.87-.75-1.48.02-2.84.86-3.6 2.18-1.54 2.67-.39 6.62 1.11 8.79.73 1.06 1.6 2.25 2.74 2.21 1.1-.05 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.15.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.3-.88-2.32-3.49zM14.9 6.2c.6-.73 1-1.75.89-2.76-.86.04-1.9.57-2.52 1.29-.55.64-1.03 1.67-.9 2.66.96.07 1.93-.48 2.53-1.19z" />
    </svg>
  ),
  linkedin: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="#0A66C2" aria-hidden="true" focusable="false">
      <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.76-2.05C20.4 8.65 21 11 21 14.1V21h-4v-6.1c0-1.45-.03-3.3-2-3.3-2 0-2.3 1.56-2.3 3.2V21H9z" />
    </svg>
  ),
  gitlab: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#e24329" d="M12 22.5 4.6 9l3.1-9.5L12 9z" />
      <path fill="#fc6d26" d="M12 22.5 3.4 9h5.4z" />
      <path fill="#fca326" d="M0 9l3.4-9.5L4.6 9z" />
      <path fill="#e24329" d="M12 22.5 19.4 9l-3.1-9.5L12 9z" />
      <path fill="#fc6d26" d="M12 22.5 20.6 9h-5.4z" />
      <path fill="#fca326" d="M24 9 20.6-.5 19.4 9z" />
    </svg>
  ),
  slack: () => (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="#e01e5a" d="M5.1 15.2a2.4 2.4 0 1 1-2.4-2.4h2.4zM6.3 15.2a2.4 2.4 0 0 1 4.8 0v6a2.4 2.4 0 0 1-4.8 0z" />
      <path fill="#36c5f0" d="M8.7 5.1a2.4 2.4 0 1 1 2.4-2.4v2.4zM8.7 6.3a2.4 2.4 0 0 1 0 4.8h-6a2.4 2.4 0 0 1 0-4.8z" />
      <path fill="#2eb67d" d="M18.9 8.7a2.4 2.4 0 1 1 2.4 2.4h-2.4zM17.7 8.7a2.4 2.4 0 0 1-4.8 0v-6a2.4 2.4 0 0 1 4.8 0z" />
      <path fill="#ecb22e" d="M15.3 18.9a2.4 2.4 0 1 1-2.4 2.4v-2.4zM15.3 17.7a2.4 2.4 0 0 1 0-4.8h6a2.4 2.4 0 0 1 0 4.8z" />
    </svg>
  ),
  discord: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="#5865F2" aria-hidden="true" focusable="false">
      <path d="M20.3 4.4A19 19 0 0 0 15.6 3l-.2.5a17 17 0 0 1 4 1.4 15 15 0 0 0-13 0 17 17 0 0 1 4-1.4L10.2 3a19 19 0 0 0-4.6 1.4C2.5 8.8 1.7 13.1 2.1 17.3a19 19 0 0 0 5.7 2.9l.9-1.5a12 12 0 0 1-1.9-.9l.5-.4a13 13 0 0 0 11.4 0l.5.4c-.6.4-1.2.6-1.9.9l.9 1.5a19 19 0 0 0 5.7-2.9c.5-4.9-.7-9.1-3.6-12.9zM8.7 14.7c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.9 2-1.9 2zm6.6 0c-1 0-1.9-.9-1.9-2s.8-2 1.9-2c1 0 1.9.9 1.9 2s-.8 2-1.9 2z" />
    </svg>
  ),
  facebook: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="#1877F2" aria-hidden="true" focusable="false">
      <path d="M24 12a12 12 0 1 0-13.9 11.9v-8.4H7.1V12h3V9.4c0-3 1.8-4.6 4.5-4.6 1.3 0 2.7.2 2.7.2v3h-1.5c-1.5 0-2 .9-2 1.9V12h3.3l-.5 3.5h-2.8v8.4A12 12 0 0 0 24 12z" />
    </svg>
  ),
}

export function ProviderButtons({
  providers,
  intent,
  disabled,
  onStart,
  onError,
}: {
  providers: Array<{ id: ProviderId; label: string }>
  /** Sign-up intents create an account; sign-in intents expect an existing one. */
  intent: 'sign-in' | 'sign-up'
  disabled?: boolean
  onStart?: (id: ProviderId) => void
  onError?: (message: string) => void
}) {
  const [pending, setPending] = useState<ProviderId | null>(null)

  if (!providers.length) return null

  async function start(id: ProviderId) {
    setPending(id)
    onStart?.(id)
    try {
      await authClient.signIn.social({ provider: id, callbackURL: '/console' })
    } catch {
      onError?.(
        id === 'google'
          ? 'Google sign-in could not be started. Use your work email instead.'
          : 'That sign-in could not be started. Try another method.',
      )
      setPending(null)
    }
  }

  return (
    <div className="provider-stack">
      {providers.map((provider) => (
        <button
          key={provider.id}
          type="button"
          className="btn ghost block oauth-btn"
          onClick={() => void start(provider.id)}
          disabled={disabled || pending !== null}
          aria-label={`${intent === 'sign-up' ? 'Sign up' : 'Sign in'} with ${provider.label.replace(/^Continue with /, '')}`}
        >
          {pending === provider.id ? (
            <Loader2 size={15} className="spin" aria-hidden="true" />
          ) : (
            MARKS[provider.id]?.()
          )}
          {pending === provider.id ? 'Opening…' : provider.label}
        </button>
      ))}
    </div>
  )
}
