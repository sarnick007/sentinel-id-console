import { z } from 'zod'
import { jsonError, jsonOk, isCrossSiteMutation, readJson } from '@/lib/http'
import { getSession } from '@/lib/session'
import { getPlan } from '@/lib/plans'
import { API_SCOPES, createApiKey, listApiKeys, publicKey, revokeApiKey, workspaceFor } from '@/lib/workspace'
import { appendAudit } from '@/lib/audit'
import { checkRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const createSchema = z.object({
  name: z.string().max(60).optional(),
  scopes: z.array(z.enum(API_SCOPES)).max(4).optional(),
})

const revokeSchema = z.object({ id: z.string().min(3).max(80) })

export async function GET() {
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to manage API keys.')
  const workspace = workspaceFor(session)
  return jsonOk({
    keys: listApiKeys(workspace.id).map(publicKey),
    scopes: API_SCOPES,
    apiAccess: getPlan(workspace.plan).apiAccess,
  })
}

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to create an API key.')

  const limit = checkRateLimit(`keys:${session.id}`, 10, 60_000)
  if (!limit.ok) return jsonError(429, 'RATE_LIMITED', 'Too many key operations. Wait a minute and retry.')

  const parsed = await readJson(request, createSchema, 4 * 1024)
  if (!parsed.ok) return parsed.response

  const workspace = workspaceFor(session)
  const plan = getPlan(workspace.plan)
  if (!plan.apiAccess) {
    return jsonError(402, 'PLAN_UPGRADE_REQUIRED', 'API access is not included in your plan.', 'Upgrade to Standard or above.')
  }

  const active = listApiKeys(workspace.id).filter((key) => !key.revokedAt)
  if (active.length >= 10) {
    return jsonError(409, 'KEY_LIMIT', 'This workspace already has 10 active keys.', 'Revoke an unused key first.')
  }

  const created = createApiKey({
    workspaceId: workspace.id,
    name: parsed.data.name ?? 'Default key',
    scopes: parsed.data.scopes ?? ['screen', 'triage'],
    createdBy: session.id,
  })

  appendAudit({ actor: session.id, action: 'API_KEY_CREATED', detail: `${created.record.name} (${created.record.last4})` })

  // The plaintext token is returned exactly once and never stored.
  return jsonOk(
    {
      key: publicKey(created.record),
      token: created.token,
      notice: 'Copy this key now. It is not shown again and only a hash is stored.',
    },
    { status: 201 },
  )
}

export async function DELETE(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to revoke an API key.')

  const parsed = await readJson(request, revokeSchema, 2 * 1024)
  if (!parsed.ok) return parsed.response

  const workspace = workspaceFor(session)
  const revoked = revokeApiKey(workspace.id, parsed.data.id)
  if (!revoked) return jsonError(404, 'KEY_NOT_FOUND', 'That key does not belong to this workspace.')

  appendAudit({ actor: session.id, action: 'API_KEY_REVOKED', detail: revoked.name })
  return jsonOk({ ok: true, key: publicKey(revoked) })
}
