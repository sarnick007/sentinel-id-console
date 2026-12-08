'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { DemoEntry } from '@/components/demo-entry'
import { ThemeToggle } from '@/components/theme-toggle'

const POINTS = [
  'Both workflows — document screening and intent triage — on every plan',
  'Full evidence chain with a hash-chained audit ledger',
  'API key, usage metering and quota visibility from day one',
]

export function AuthForm({
  mode: initialMode,
  accountsEnabled,
  oauthEnabled,
  demoEnabled,
}: {
  mode: 'sign-in' | 'sign-up'
  accountsEnabled: boolean
  /** Google OAuth is only offered when the deployment has a database and client credentials. */
  oauthEnabled: boolean
  demoEnabled: boolean
}) {
  const router = useRouter()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>(initialMode)
  const [name, setName] = useState('')
  const [organisation, setOrganisation] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState(false)
  const [oauthPending, setOauthPending] = useState(false)
  const [error, setError] = useState('')

  /**
   * Google OAuth. The redirect is issued by the auth server; the session cookie it
   * sets is then verified server-side on every API route (lib/session.ts), so this
   * button never becomes a trust path of its own.
   */
  async function signInWithGoogle() {
    setError('')
    setOauthPending(true)
    try {
      await authClient.signIn.social({ provider: 'google', callbackURL: '/console' })
    } catch {
      setError('Google sign-in could not be started. Use your work email instead.')
      setOauthPending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (!accountsEnabled) {
      setError('Hosted accounts are not enabled on this deployment. Use the instant workspace below.')
      return
    }
    if (!email.trim() || password.length < 10) {
      setError('Enter a valid work email and a password of at least 10 characters.')
      return
    }

    setPending(true)
    try {
      const result =
        mode === 'sign-in'
          ? await authClient.signIn.email({ email: email.trim(), password })
          : await authClient.signUp.email({
              email: email.trim(),
              password,
              name: name.trim() || organisation.trim() || email.split('@')[0],
            })

      if (result.error) {
        setError(
          result.error.code === 'INVALID_EMAIL_OR_PASSWORD'
            ? 'Those credentials did not match. Check the details and try again.'
            : result.error.message || 'Authentication failed. Try again.',
        )
        return
      }
      router.push('/console')
      router.refresh()
    } catch {
      setError('We could not complete that request. Check your connection and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <Link href="/" className="brand" style={{ marginBottom: 26 }}>
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <span>
            SENTINEL-ID
            <small>VERIFIED ACTION PLATFORM</small>
          </span>
        </Link>
        <h1>
          Evidence you can
          <br />
          <em>put your name on.</em>
        </h1>
        <p className="auth-copy">
          Create a workspace and you get both workflows, the evidence chain and the audit ledger immediately — no sales
          call, no feature gate on the parts that make the output defensible.
        </p>
        <ul className="auth-points">
          {POINTS.map((point) => (
            <li key={point}>
              <ShieldCheck size={14} /> {point}
            </li>
          ))}
        </ul>
        <p className="auth-legal" style={{ marginTop: 22 }}>
          Already evaluating with a team?{' '}
          <a href="mailto:sales@sentinel-id.app?subject=SENTINEL-ID%20evaluation">Talk to sales</a>
        </p>
      </section>

      <section className="auth-side">
        <div className="auth-card">
          <div className="spread" style={{ marginBottom: 8 }}>
            <span className="eyebrow">{mode === 'sign-in' ? 'Workspace access' : 'Create workspace'}</span>
            <ThemeToggle compact />
          </div>
          <h2>{mode === 'sign-in' ? 'Welcome back.' : 'Start your free pilot.'}</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {mode === 'sign-in'
              ? 'Sign in to your workspace to continue reviewing.'
              : 'Thirty days, two seats, full evidence chain. No card required.'}
          </p>

          {!accountsEnabled && (
            <p className="banner warn" style={{ marginTop: 14, display: 'block' }}>
              <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Hosted accounts need a database and session secret. This deployment runs in demo mode — use the instant
              workspace below and everything still works.
            </p>
          )}

          {oauthEnabled && (
            <>
              <button
                type="button"
                className="btn ghost block oauth-google"
                onClick={() => void signInWithGoogle()}
                disabled={oauthPending || pending}
                aria-label="Continue with Google"
              >
                {oauthPending ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <GoogleMark />}
                {oauthPending ? 'Opening Google…' : 'Continue with Google'}
              </button>
              <div className="row" style={{ gap: 10, margin: '14px 0 4px', color: 'var(--faint)', fontSize: 11 }}>
                <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
                or use a work email
                <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
              </div>
            </>
          )}

          <form className="auth-form" onSubmit={submit}>
            {mode === 'sign-up' && (
              <>
                <label className="field">
                  <span>Full name</span>
                  <input
                    className="input"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Priya Nair"
                  />
                </label>
                <label className="field">
                  <span>Organisation</span>
                  <input
                    className="input"
                    autoComplete="organization"
                    value={organisation}
                    onChange={(event) => setOrganisation(event.target.value)}
                    placeholder="Northgate Bank · KYC desk"
                  />
                </label>
              </>
            )}
            <label className="field">
              <span>Work email</span>
              <input
                className="input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@organisation.com"
              />
            </label>
            <label className="field">
              <span>Password</span>
              <span style={{ position: 'relative', display: 'block' }}>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 10 characters"
                  style={{ paddingRight: 40 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 0,
                    color: 'var(--muted)',
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </label>

            {error && (
              <p className="banner error" role="alert" style={{ display: 'block' }}>
                <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                {error}
              </p>
            )}

            <button type="submit" className="btn primary block" disabled={pending}>
              {pending ? <Loader2 size={15} className="spin" /> : <ArrowRight size={15} />}
              {pending ? 'Working…' : mode === 'sign-in' ? 'Sign in' : 'Create workspace'}
            </button>
          </form>

          {demoEnabled && (
            <>
              <div className="row" style={{ gap: 10, margin: '16px 0 12px', color: 'var(--faint)', fontSize: 11 }}>
                <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
                or explore without an account
                <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
              </div>
              <DemoEntry label="Open an instant demo workspace" variant="ghost" />
            </>
          )}

          <p className="auth-legal">
            {mode === 'sign-in' ? (
              <>
                No workspace yet?{' '}
                <button type="button" className="linklike" onClick={() => setMode('sign-up')}>
                  Create one free
                </button>
              </>
            ) : (
              <>
                Already have a workspace?{' '}
                <button type="button" className="linklike" onClick={() => setMode('sign-in')}>
                  Sign in
                </button>
              </>
            )}
            <br />
            By continuing you accept the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy policy</Link>.
          </p>
        </div>
      </section>
    </main>
  )
}

/** Inline Google mark — no external asset, so the strict CSP is unchanged. */
function GoogleMark() {
  return (
    <svg width="15" height="15" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}
