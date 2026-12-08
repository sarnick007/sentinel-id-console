import { z } from 'zod'
import { jsonError, jsonOk, isCrossSiteMutation, readJson } from '@/lib/http'
import { getSession } from '@/lib/session'
import { addMember, removeMember, workspaceFor } from '@/lib/workspace'
import { appendAudit } from '@/lib/audit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const inviteSchema = z.object({
  email: z.string().email().max(160),
  name: z.string().max(80).optional(),
  role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']),
})

const removeSchema = z.object({ email: z.string().email().max(160) })

export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to invite a teammate.')

  const parsed = await readJson(request, inviteSchema, 4 * 1024)
  if (!parsed.ok) return parsed.response

  const workspace = workspaceFor(session)
  const caller = workspace.members.find((member) => member.email.toLowerCase() === session.email.toLowerCase())
  if (caller && !['OWNER', 'ADMIN'].includes(caller.role)) {
    return jsonError(403, 'ROLE_FORBIDDEN', 'Only the owner or an admin can invite people.')
  }

  const result = addMember(workspace, {
    email: parsed.data.email.toLowerCase(),
    name: parsed.data.name?.trim() || parsed.data.email.split('@')[0],
    role: parsed.data.role,
  })
  if (!result.ok) return jsonError(409, 'INVITE_REJECTED', result.error)

  appendAudit({ actor: session.id, action: 'MEMBER_INVITED', detail: `${parsed.data.email} as ${parsed.data.role}` })
  return jsonOk({ ok: true, members: workspace.members }, { status: 201 })
}

export async function DELETE(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to manage the team.')

  const parsed = await readJson(request, removeSchema, 2 * 1024)
  if (!parsed.ok) return parsed.response

  const workspace = workspaceFor(session)
  const caller = workspace.members.find((member) => member.email.toLowerCase() === session.email.toLowerCase())
  if (caller && !['OWNER', 'ADMIN'].includes(caller.role)) {
    return jsonError(403, 'ROLE_FORBIDDEN', 'Only the owner or an admin can remove people.')
  }

  const result = removeMember(workspace, parsed.data.email)
  if (!result.ok) return jsonError(409, 'REMOVE_REJECTED', result.error)

  appendAudit({ actor: session.id, action: 'MEMBER_REMOVED', detail: parsed.data.email })
  return jsonOk({ ok: true, members: workspace.members })
}
