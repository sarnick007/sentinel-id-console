/**
 * Workspace, metering and API-key layer.
 *
 * This is the commercial spine of the product: every screening, every triage
 * and every API call is attributed to a workspace, counted against that
 * workspace's plan, and visible to the customer. The same records power the
 * billing screen and the hard quota gate in the API routes.
 *
 * Demo mode keeps everything in memory (see lib/store.ts) so a hosted preview
 * never stores customer data. Operational mode is designed to swap these two
 * functions for Postgres reads/writes without touching any caller.
 */

import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { getPlan, type Plan, type PlanId } from '@/lib/plans'
import { sharedState, type ApiKeyRecord, type UsageRecord, type WorkspaceRecord } from '@/lib/store'

export type UsageKind = 'screening' | 'triage' | 'api'

export const USAGE_LABELS: Record<UsageKind, string> = {
  screening: 'Document screenings',
  triage: 'Intent triages',
  api: 'API calls',
}

export type QuotaLine = {
  kind: UsageKind
  label: string
  used: number
  limit: number | null
  remaining: number | null
  percent: number | null
  unlimited: boolean
  exceeded: boolean
  warn: boolean
}

export type QuotaState = {
  workspaceId: string
  plan: Plan
  period: string
  lines: QuotaLine[]
  /** True when a paid plan's hard limit has been reached. */
  exceeded: boolean
  /** True when any line is past 80% of its limit. */
  warning: boolean
}

const monthKey = (date = new Date()) => `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`

/** Deterministic sample counters so a fresh demo workspace looks lived-in but stable. */
function seededUsage(workspaceId: string, plan: Plan, period: string): UsageRecord {
  let seed = 0
  for (const char of `${workspaceId}:${period}`) seed = (seed * 31 + char.charCodeAt(0)) % 100_000
  const fraction = (offset: number, spread: number) => ((seed + offset) % spread) / spread
  const share = (limit: number | null, ratio: number) => (limit ? Math.round(limit * ratio) : Math.round(ratio * 400))

  return {
    period,
    screening: share(plan.screeningQuota, 0.42 + fraction(7, 30) * 0.01),
    triage: share(plan.triageQuota, 0.28 + fraction(13, 40) * 0.01),
    api: share(plan.apiQuota, 0.18 + fraction(29, 50) * 0.01),
    updatedAt: Date.now(),
  }
}

function blankWorkspace(session: { id: string; email: string; name: string }, sample: boolean): WorkspaceRecord {
  const now = new Date().toISOString()
  const domain = session.email.split('@')[1] ?? 'workspace'
  const label = domain.includes('.') ? domain.split('.')[0] : domain
  return {
    id: `ws_${session.id.replace(/[^a-zA-Z0-9]/g, '').slice(-16)}`,
    name: sample ? 'Northgate Branch · KYC Desk' : `${label.charAt(0).toUpperCase()}${label.slice(1)} Workspace`,
    plan: 'standard',
    seats: 5,
    members: [
      { email: session.email, name: session.name, role: 'OWNER', status: 'active', addedAt: now },
      {
        email: 'r.verma@example.gov.in',
        name: 'R. Verma',
        role: 'ADMIN',
        status: 'active',
        addedAt: now,
      },
      {
        email: 'a.iyer@example.gov.in',
        name: 'A. Iyer',
        role: 'ANALYST',
        status: 'active',
        addedAt: now,
      },
      {
        email: 'k.sharma@example.gov.in',
        name: 'K. Sharma',
        role: 'ANALYST',
        status: 'invited',
        addedAt: now,
      },
    ],
    billingEmail: session.email,
    sample,
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Resolve (and on first use provision) the workspace for this session.
 * The id is derived from the session id so it is stable across route bundles.
 */
export function workspaceFor(session: { id: string; email: string; name: string; mode: 'demo' | 'database' }) {
  const state = sharedState()
  const id = `ws_${session.id.replace(/[^a-zA-Z0-9]/g, '').slice(-16)}`
  const existing = state.workspaces.get(id)
  if (existing) return existing

  const workspace = blankWorkspace(session, session.mode === 'demo')
  // Demo visitors land on Standard so the billing screen has something to show;
  // a real deployment starts every new organisation on the free pilot.
  if (session.mode === 'database') {
    workspace.plan = 'pilot'
    workspace.seats = 2
    workspace.members = [
      { email: session.email, name: session.name, role: 'OWNER', status: 'active', addedAt: new Date().toISOString() },
    ]
    workspace.sample = false
  }
  state.workspaces.set(workspace.id, workspace)
  return workspace
}

/**
 * Ephemeral workspace for the public checker.
 *
 * It exists so metering, duplicate detection and rate limiting work without an
 * account, and so nothing about the visitor is persisted. The plan is the free
 * pilot and the members list is empty: there is nobody to invite.
 */
export function guestWorkspace(clientKey: string): WorkspaceRecord {
  const state = sharedState()
  const id = `guest_${createHash('sha256').update(clientKey).digest('hex').slice(0, 16)}`
  const existing = state.workspaces.get(id)
  if (existing) return existing
  const now = new Date().toISOString()
  const workspace: WorkspaceRecord = {
    id,
    name: 'Public document check',
    plan: 'pilot',
    seats: 0,
    members: [],
    billingEmail: null,
    sample: false,
    createdAt: now,
    updatedAt: now,
  }
  state.workspaces.set(id, workspace)
  return workspace
}

export function getWorkspace(id: string): WorkspaceRecord | null {
  return sharedState().workspaces.get(id) ?? null
}

export function saveWorkspace(workspace: WorkspaceRecord) {
  workspace.updatedAt = new Date().toISOString()
  sharedState().workspaces.set(workspace.id, workspace)
  return workspace
}

export function setPlan(workspace: WorkspaceRecord, plan: PlanId) {
  const next = getPlan(plan)
  workspace.plan = next.id
  workspace.seats = next.seats ?? workspace.seats
  return saveWorkspace(workspace)
}

export function addMember(workspace: WorkspaceRecord, member: { email: string; name: string; role: 'ADMIN' | 'ANALYST' | 'VIEWER' }) {
  const plan = getPlan(workspace.plan)
  if (plan.seats !== null && workspace.members.length >= plan.seats) {
    return { ok: false as const, error: `The ${plan.name} plan includes ${plan.seats} seats. Upgrade to add more people.` }
  }
  if (workspace.members.some((existing) => existing.email.toLowerCase() === member.email.toLowerCase())) {
    return { ok: false as const, error: 'That person is already in this workspace.' }
  }
  workspace.members.push({ ...member, status: 'invited', addedAt: new Date().toISOString() })
  saveWorkspace(workspace)
  return { ok: true as const, member }
}

export function removeMember(workspace: WorkspaceRecord, email: string) {
  const target = workspace.members.find((member) => member.email.toLowerCase() === email.toLowerCase())
  if (!target) return { ok: false as const, error: 'Member not found.' }
  if (target.role === 'OWNER') return { ok: false as const, error: 'The workspace owner cannot be removed.' }
  workspace.members = workspace.members.filter((member) => member !== target)
  saveWorkspace(workspace)
  return { ok: true as const }
}

/* ------------------------------------------------------------------ usage */

export function usageFor(workspace: WorkspaceRecord, period = monthKey()): UsageRecord {
  const state = sharedState()
  const key = `${workspace.id}:${period}`
  const existing = state.usage.get(key)
  if (existing) return existing
  const created = workspace.sample ? seededUsage(workspace.id, getPlan(workspace.plan), period) : { period, screening: 0, triage: 0, api: 0, updatedAt: Date.now() }
  state.usage.set(key, created)
  return created
}

export function quotaState(workspace: WorkspaceRecord): QuotaState {
  const plan = getPlan(workspace.plan)
  const usage = usageFor(workspace)

  const line = (kind: UsageKind, label: string, used: number, limit: number | null): QuotaLine => {
    const unlimited = limit === null
    const remaining = limit === null ? null : Math.max(0, limit - used)
    const percent = limit === null || limit === 0 ? null : Math.min(100, Math.round((used / limit) * 100))
    return {
      kind,
      label,
      used,
      limit,
      remaining,
      percent,
      unlimited,
      exceeded: limit !== null && used >= limit,
      warn: limit !== null && used >= limit * 0.8 && used < limit,
    }
  }

  const lines = [
    line('screening', USAGE_LABELS.screening, usage.screening, plan.screeningQuota),
    line('triage', USAGE_LABELS.triage, usage.triage, plan.triageQuota),
    line('api', USAGE_LABELS.api, usage.api, plan.apiQuota),
  ]

  return {
    workspaceId: workspace.id,
    plan,
    period: usage.period,
    lines,
    exceeded: lines.some((item) => item.exceeded),
    warning: lines.some((item) => item.warn),
  }
}

/** Increment a counter. Never throws: metering must not fail a customer request. */
export function recordUsage(workspace: WorkspaceRecord, kind: UsageKind, amount = 1) {
  const usage = usageFor(workspace)
  const plan = getPlan(workspace.plan)
  const limit = kind === 'screening' ? plan.screeningQuota : kind === 'triage' ? plan.triageQuota : plan.apiQuota
  // Count past the limit so support can see the overflow, but never negative.
  usage[kind] = Math.max(0, usage[kind] + amount)
  usage.updatedAt = Date.now()
  sharedState().usage.set(`${workspace.id}:${usage.period}`, usage)
  return { used: usage[kind], limit, allowed: limit === null || usage[kind] <= limit }
}

/**
 * Hard gate used before an expensive operation. Returns the line that blocks
 * so the caller can produce an actionable 402 instead of a generic rejection.
 */
export function checkQuota(workspace: WorkspaceRecord, kind: UsageKind): { ok: true } | { ok: false; line: QuotaLine } {
  const state = quotaState(workspace)
  const line = state.lines.find((item) => item.kind === kind)
  if (!line) return { ok: true }
  if (line.exceeded) return { ok: false, line }
  return { ok: true }
}

/** Rolling 7-day series for the billing chart (deterministic in demo mode). */
export function usageTrend(workspace: WorkspaceRecord) {
  const plan = getPlan(workspace.plan)
  const usage = usageFor(workspace)
  let seed = 0
  for (const char of workspace.id) seed = (seed * 17 + char.charCodeAt(0)) % 9973
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  const weights = [0.82, 1, 1.14, 0.96, 1.08, 0.58, 0.44]
  return days.map((day, index) => {
    const jitter = (((seed + index * 37) % 19) - 9) / 100
    const weight = Math.max(0.25, weights[index] + jitter)
    const scale = usage.screening / 7 / 0.85
    return {
      day,
      screening: Math.round(scale * weight),
      triage: Math.round((plan.triageQuota ? (usage.triage / plan.triageQuota) * 120 : 40) * weight),
      api: Math.round((plan.apiQuota ? (usage.api / plan.apiQuota) * 260 : 80) * weight),
    }
  })
}

/* --------------------------------------------------------------- API keys */

const KEY_PREFIX = 'snl_live'

export const API_SCOPES = ['screen', 'triage', 'cases:read', 'audit:read'] as const
export type ApiScope = (typeof API_SCOPES)[number]

const hashKey = (value: string) => createHash('sha256').update(value).digest('hex')

export function listApiKeys(workspaceId: string) {
  return [...sharedState().apiKeys.values()]
    .filter((key) => key.workspaceId === workspaceId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/** Returns the plaintext token exactly once; only a hash is retained. */
export function createApiKey(input: {
  workspaceId: string
  name: string
  scopes: string[]
  createdBy: string
}): { record: ApiKeyRecord; token: string } {
  const workspace = getWorkspace(input.workspaceId)
  const plan = getPlan(workspace?.plan)
  if (!plan.apiAccess) throw new Error('This plan does not include API access.')

  const secret = randomBytes(24).toString('base64url')
  const token = `${KEY_PREFIX}_${secret}`
  const record: ApiKeyRecord = {
    id: `key_${randomUUID().slice(0, 8)}`,
    workspaceId: input.workspaceId,
    name: input.name.slice(0, 60) || 'Untitled key',
    prefix: KEY_PREFIX,
    last4: secret.slice(-4),
    hash: hashKey(token),
    scopes: input.scopes.length ? input.scopes : ['screen', 'triage'],
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
    revokedAt: null,
    createdBy: input.createdBy,
  }
  sharedState().apiKeys.set(record.id, record)
  return { record, token }
}

export function revokeApiKey(workspaceId: string, id: string) {
  const record = sharedState().apiKeys.get(id)
  if (!record || record.workspaceId !== workspaceId) return null
  record.revokedAt = new Date().toISOString()
  return record
}

export type BearerResult =
  | { ok: true; workspace: WorkspaceRecord; key: ApiKeyRecord }
  | { ok: false; status: number; code: string; message: string }

/** Authenticate an `Authorization: Bearer snl_live_…` header. */
export function authenticateBearer(header: string | null): BearerResult {
  if (!header?.startsWith('Bearer ')) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'Send an Authorization: Bearer <key> header.' }
  }
  const token = header.slice(7).trim()
  if (!token.startsWith(`${KEY_PREFIX}_`)) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'That is not a SENTINEL-ID API key.' }
  }
  const digest = hashKey(token)
  const record = [...sharedState().apiKeys.values()].find((key) => key.hash === digest)
  if (!record) return { ok: false, status: 401, code: 'UNAUTHORIZED', message: 'Unknown API key.' }
  if (record.revokedAt) return { ok: false, status: 401, code: 'KEY_REVOKED', message: 'This API key has been revoked.' }
  const workspace = getWorkspace(record.workspaceId)
  if (!workspace) return { ok: false, status: 401, code: 'WORKSPACE_MISSING', message: 'The workspace for this key no longer exists.' }
  record.lastUsedAt = new Date().toISOString()
  return { ok: true, workspace, key: record }
}

/** Public-safe view of a key (never leaks the hash). */
export function publicKey(record: ApiKeyRecord) {
  return {
    id: record.id,
    name: record.name,
    masked: `${record.prefix}_${'•'.repeat(12)}${record.last4}`,
    scopes: record.scopes,
    createdAt: record.createdAt,
    lastUsedAt: record.lastUsedAt,
    revokedAt: record.revokedAt,
  }
}
