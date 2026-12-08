'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertTriangle, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { DemoEntry } from '@/components/demo-entry'
import { ThemeToggle } from '@/components/theme-toggle'
import { ProviderButtons } from '@/components/provider-buttons'
import type { ProviderId } from '@/lib/oauth'

const POINTS = [
  'Both workflows — document screening and intent triage — on every plan',
  'Full evidence chain with a hash-chained audit ledger',
  'API key, usage metering and quota visibility from day one',
]

export function AuthForm({
  mode: initialMode,
  accountsEnabled,
  providers,
  demoEnabled,
}: {
  mode: 'sign-in' | 'sign-up'
  accountsEnabled: boolean
  /**
   * Providers whose credentials are present on this deployment. Empty means the
   * page falls back to email only, with no dead buttons.
   */
  providers: Array<{ id: ProviderId; label: string }>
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
  const [error, setError] = useState('')
  const [accountMode, setAccountMode] = useState<'new' | 'existing'>(initialMode === 'sign-up' ? 'new' : 'existing')

  /**
   * Which flow the visitor is in. Choosing "I'm new" switches to the sign-up form
   * and makes the social buttons create an account; choosing "I have an account"
   * does the reverse. This is the prompt the brief asked for: a first-time visitor
   * is asked, once, rather than being dropped into a login form that fails.
   */
  function chooseAccountMode(next: 'new' | 'existing') {
    setAccountMode(next)
    setMode(next === 'new' ? 'sign-up' : 'sign-in')
    setError('')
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
            : result.error.code === 'DATABASE_UNREACHABLE'
              ? 'The account database is unreachable, so sign-in is paused. An operator can run GET /api/doctor to see which setting is at fault.'
              : result.error.code === 'AUTH_NOT_CONFIGURED'
                ? 'Hosted accounts are not enabled on this deployment. Use the instant workspace below.'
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
              : 'Thirty days, two seats, full evidence chain. No card required — create your workspace with a work email or a provider you already use.'}
          </p>

          {!accountsEnabled && (
            <p className="banner warn" style={{ marginTop: 14, display: 'block' }}>
              <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
              Hosted accounts need a database and session secret. This deployment runs in demo mode — use the instant
              workspace below and everything still works.
            </p>
          )}

          {accountsEnabled && (
            <div className="account-choice" role="group" aria-label="New or existing account">
              <button
                type="button"
                className={`choice-card ${accountMode === 'new' ? 'active' : ''}`}
                aria-pressed={accountMode === 'new'}
                onClick={() => chooseAccountMode('new')}
              >
                <b>I&apos;m new here</b>
                <span>Create a workspace — 30 days free, no card</span>
              </button>
              <button
                type="button"
                className={`choice-card ${accountMode === 'existing' ? 'active' : ''}`}
                aria-pressed={accountMode === 'existing'}
                onClick={() => chooseAccountMode('existing')}
              >
                <b>I have an account</b>
                <span>Sign in to your workspace</span>
              </button>
            </div>
          )}

          <ProviderButtons
            providers={providers}
            intent={accountMode === 'new' ? 'sign-up' : 'sign-in'}
            disabled={pending}
            onStart={() => setError('')}
            onError={setError}
          />

          {providers.length > 0 && (
            <div className="row" style={{ gap: 10, margin: '14px 0 4px', color: 'var(--faint)', fontSize: 11 }}>
              <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
              {accountMode === 'new' ? 'or sign up with a work email' : 'or sign in with a work email'}
              <hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />
            </div>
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
