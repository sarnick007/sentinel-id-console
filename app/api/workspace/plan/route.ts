import { z } from 'zod'
import { jsonError, jsonOk, isCrossSiteMutation, readJson } from '@/lib/http'
import { getSession } from '@/lib/session'
import { DEFAULT_PLAN } from '@/lib/plans'
import { setPlan, workspaceFor } from '@/lib/workspace'
import { appendAudit } from '@/lib/audit'
import { workspaceSnapshot } from '@/lib/workspace-view'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ plan: z.enum(['pilot', 'standard', 'institution', 'enterprise']) })

/**
 * Self-serve plan change.
 *
 * There is no card processor wired into this build, so a change is recorded as
 * a billing intent and the workspace is provisioned immediately in demo mode.
 * In an operational deployment this handler creates a hosted checkout session
 * and the plan only flips after the webhook confirms payment — see
 * docs/SAAS.md, "Billing integration".
 */
export async function POST(request: Request) {
  if (isCrossSiteMutation(request)) return jsonError(403, 'FORBIDDEN_ORIGIN', 'Cross-site request rejected.')
  const session = await getSession()
  if (!session) return jsonError(401, 'UNAUTHORIZED', 'Sign in to change the plan.')

  const parsed = await readJson(request, schema, 4 * 1024)
  if (!parsed.ok) return parsed.response

  const workspace = workspaceFor(session)
  const previous = workspace.plan
  const member = workspace.members.find((item) => item.email.toLowerCase() === session.email.toLowerCase())
  if (member && member.role === 'VIEWER') {
    return jsonError(403, 'ROLE_FORBIDDEN', 'Viewers cannot change the plan.')
  }

  setPlan(workspace, parsed.data.plan)
  appendAudit({
    actor: session.id,
    action: 'PLAN_CHANGED',
    detail: `Plan ${previous} → ${parsed.data.plan}`,
  })

  const snapshot = workspaceSnapshot(session)
  return jsonOk({
    ok: true,
    plan: workspace.plan,
    // Honest: no money moved in this build.
    billing: {
      status: parsed.data.plan === DEFAULT_PLAN ? 'downgraded' : 'pending-payment',
      message:
        parsed.data.plan === 'pilot'
          ? 'Plan limits now apply immediately. Any usage above the free allowance is refused until the next period.'
          : 'Plan limits are active now. A payment link would be issued here by the billing provider.',
    },
    quotas: snapshot.quotas,
    members: snapshot.workspace,
  })
}
