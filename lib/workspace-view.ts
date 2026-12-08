/**
 * Read model for the customer-facing commercial screens.
 *
 * Kept separate from lib/workspace.ts (which owns writes and gates) so a page
 * can render a workspace without importing anything that mutates state.
 */

import { getPlan, PLANS, annualSaving } from '@/lib/plans'
import { aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'
import type { WorkspaceRecord } from '@/lib/store'
import {
  listApiKeys,
  publicKey,
  quotaState,
  usageFor,
  usageTrend,
  workspaceFor,
} from '@/lib/workspace'

export type WorkspaceRole = WorkspaceRecord['members'][number]['role']

export function workspaceSnapshot(session: { id: string; email: string; name: string; mode: 'demo' | 'database' }) {
  const workspace = workspaceFor(session)
  const plan = getPlan(workspace.plan)
  const quotas = quotaState(workspace)
  const usage = usageFor(workspace)

  return {
    workspace: {
      id: workspace.id,
      name: workspace.name,
      plan: workspace.plan,
      planName: plan.name,
      seats: workspace.seats,
      seatLimit: plan.seats,
      seatsUsed: workspace.members.length,
      billingEmail: workspace.billingEmail,
      sample: Boolean(workspace.sample),
      createdAt: workspace.createdAt,
      retentionDays: plan.retentionDays,
      support: plan.support,
      sso: plan.sso,
    },
    plan,
    plans: Object.values(PLANS).map((item) => ({
      id: item.id,
      name: item.name,
      tagline: item.tagline,
      priceMonthly: item.priceMonthly,
      priceAnnualMonthly: item.priceAnnualMonthly,
      priceNote: item.priceNote,
      saving: annualSaving(item),
      seats: item.seats,
      audience: item.audience,
      highlights: item.highlights,
      cta: item.cta,
      selfServe: item.selfServe,
      current: item.id === workspace.plan,
    })),
    quotas,
    usage,
    trend: usageTrend(workspace),
    members: workspace.members,
    keys: listApiKeys(workspace.id).map(publicKey),
    platform: {
      ai: aiStatus(),
      mode: runtimeConfig().mode,
      apiAccess: plan.apiAccess,
    },
  }
}

export type WorkspaceSnapshot = ReturnType<typeof workspaceSnapshot>
