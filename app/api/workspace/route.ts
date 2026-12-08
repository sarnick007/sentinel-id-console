import { jsonError, jsonOk } from '@/lib/http'
import { getSession } from '@/lib/session'
import { workspaceSnapshot } from '@/lib/workspace-view'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * One round trip for the billing, team and key screens. Everything returned
 * here is scoped to the caller's own workspace.
 */
export async function GET() {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to view this workspace.')

  const snapshot = workspaceSnapshot(session)
  return jsonOk({
    session: { id: session.id, email: session.email, name: session.name, role: session.role, mode: session.mode },
    ...snapshot,
  })
}

export async function POST() {
  return jsonError(405, 'METHOD_NOT_ALLOWED', 'Use /api/workspace/members, /api/workspace/plan or /api/workspace/keys.')
}
