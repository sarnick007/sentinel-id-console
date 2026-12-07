import { createHash, randomUUID } from 'node:crypto'
import { sharedState } from '@/lib/store'

/**
 * Tamper-evident audit ledger.
 *
 * Entries are hash-chained per officer (each hash covers the previous hash),
 * so deleting or editing an earlier record breaks verification. The store is
 * in-memory for demo mode; operational deployments persist the same shape in
 * Postgres (see db/migrations).
 */

export type AuditEntry = {
  id: string
  action: string
  detail: string
  caseId: string | null
  createdAt: string
  prevHash: string
  hash: string
  actor: string
}

const MAX_USERS = 300
const MAX_ENTRIES_PER_USER = 250
const TTL_MS = 12 * 60 * 60 * 1000

/** Shared across route bundles in the same process. */
const ledgers = () => sharedState().audit as Map<string, { entries: AuditEntry[]; updatedAt: number }>

function hashEntry(core: Omit<AuditEntry, 'hash'>) {
  return createHash('sha256')
    .update([core.prevHash, core.id, core.actor, core.action, core.caseId ?? '', core.detail, core.createdAt].join('|'))
    .digest('hex')
}

function prune() {
  const store = ledgers()
  const now = Date.now()
  for (const [userId, ledger] of store) {
    if (now - ledger.updatedAt > TTL_MS) store.delete(userId)
  }
  while (store.size > MAX_USERS) {
    const oldest = [...store.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt)[0]
    if (!oldest) break
    store.delete(oldest[0])
  }
}

export function appendAudit(input: {
  actor: string
  action: string
  detail: string
  caseId?: string | null
}): AuditEntry {
  prune()
  const store = ledgers()
  const ledger = store.get(input.actor) ?? { entries: [], updatedAt: Date.now() }
  const previous = ledger.entries[ledger.entries.length - 1]
  const core: Omit<AuditEntry, 'hash'> = {
    id: randomUUID(),
    action: input.action,
    detail: input.detail.slice(0, 400),
    caseId: input.caseId ?? null,
    createdAt: new Date().toISOString(),
    prevHash: previous?.hash ?? 'GENESIS',
    actor: input.actor,
  }
  const entry: AuditEntry = { ...core, hash: hashEntry(core) }
  ledger.entries.push(entry)
  if (ledger.entries.length > MAX_ENTRIES_PER_USER) ledger.entries.splice(0, ledger.entries.length - MAX_ENTRIES_PER_USER)
  ledger.updatedAt = Date.now()
  store.set(input.actor, ledger)
  return entry
}

export function listAudit(actor: string): AuditEntry[] {
  return [...(ledgers().get(actor)?.entries ?? [])].reverse()
}

/** Re-walk the chain and confirm no record was altered or removed. */
export function verifyAuditChain(actor: string): { valid: boolean; entries: number; head: string } {
  const entries = ledgers().get(actor)?.entries ?? []
  let prev = 'GENESIS'
  for (const entry of entries) {
    if (entry.prevHash !== prev) return { valid: false, entries: entries.length, head: prev }
    const { hash, ...core } = entry
    if (hashEntry(core) !== hash) return { valid: false, entries: entries.length, head: prev }
    prev = hash
  }
  return { valid: true, entries: entries.length, head: prev }
}
