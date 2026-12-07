'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, ArrowRight, Eye, EyeOff, Fingerprint, Loader2, ShieldCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { ThemeToggle } from '@/components/theme-toggle'
import { DemoEntry } from '@/components/demo-entry'

export function AuthForm({ accountsEnabled, demoEnabled }: { accountsEnabled: boolean; demoEnabled: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [pending, setPending] = useState<'credentials' | 'google' | null>(null)
  const [error, setError] = useState('')

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!accountsEnabled) {
      setError('Account login is not configured on this instance. Use the demo entry to explore the console.')
      return
    }
    if (!email.trim() || password.length < 10) {
      setError('Enter a valid email and a password of at least 10 characters.')
      return
    }
    setPending('credentials')
    try {
      const result =
        mode === 'sign-in'
          ? await authClient.signIn.email({ email: email.trim(), password })
          : await authClient.signUp.email({ email: email.trim(), password, name: email.split('@')[0] })
      if (result.error) {
        setError(
          result.error.code === 'INVALID_EMAIL_OR_PASSWORD'
            ? 'Those credentials did not match. Check the details and try again.'
            : result.error.message || 'Authentication failed. Try again.',
        )
        return
      }
      router.push('/')
      router.refresh()
    } catch {
      setError('Authentication could not be completed. Check your connection and try again.')
    } finally {
      setPending(null)
    }
  }

  async function continueWithGoogle() {
    setError('')
    if (!accountsEnabled) {
      setError('Google sign-in is not configured on this instance. Use the demo entry.')
      return
    }
    setPending('google')
    try {
      const result = await authClient.signIn.social({ provider: 'google', callbackURL: `${window.location.origin}/` })
      if (result?.error) {
        setError(
          result.error.code === 'INVALID_ORIGIN'
            ? 'This preview URL is not trusted by the auth server. Ask the operator to add it to SENTINEL_PUBLIC_URL.'
            : result.error.message || 'Google sign-in could not start.',
        )
      }
    } catch {
      setError('Google sign-in could not start. Try again or use the demo entry.')
    } finally {
      setPending(null)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand">
        <span className="brand-mark" aria-hidden="true">
          <ShieldCheck size={17} />
        </span>
        <h1>
          Trust, made
          <br />
          <em>visible.</em>
        </h1>
        <p className="auth-copy">
          An evidence-first screening console for officers. Every verdict shows its reasoning, its limits, and the checks a
          model is not allowed to override.
        </p>
        <ul className="auth-points">
          <li>
            <Fingerprint size={14} /> MRZ, Verhoeff, PAN and EPIC checks run in deterministic code.
          </li>
          <li>
            <ShieldCheck size={14} /> Gemini is advice; the officer remains accountable.
          </li>
          <li>
            <ShieldCheck size={14} /> Hash-chained audit trail with live integrity verification.
          </li>
        </ul>
      </section>

      <section className="auth-side">
        <div className="auth-card">
          <div className="spread" style={{ marginBottom: 8 }}>
            <span className="eyebrow">{mode === 'sign-in' ? 'Officer access' : 'Create account'}</span>
            <ThemeToggle compact />
          </div>
          <h2>{mode === 'sign-in' ? 'Welcome back.' : 'Create your console.'}</h2>
          <p className="muted" style={{ fontSize: 13 }}>
            {mode === 'sign-in'
              ? 'Sign in with your officer identity to open the screening console.'
              : 'Create an officer account. Cases and audit events are scoped to your identity.'}
          </p>

          {!accountsEnabled && (
            <p className="banner warn" style={{ marginTop: 14, display: 'block' }}>
              Account login is not configured on this instance (no database). The demo entry below opens a signed,
              non-persistent session so you can still evaluate the console.
            </p>
          )}

          <form className="auth-form" onSubmit={submitCredentials} noValidate>
            <label className="field" htmlFor="auth-email">
              <span>Work email</span>
              <input
                id="auth-email"
                className="input"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="officer@department.gov.in"
                required
              />
            </label>

            <label className="field" htmlFor="auth-password">
              <span>Password</span>
              <div className="password-wrap">
                <input
                  id="auth-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 10 characters"
                  minLength={10}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {error && (
              <p className="banner error" role="alert">
                <AlertTriangle size={14} style={{ flex: 'none', marginTop: 2 }} /> {error}
              </p>
            )}

            <button className="btn primary block" type="submit" disabled={pending !== null}>
              {pending === 'credentials' ? <Loader2 size={15} className="spin" /> : <ArrowRight size={15} />}
              {mode === 'sign-in' ? 'Sign in securely' : 'Create officer account'}
            </button>
          </form>

          <div className="divider">or</div>

          <button type="button" className="btn block" onClick={() => void continueWithGoogle()} disabled={pending !== null}>
            {pending === 'google' ? <Loader2 size={15} className="spin" /> : <span style={{ fontWeight: 800 }}>G</span>}
            Continue with Google
          </button>

          {demoEnabled && (
            <>
              <div style={{ marginTop: 8 }}>
                <DemoEntry label="Enter guided demo" variant="ghost" />
              </div>
              <p className="demo-hint">
                The demo session is signed, httpOnly and never persisted. Uploads are analysed in memory and discarded;
                nothing is written to a database.
              </p>
            </>
          )}

          <button
            type="button"
            className="btn ghost block"
            style={{ marginTop: 14 }}
            onClick={() => {
              setError('')
              setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
            }}
          >
            {mode === 'sign-in' ? 'Need an account? Create one' : 'Already registered? Sign in'}
          </button>

          <p className="auth-legal">
            By continuing you agree to the <a href="/terms">Terms of use</a> and acknowledge the{' '}
            <a href="/privacy">Privacy policy</a>. SENTINEL-ID is decision support, not a legal identity determination.
          </p>
        </div>
      </section>
    </main>
  )
}
