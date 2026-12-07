import { randomUUID } from 'node:crypto'
import { caseSchema, caseUpdateSchema, type CaseStatus, type CaseVerdict } from '@/lib/schemas'
import { appendAudit, listAudit, type AuditEntry } from '@/lib/audit'
import { jsonError, jsonOk, isCrossSiteMutation, readJson } from '@/lib/http'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'
import { pool } from '@/lib/db'
import { sharedState } from '@/lib/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_CASES_PER_USER = 100

type CaseRow = {
  id: string
  fileName: string
  fileType: string
  documentType?: string | null
  status: CaseStatus
  score: number | null
  verdict: CaseVerdict | null
  createdAt: string
  updatedAt?: string
}

type Ledger = { rows: CaseRow[]; updatedAt: number }
const TTL_MS = 12 * 60 * 60 * 1000

/** Shared across route bundles in the same process (demo mode only). */
const memoryCases = () => sharedState().cases as Map<string, Ledger>

function pruneMemory() {
  const store = memoryCases()
  const now = Date.now()
  for (const [key, ledger] of store) if (now - ledger.updatedAt > TTL_MS) store.delete(key)
}

function memoryList(userId: string): CaseRow[] {
  pruneMemory()
  return [...(memoryCases().get(userId)?.rows ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function GET() {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to load the case queue.')

  const config = runtimeConfig()
  if (config.databaseConfigured && session.mode === 'database') {
    try {
      const result = await pool().query<CaseRow>(
        'select id, "fileName", "fileType", "documentType", status, score, verdict, "createdAt", "updatedAt" from document_job where "userId" = $1 order by "updatedAt" desc limit 100',
        [session.id],
      )
      return jsonOk({ cases: result.rows, storage: 'postgres' })
    } catch (error) {
      console.error('[cases] postgres read failed', error instanceof Error ? error.message : error)
      return jsonError(502, 'STORE_UNAVAILABLE', 'The case store is temporarily unavailable.')
    }
  }

  return jsonOk({ cases: memoryList(session.id), storage: 'memory-demo' })
}

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to create a case.')

  const currentUser = session
  const parsed = await readJson(request, caseSchema, 16 * 1024)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  const config = runtimeConfig()
  const row: CaseRow = {
    id: randomUUID(),
    fileName: body.fileName,
    fileType: body.fileType,
    documentType: body.documentType ?? null,
    status: body.status,
    score: body.score ?? null,
    verdict: body.verdict ?? null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  if (config.databaseConfigured && session.mode === 'database') {
    const client = await pool().connect()
    try {
      await client.query('begin')
      await client.query(
        `insert into document_job (id, "userId", "fileName", "fileType", "documentType", status, score, verdict, "documentHash", "createdAt", "updatedAt")
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now(), now())`,
        [row.id, session.id, row.fileName, row.fileType, row.documentType, row.status, row.score, row.verdict, body.documentHash ?? null],
      )
      await client.query('insert into audit_event (id, "userId", "jobId", action, detail) values ($1, $2, $3, $4, $5)', [
        randomUUID(),
        session.id,
        row.id,
        'CASE_CREATED',
        `Screening case created for ${body.documentType ?? 'document'}`,
      ])
      await client.query('commit')
    } catch (error) {
      await client.query('rollback').catch(() => undefined)
      console.error('[cases] postgres write failed', error instanceof Error ? error.message : error)
      return jsonError(502, 'STORE_UNAVAILABLE', 'The case could not be persisted. Retry once the store is healthy.')
    } finally {
      client.release()
    }
    return jsonOk({ case: row }, { status: 201 })
  }

  pruneMemory()
  const ledger = memoryCases().get(currentUser.id) ?? { rows: [], updatedAt: Date.now() }
  ledger.rows.unshift(row)
  if (ledger.rows.length > MAX_CASES_PER_USER) ledger.rows.splice(MAX_CASES_PER_USER)
  ledger.updatedAt = Date.now()
  memoryCases().set(currentUser.id, ledger)
  appendAudit({ actor: currentUser.id, action: 'CASE_CREATED', detail: `Screening case created for ${row.documentType ?? 'document'}`, caseId: row.id })
  return jsonOk({ case: row, storage: 'memory-demo' }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to update a case.')

  const parsed = await readJson(request, caseUpdateSchema, 8 * 1024)
  if (!parsed.ok) return parsed.response
  const { id, status } = parsed.data

  const config = runtimeConfig()
  if (config.databaseConfigured && session.mode === 'database') {
    const result = await pool().query(
      'update document_job set status = $1, "updatedAt" = now() where id = $2 and "userId" = $3 returning id',
      [status, id, session.id],
    )
    if (!result.rowCount) return jsonError(404, 'CASE_NOT_FOUND', 'Case not found for this officer.')
    await pool().query('insert into audit_event (id, "userId", "jobId", action, detail) values ($1, $2, $3, $4, $5)', [
      randomUUID(),
      session.id,
      id,
      'CASE_STATUS_CHANGED',
      `Case status changed to ${status}`,
    ])
    return jsonOk({ ok: true })
  }

  const ledger = memoryCases().get(session.id)
  const row = ledger?.rows.find((item) => item.id === id)
  if (!ledger || !row) return jsonError(404, 'CASE_NOT_FOUND', 'Case not found for this officer.')
  const from = row.status
  row.status = status
  row.updatedAt = new Date().toISOString()
  ledger.updatedAt = Date.now()
  appendAudit({ actor: session.id, action: 'CASE_STATUS_CHANGED', detail: `Case moved ${from} → ${status}`, caseId: id })
  return jsonOk({ ok: true, case: row, storage: 'memory-demo' })
}

/** Audit ledger export with an integrity proof for the pitch demo. */
export async function PUT() {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to export the audit trail.')
  const entries: AuditEntry[] = listAudit(session.id)
  return jsonOk({ entries, storage: runtimeConfig().databaseConfigured && session.mode === 'database' ? 'postgres' : 'memory-demo' })
}
