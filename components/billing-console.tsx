'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  CreditCard,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import type { WorkspaceSnapshot } from '@/lib/workspace-view'
import type { PlanId } from '@/lib/plans'

type Snapshot = Omit<WorkspaceSnapshot, 'plan' | 'plans'> & {
  plans: Array<{
    id: PlanId
    name: string
    tagline: string
    priceMonthly: number | null
    priceAnnualMonthly: number | null
    priceNote: string
    saving: number | null
    seats: number | null
    audience: string
    highlights: string[]
    cta: string
    selfServe: boolean
    current: boolean
  }>
  workspace: {
    id: string
    name: string
    plan: PlanId
    planName: string
    seats: number
    seatLimit: number | null
    seatsUsed: number
    billingEmail: string | null
    sample: boolean
    createdAt: string
    retentionDays: number
    support: string
    sso: boolean
  }
  members: Array<{ email: string; name: string; role: string; status: string; addedAt: string }>
  keys: Array<{
    id: string
    name: string
    masked: string
    scopes: string[]
    createdAt: string
    lastUsedAt: string | null
    revokedAt: string | null
  }>
  quotas: {
    plan: { name: string; id: PlanId }
    period: string
    lines: Array<{
      kind: string
      label: string
      used: number
      limit: number | null
      remaining: number | null
      percent: number | null
      unlimited: boolean
      exceeded: boolean
      warn: boolean
    }>
    exceeded: boolean
    warning: boolean
  }
  usage: { period: string; screening: number; triage: number; api: number }
  trend: Array<{ day: string; screening: number; triage: number; api: number }>
  platform: { ai: string; mode: string; apiAccess: boolean }
}

/** Rupees with Indian digit grouping — what an Indian buyer expects to read. */
function money(value: number | null) {
  if (value === null) return 'Custom'
  if (value === 0) return '₹0'
  return `₹${value.toLocaleString('en-IN')}`
}

/** Compact Indian notation for the plan table (lakh / crore). */
function compactINR(value: number | null) {
  if (value === null) return '—'
  if (value === 0) return '₹0'
  if (value >= 100000) return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)} L`
  return `₹${value.toLocaleString('en-IN')}`
}

function fmt(value: number) {
  return value.toLocaleString('en-US')
}

export function BillingConsole({ initial }: { initial: Snapshot }) {
  const [snapshot, setSnapshot] = useState<Snapshot>(initial)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'warn' | 'error' } | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'ADMIN' | 'ANALYST' | 'VIEWER'>('ANALYST')
  const [keyName, setKeyName] = useState('')
  const [freshToken, setFreshToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const say = (text: string, tone: 'ok' | 'warn' | 'error' = 'ok') => setNotice({ text, tone })

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/workspace', { cache: 'no-store' })
      if (!response.ok) return
      const data = (await response.json()) as Snapshot
      setSnapshot({ ...data, plans: snapshot.plans.map((plan) => ({ ...plan, current: plan.id === data.workspace.plan })) })
    } catch {
      /* keep the last good snapshot */
    }
  }, [snapshot.plans])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(timer)
  }, [notice])

  async function changePlan(plan: PlanId) {
    setBusy(`plan:${plan}`)
    try {
      const response = await fetch('/api/workspace/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Could not change the plan.')
      await refresh()
      say(data?.billing?.message ?? 'Plan updated.', 'ok')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Could not change the plan.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function invite(event: React.FormEvent) {
    event.preventDefault()
    if (!inviteEmail.trim()) return
    setBusy('invite')
    try {
      const response = await fetch('/api/workspace/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Invite failed.')
      setInviteEmail('')
      await refresh()
      say('Invitation recorded and written to the audit ledger.')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Invite failed.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function removeMember(email: string) {
    setBusy(`member:${email}`)
    try {
      const response = await fetch('/api/workspace/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Could not remove that member.')
      await refresh()
      say('Seat released.')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Could not remove that member.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function createKey(event: React.FormEvent) {
    event.preventDefault()
    setBusy('key')
    setFreshToken(null)
    try {
      const response = await fetch('/api/workspace/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: keyName.trim() || 'Production key', scopes: ['screen', 'triage'] }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Could not create a key.')
      setFreshToken(data.token)
      setKeyName('')
      await refresh()
      say('Key created. Copy it now — it is not shown again.')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Could not create a key.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function revokeKey(id: string) {
    setBusy(`key:${id}`)
    try {
      const response = await fetch('/api/workspace/keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Could not revoke that key.')
      await refresh()
      say('Key revoked immediately.')
    } catch (error) {
      say(error instanceof Error ? error.message : 'Could not revoke that key.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function copyToken() {
    if (!freshToken) return
    try {
      await navigator.clipboard.writeText(freshToken)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      say('Clipboard blocked. Select the key text and copy it manually.', 'warn')
    }
  }

  const { workspace, quotas, trend, members, keys, plans } = snapshot
  const maxBar = Math.max(1, ...trend.map((day) => Math.max(day.screening, day.triage / 4, day.api / 10)))

  return (
    <div className="stack-sm" style={{ display: 'grid', gap: 20 }}>
      {notice && (
        <p className={`banner ${notice.tone === 'error' ? 'error' : notice.tone === 'warn' ? 'warn' : 'ok'}`} role="status">
          <AlertTriangle size={14} style={{ flex: 'none', marginTop: 2 }} /> {notice.text}
        </p>
      )}

      {workspace.sample && (
        <p className="banner warn" style={{ display: 'block' }}>
          <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          You are in a demo workspace: counters start with sample usage so you can see the billing screens populated. Plan
          changes are real for this session, but no payment is taken.
        </p>
      )}

      {/* ------------------------------------------------------ plan + usage */}
      <div className="result-grid">
        <section className="spotlight">
          <span className="section-label">Current plan</span>
          <h3>
            {workspace.planName} · {money(quotas.plan.id === 'pilot' ? 0 : plans.find((p) => p.id === workspace.plan)?.priceMonthly ?? null)}
            <span className="muted" style={{ fontSize: 13, fontWeight: 400 }}>
              {workspace.plan === 'pilot' ? ' for 30 days' : workspace.plan === 'enterprise' ? '' : ' / month · excl. GST'}
            </span>
          </h3>
          <p>
            {plans.find((plan) => plan.id === workspace.plan)?.tagline} Renews on the first of each month ·{' '}
            {workspace.seatLimit === null ? 'unlimited seats' : `${workspace.seatsUsed} of ${workspace.seatLimit} seats used`} ·{' '}
            {workspace.retentionDays === 0 ? 'no evidence retention' : `${workspace.retentionDays}-day retention`}
          </p>
          <div className="row">
            <Link className="btn ghost sm" href="/pricing">
              Compare plans <ArrowUpRight size={13} />
            </Link>
            {workspace.plan !== 'standard' && (
              <button
                type="button"
                className="btn primary sm"
                onClick={() => void changePlan('standard')}
                disabled={busy !== null}
              >
                {busy === 'plan:standard' ? <Loader2 size={13} className="spin" /> : <CreditCard size={13} />} Move to
                Desk
              </button>
            )}
          </div>
        </section>

        <section className="card card-pad">
          <div className="card-head">
            <div>
              <span className="section-label">Billing contact</span>
              <h3>Invoice destination</h3>
            </div>
          </div>
          <dl className="kv">
            <dt>Email</dt>
            <dd>{workspace.billingEmail ?? '—'}</dd>
            <dt>Workspace</dt>
            <dd className="mono" style={{ fontSize: 11.5 }}>
              {workspace.id}
            </dd>
            <dt>Billing period</dt>
            <dd>{quotas.period}</dd>
            <dt>Payment method</dt>
            <dd>{workspace.sample ? 'None — demo workspace' : 'Not on file'}</dd>
            <dt>Support</dt>
            <dd>{workspace.support}</dd>
          </dl>
          <p className="muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.5 }}>
            Invoices and dunning are handled by the billing provider. This screen shows the same limits the API enforces.
          </p>
        </section>
      </div>

      <div className="usage-grid">
        {quotas.lines.map((line) => (
          <article
            className={`usage-card ${line.exceeded ? 'over' : line.warn ? 'warn' : ''}`}
            key={line.kind}
          >
            <header>
              <b>{line.label}</b>
              <span>{line.unlimited ? 'unlimited' : `${line.percent}% of limit`}</span>
            </header>
            <div className="usage-value">
              {fmt(line.used)}
              <small> / {line.unlimited ? '∞' : fmt(line.limit ?? 0)}</small>
            </div>
            <div className="meter">
              <i style={{ width: `${line.unlimited ? 8 : Math.min(100, line.percent ?? 0)}%` }} />
            </div>
            <span className="section-label" style={{ letterSpacing: '0.06em' }}>
              {line.exceeded
                ? 'Limit reached — API returns 402'
                : line.unlimited
                  ? 'Negotiated volume'
                  : `${fmt(line.remaining ?? 0)} remaining this period`}
            </span>
          </article>
        ))}
      </div>

      {/* --------------------------------------------------------- trend */}
      <section className="card card-pad">
        <div className="card-head">
          <div>
            <span className="section-label">Volume</span>
            <h3>Last seven days</h3>
          </div>
          <span className="chip">
            <TrendingUp size={11} /> {fmt(snapshot.usage.screening + snapshot.usage.triage)} actions this period
          </span>
        </div>
        <div className="chart">
          {trend.map((day) => (
            <div className="chart-col" key={day.day}>
              <div className="chart-bar">
                <i style={{ height: `${(day.screening / maxBar) * 100}%` }} title={`${day.screening} screenings`} />
                <i className="b2" style={{ height: `${(day.triage / 4 / maxBar) * 100}%` }} title={`${day.triage} triages`} />
                <i className="b3" style={{ height: `${(day.api / 10 / maxBar) * 100}%` }} title={`${day.api} API calls`} />
              </div>
              <small>{day.day}</small>
            </div>
          ))}
        </div>
        <div className="legend">
          <span>
            <i /> Screenings
          </span>
          <span>
            <i className="b2" /> Triages
          </span>
          <span>
            <i className="b3" /> API calls
          </span>
        </div>
      </section>

      {/* ------------------------------------------------------- plans */}
      <section className="card card-pad">
        <div className="card-head">
          <div>
            <span className="section-label">Change plan</span>
            <h3>Applies to this workspace immediately</h3>
          </div>
        </div>
        <div className="table">
          <div className="table-row head" style={{ gridTemplateColumns: '1.2fr 0.7fr 1fr 0.9fr auto' }}>
            <span>Plan</span>
            <span>Price</span>
            <span>Monthly limits</span>
            <span>Retention</span>
            <span />
          </div>
          {plans.map((plan) => (
            <div
              className="table-row"
              key={plan.id}
              style={{ gridTemplateColumns: '1.2fr 0.7fr 1fr 0.9fr auto' }}
            >
              <span>
                <b>{plan.name}</b>
                <small>{plan.audience}</small>
              </span>
              <span className="mono" style={{ fontSize: 12 }}>
                {plan.priceMonthly === null ? 'Custom' : compactINR(plan.priceMonthly)}
              </span>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {plan.id === 'pilot'
                  ? '100 / 300 / 1k'
                  : plan.id === 'standard'
                    ? '1.5k / 6k / 25k'
                    : plan.id === 'institution'
                      ? '12k / 40k / 2L'
                      : 'negotiated'}
              </span>
              <span className="muted" style={{ fontSize: 11.5 }}>
                {plan.id === 'pilot' ? 'none' : plan.id === 'standard' ? '90 days' : plan.id === 'institution' ? '180 days' : 'up to 365'}
              </span>
              <span>
                {plan.current ? (
                  <span className="chip accent">
                    <Check size={11} /> Current
                  </span>
                ) : plan.selfServe ? (
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => void changePlan(plan.id)}
                    disabled={busy !== null}
                  >
                    {busy === `plan:${plan.id}` ? <Loader2 size={12} className="spin" /> : null} Select
                  </button>
                ) : (
                  <a className="btn ghost sm" href="mailto:sales@sentinel-id.in?subject=Sovereign%20plan%20enquiry">
                    Contact
                  </a>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------- team */}
      <div className="result-grid">
        <section className="card card-pad">
          <div className="card-head">
            <div>
              <span className="section-label">Team</span>
              <h3>
                Seats · {workspace.seatsUsed}
                {workspace.seatLimit === null ? '' : ` / ${workspace.seatLimit}`}
              </h3>
            </div>
            <Users size={18} style={{ color: 'var(--muted)' }} aria-hidden="true" />
          </div>

          <div className="stack-sm">
            {members.map((member) => (
              <div className="key-row" key={member.email}>
                <span>
                  <b style={{ fontSize: 13 }}>{member.name}</b>
                  <small style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5 }}>
                    {member.email}
                  </small>
                </span>
                <span className="row" style={{ gap: 8 }}>
                  <span className={`role-tag ${member.role}`}>{member.role}</span>
                  {member.status === 'invited' && <span className="role-tag invited">Invited</span>}
                  {member.role !== 'OWNER' && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Remove ${member.email}`}
                      onClick={() => void removeMember(member.email)}
                      disabled={busy !== null}
                    >
                      {busy === `member:${member.email}` ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>

          <form className="row" style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }} onSubmit={invite}>
            <input
              className="input"
              style={{ flex: '1 1 190px' }}
              type="email"
              placeholder="teammate@organisation.com"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              aria-label="Teammate email"
            />
            <select
              className="select"
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as typeof inviteRole)}
              aria-label="Role"
            >
              <option value="ANALYST">Analyst</option>
              <option value="ADMIN">Admin</option>
              <option value="VIEWER">Viewer</option>
            </select>
            <button type="submit" className="btn sm" disabled={busy !== null}>
              {busy === 'invite' ? <Loader2 size={13} className="spin" /> : <Plus size={13} />} Invite
            </button>
          </form>
          <p className="muted" style={{ fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>
            Invites are recorded immediately; seat limits are enforced against the plan above.
          </p>
        </section>

        {/* ------------------------------------------------------- keys */}
        <section className="card card-pad">
          <div className="card-head">
            <div>
              <span className="section-label">Developers</span>
              <h3>API keys</h3>
            </div>
            <KeyRound size={18} style={{ color: 'var(--muted)' }} aria-hidden="true" />
          </div>

          {!snapshot.platform.apiAccess ? (
            <p className="banner warn" style={{ display: 'block' }}>
              API access is not included in this plan.
            </p>
          ) : (
            <>
              {freshToken && (
                <div className="stack-sm" style={{ marginBottom: 14 }}>
                  <span className="section-label">Copy this key now — shown once</span>
                  <div className="key-secret">{freshToken}</div>
                  <button type="button" className="btn ghost sm" onClick={() => void copyToken()}>
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy key'}
                  </button>
                </div>
              )}

              {keys.length ? (
                keys.map((key) => (
                  <div className="key-row" key={key.id}>
                    <span>
                      <b style={{ fontSize: 12.5 }}>{key.name}</b>
                      <small style={{ display: 'block', color: 'var(--muted)', fontSize: 11 }}>
                        <code>{key.masked}</code> · {key.scopes.join(', ')} ·{' '}
                        {key.revokedAt ? 'revoked' : key.lastUsedAt ? `used ${new Date(key.lastUsedAt).toLocaleDateString()}` : 'never used'}
                      </small>
                    </span>
                    {key.revokedAt ? (
                      <span className="role-tag">Revoked</span>
                    ) : (
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => void revokeKey(key.id)}
                        disabled={busy !== null}
                      >
                        {busy === `key:${key.id}` ? <Loader2 size={12} className="spin" /> : <Trash2 size={12} />} Revoke
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p className="empty" style={{ padding: '18px 0' }}>
                  No keys yet. Create one to call <code>/api/triage</code> or <code>/api/analyze</code>.
                </p>
              )}

              <form className="row" style={{ gap: 8, marginTop: 14, flexWrap: 'wrap' }} onSubmit={createKey}>
                <input
                  className="input"
                  style={{ flex: '1 1 190px' }}
                  placeholder="Key name (e.g. Intake service)"
                  value={keyName}
                  onChange={(event) => setKeyName(event.target.value)}
                  aria-label="Key name"
                />
                <button type="submit" className="btn sm" disabled={busy !== null}>
                  {busy === 'key' ? <Loader2 size={13} className="spin" /> : <Plus size={13} />} Create key
                </button>
              </form>
              <p className="muted" style={{ fontSize: 11, marginTop: 8, lineHeight: 1.5 }}>
                Keys are stored as SHA-256 hashes with scoped permissions. Every call is counted against the API quota
                above.
              </p>
            </>
          )}
        </section>
      </div>

      <p className="row" style={{ gap: 10 }}>
        <Link className="btn ghost sm" href="/privacy">
          <ShieldCheck size={13} /> Data processing
        </Link>
        <Link className="btn ghost sm" href="/terms">
          Terms
        </Link>
        <button type="button" className="btn ghost sm" onClick={() => void refresh()} disabled={busy !== null}>
          <RefreshCw size={13} /> Refresh usage
        </button>
      </p>
    </div>
  )
}
