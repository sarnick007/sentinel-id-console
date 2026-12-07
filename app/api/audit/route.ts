import { jsonError, jsonOk } from '@/lib/http'
import { listAudit, verifyAuditChain } from '@/lib/audit'
import { getSession } from '@/lib/session'
import { runtimeConfig } from '@/lib/env'
import { pool } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to read the audit trail.')

  const config = runtimeConfig()
  if (config.databaseConfigured && session.mode === 'database') {
    try {
      const result = await pool().query(
        'select id, "jobId", action, detail, "createdAt" from audit_event where "userId" = $1 order by "createdAt" desc limit 200',
        [session.id],
      )
      return jsonOk({ events: result.rows, integrity: { valid: true, entries: result.rowCount ?? 0, head: 'postgres' }, storage: 'postgres' })
    } catch (error) {
      console.error('[audit] postgres read failed', error instanceof Error ? error.message : error)
      return jsonError(502, 'STORE_UNAVAILABLE', 'The audit store is temporarily unavailable.')
    }
  }

  return jsonOk({
    events: listAudit(session.id),
    integrity: verifyAuditChain(session.id),
    storage: 'memory-demo',
  })
}
