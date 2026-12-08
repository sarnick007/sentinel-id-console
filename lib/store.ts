/**
 * Process-wide shared store.
 *
 * Next.js bundles each route/page separately, so a plain module-level `Map` is
 * NOT shared between a route handler and a server component — even in the same
 * process. Demo mode relies on shared state (ephemeral session secret, audit
 * chain, rate limits, case store), so everything hangs off `globalThis`.
 */

import type { PlanId } from '@/lib/plans'

type AuditRecord = {
  id: string
  action: string
  detail: string
  caseId: string | null
  createdAt: string
  prevHash: string
  hash: string
  actor: string
}

type CaseRow = {
  id: string
  fileName: string
  fileType: string
  documentType?: string | null
  status: 'REVIEW' | 'ASSIGNED' | 'RESOLVED'
  score: number | null
  verdict: 'GENUINE' | 'LIKELY_FAKE' | 'MANUAL_REVIEW' | null
  createdAt: string
  updatedAt?: string
}

export type WorkspaceRecord = {
  id: string
  name: string
  plan: PlanId
  seats: number
  members: Array<{
    email: string
    name: string
    role: 'OWNER' | 'ADMIN' | 'ANALYST' | 'VIEWER'
    status: 'active' | 'invited'
    addedAt: string
  }>
  billingEmail: string | null
  /** Demo workspaces are pre-filled with sample counters, always labelled in UI. */
  sample?: boolean
  createdAt: string
  updatedAt: string
}

export type UsageRecord = {
  period: string
  screening: number
  triage: number
  api: number
  updatedAt: number
}

export type ApiKeyRecord = {
  id: string
  workspaceId: string
  name: string
  prefix: string
  last4: string
  hash: string
  scopes: string[]
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
  createdBy: string
}

/** File-level forgery memory, scoped per workspace. No file bytes are stored. */
export type ForensicMemory = {
  items: Array<{ hash: string; histogram: number[]; size: number; seenAt: string }>
  updatedAt: number
}

export type SharedState = {
  ephemeralSecret?: string
  workspaces: Map<string, WorkspaceRecord>
  usage: Map<string, UsageRecord>
  apiKeys: Map<string, ApiKeyRecord>
  forensics: Map<string, ForensicMemory>
  /** Set when OCR traineddata cannot be loaded, so repeat calls fail fast. */
  ocrUnavailableUntil?: number
  ocrUnavailableReason?: string
  audit: Map<string, { entries: AuditRecord[]; updatedAt: number }>
  cases: Map<string, { rows: CaseRow[]; updatedAt: number }>
  rate: Map<string, { count: number; resetAt: number }>
}

const KEY = Symbol.for('sentinel-id.shared-state.v1')

export function sharedState(): SharedState {
  const container = globalThis as unknown as Record<symbol, SharedState | undefined>
  let state = container[KEY]
  if (!state) {
    state = {
      audit: new Map(),
      cases: new Map(),
      rate: new Map(),
      workspaces: new Map(),
      usage: new Map(),
      apiKeys: new Map(),
      forensics: new Map(),
    }
    container[KEY] = state
  }
  return state
}
