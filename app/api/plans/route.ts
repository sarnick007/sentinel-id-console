import { PLANS, PLAN_ORDER, annualSaving } from '@/lib/plans'
import { jsonOk } from '@/lib/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Public plan catalogue. The marketing page renders from this, so pricing can
 * never drift between the site and the billing screen.
 */
export async function GET() {
  return jsonOk({
    currency: 'USD',
    plans: PLAN_ORDER.map((id) => {
      const plan = PLANS[id]
      return {
        id: plan.id,
        name: plan.name,
        tagline: plan.tagline,
        priceMonthly: plan.priceMonthly,
        priceAnnualMonthly: plan.priceAnnualMonthly,
        annualSaving: annualSaving(plan),
        priceNote: plan.priceNote,
        seats: plan.seats,
        screeningQuota: plan.screeningQuota,
        triageQuota: plan.triageQuota,
        apiQuota: plan.apiQuota,
        retentionDays: plan.retentionDays,
        support: plan.support,
        audience: plan.audience,
        highlights: plan.highlights,
        features: plan.features,
        cta: plan.cta,
        selfServe: plan.selfServe,
      }
    }),
  })
}