/**
 * Commercial plan catalogue.
 *
 * Everything a customer can buy is declared here once: the marketing page, the
 * billing screen and the API quota gates all read the same object, so a plan
 * cannot be advertised with one limit and enforced with another.
 *
 * Numbers are deliberately explicit rather than "unlimited" everywhere: a
 * quota the UI can render is a quota the operator can defend.
 */

export type PlanId = 'pilot' | 'standard' | 'enterprise'

export type PlanFeature = { label: string; included: boolean; detail?: string }

export type Plan = {
  id: PlanId
  name: string
  tagline: string
  /** Monthly price in USD for the workspace. `null` means "talk to sales". */
  priceMonthly: number | null
  priceAnnualMonthly: number | null
  /** Marketing-only anchor, never used for enforcement. */
  priceNote: string
  seats: number | null
  screeningQuota: number | null
  triageQuota: number | null
  apiQuota: number | null
  apiAccess: boolean
  sso: boolean
  retentionDays: number
  support: string
  audience: string
  highlights: string[]
  features: PlanFeature[]
  cta: 'start' | 'upgrade' | 'sales'
  selfServe: boolean
}

const FEATURE_LABELS = {
  screening: 'Identity & document screening',
  triage: 'Intent triage and dispatch handoff',
  audit: 'Hash-chained audit ledger',
  api: 'REST API and API keys',
  sso: 'SAML / OIDC single sign-on',
  retention: 'Evidence retention',
  residency: 'In-region or on-premise deployment',
  sla: 'Response SLA',
  review: 'Named review committee',
} as const

export const PLANS: Record<PlanId, Plan> = {
  pilot: {
    id: 'pilot',
    name: 'Pilot',
    tagline: 'One team, one workflow, thirty days.',
    priceMonthly: 0,
    priceAnnualMonthly: 0,
    priceNote: 'Free for 30 days',
    seats: 2,
    screeningQuota: 100,
    triageQuota: 300,
    apiQuota: 1_000,
    apiAccess: true,
    sso: false,
    retentionDays: 0,
    support: 'Community and email',
    audience: 'Evaluation and proof-of-value',
    highlights: [
      'Both workflows: screening and triage',
      'Full evidence chain and audit ledger',
      'API access to prove integration fit',
      'No data retained after the session',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: '1,000 calls / month' },
      { label: FEATURE_LABELS.sso, included: false },
      { label: FEATURE_LABELS.retention, included: false, detail: 'Session only' },
      { label: FEATURE_LABELS.residency, included: false },
      { label: FEATURE_LABELS.sla, included: false },
    ],
    cta: 'start',
    selfServe: true,
  },
  standard: {
    id: 'standard',
    name: 'Standard',
    tagline: 'A live desk with an evidence trail.',
    priceMonthly: 790,
    priceAnnualMonthly: 650,
    priceNote: 'per workspace, billed monthly',
    seats: 10,
    screeningQuota: 2_500,
    triageQuota: 10_000,
    apiQuota: 50_000,
    apiAccess: true,
    sso: false,
    retentionDays: 90,
    support: 'Business hours, 1 business day',
    audience: 'Bank branches, hospital intake, control rooms',
    highlights: [
      'Ten seats with named reviewers',
      '2,500 screenings and 10,000 triages monthly',
      '50,000 API calls for queue and CRM integration',
      '90-day evidence retention with export',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: '50,000 calls / month' },
      { label: FEATURE_LABELS.sso, included: false, detail: 'Available on Enterprise' },
      { label: FEATURE_LABELS.retention, included: true, detail: '90 days' },
      { label: FEATURE_LABELS.residency, included: false },
      { label: FEATURE_LABELS.sla, included: true, detail: '1 business day' },
    ],
    cta: 'upgrade',
    selfServe: true,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Your estate, your boundary, your auditor.',
    priceMonthly: null,
    priceAnnualMonthly: null,
    priceNote: 'from $3,200 / month',
    seats: null,
    screeningQuota: null,
    triageQuota: null,
    apiQuota: null,
    apiAccess: true,
    sso: true,
    retentionDays: 365,
    support: 'Named engineer, 4-hour response',
    audience: 'Regulated institutions and state programmes',
    highlights: [
      'Unlimited seats and negotiated volume',
      'Single sign-on, role separation, audit export',
      'In-country or on-premise model deployment',
      'Contractual data-residency and deletion terms',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: 'Negotiated volume' },
      { label: FEATURE_LABELS.sso, included: true },
      { label: FEATURE_LABELS.retention, included: true, detail: 'Configurable, up to 365 days' },
      { label: FEATURE_LABELS.residency, included: true },
      { label: FEATURE_LABELS.sla, included: true, detail: '4 hours' },
    ],
    cta: 'sales',
    selfServe: false,
  },
}

export const PLAN_ORDER: PlanId[] = ['pilot', 'standard', 'enterprise']

export const DEFAULT_PLAN: PlanId = 'pilot'

export function getPlan(id: string | null | undefined): Plan {
  if (id === 'standard' || id === 'enterprise' || id === 'pilot') return PLANS[id]
  return PLANS[DEFAULT_PLAN]
}

/** Annual saving as a whole percentage, for pricing copy. */
export function annualSaving(plan: Plan): number | null {
  if (!plan.priceMonthly || plan.priceAnnualMonthly === null) return null
  return Math.round((1 - plan.priceAnnualMonthly / plan.priceMonthly) * 100)
}

export const SALES_EMAIL = 'sales@sentinel-id.app'

/** Comparison rows for the pricing table, derived from the catalogue. */
export const COMPARISON: Array<{ label: string; values: Record<PlanId, string> }> = [
  { label: 'Seats', values: { pilot: '2', standard: '10', enterprise: 'Unlimited' } },
  { label: 'Screenings / month', values: { pilot: '100', standard: '2,500', enterprise: 'Negotiated' } },
  { label: 'Triages / month', values: { pilot: '300', standard: '10,000', enterprise: 'Negotiated' } },
  { label: 'API calls / month', values: { pilot: '1,000', standard: '50,000', enterprise: 'Negotiated' } },
  { label: 'Evidence retention', values: { pilot: 'Session only', standard: '90 days', enterprise: 'Up to 365 days' } },
  { label: 'Audit ledger export', values: { pilot: 'Yes', standard: 'Yes', enterprise: 'Yes, signed' } },
  { label: 'Single sign-on', values: { pilot: '—', standard: '—', enterprise: 'SAML / OIDC' } },
  { label: 'Deployment', values: { pilot: 'Hosted', standard: 'Hosted', enterprise: 'Hosted, in-region or on-premise' } },
  { label: 'Support', values: { pilot: 'Email', standard: '1 business day', enterprise: '4-hour, named engineer' } },
]
