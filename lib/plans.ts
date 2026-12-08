/**
 * Commercial plan catalogue — India edition.
 *
 * Prices are in Indian rupees, quoted per workspace per month, excluding 18% GST.
 * Everything a customer can buy is declared here once: the marketing page, the
 * pricing page, the billing screen and the API quota gates all read this object,
 * so a plan cannot be advertised with one limit and enforced with another.
 *
 * The ladder is deliberately budget-first: a two-person pilot is free, a branch
 * desk costs less than a single hour of a reviewer's time, and an institution
 * pays per deployment rather than per token.
 */

export type PlanId = 'pilot' | 'standard' | 'institution' | 'enterprise'

export type PlanFeature = { label: string; included: boolean; detail?: string }

export type Plan = {
  id: PlanId
  name: string
  tagline: string
  /** Monthly price in rupees. `null` means "talk to sales". */
  priceMonthly: number | null
  /** Effective monthly price when billed annually. */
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
  /** Who this tier is realistically for, in Indian buyer terms. */
  bestFor: string
}

const FEATURE_LABELS = {
  screening: 'Document screening with forgery checks',
  triage: 'Intent triage with dispatch handoff',
  audit: 'Hash-chained audit ledger',
  api: 'REST API and API keys',
  sso: 'SAML / OIDC single sign-on',
  retention: 'Evidence retention',
  residency: 'In-India or on-premise deployment',
  sla: 'Response SLA',
  review: 'Named review committee',
  plain: 'Plain-language citizen view',
} as const

export const PLANS: Record<PlanId, Plan> = {
  pilot: {
    id: 'pilot',
    name: 'Pilot',
    tagline: 'Ek desk, ek workflow, 30 din.',
    priceMonthly: 0,
    priceAnnualMonthly: 0,
    priceNote: '30 din free · no card',
    seats: 2,
    screeningQuota: 100,
    triageQuota: 300,
    apiQuota: 1_000,
    apiAccess: true,
    sso: false,
    retentionDays: 0,
    support: 'Email (1 business day)',
    audience: 'Trial for one branch desk or one NGO team',
    bestFor: 'A branch officer or NGO volunteer who wants to try it on real cases before asking for a budget.',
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
      { label: FEATURE_LABELS.plain, included: true },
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
    name: 'Desk',
    tagline: 'Ek live branch desk, evidence ke saath.',
    priceMonthly: 499,
    priceAnnualMonthly: 416,
    priceNote: '₹499 / month per workspace',
    seats: 5,
    screeningQuota: 1_500,
    triageQuota: 6_000,
    apiQuota: 25_000,
    apiAccess: true,
    sso: false,
    retentionDays: 90,
    support: 'Email + WhatsApp, next business day',
    audience: 'Bank branch, hospital intake desk, small NGO',
    bestFor: 'A single branch or intake desk that handles 50–70 cases a day and needs a defensible record.',
    highlights: [
      'Five seats with named reviewers',
      '1,500 screenings and 6,000 triages monthly',
      '25,000 API calls for queue or CRM integration',
      '90-day evidence retention with export',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true },
      { label: FEATURE_LABELS.plain, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: '25,000 calls / month' },
      { label: FEATURE_LABELS.sso, included: false, detail: 'Available on Institution' },
      { label: FEATURE_LABELS.retention, included: true, detail: '90 days' },
      { label: FEATURE_LABELS.residency, included: false },
      { label: FEATURE_LABELS.sla, included: true, detail: 'Next business day' },
    ],
    cta: 'upgrade',
    selfServe: true,
  },
  institution: {
    id: 'institution',
    name: 'Institution',
    tagline: 'Poore district ya hospital network ke liye.',
    priceMonthly: 2_499,
    priceAnnualMonthly: 2_082,
    priceNote: '₹2,499 / month per workspace',
    seats: 25,
    screeningQuota: 12_000,
    triageQuota: 40_000,
    apiQuota: 200_000,
    apiAccess: true,
    sso: true,
    retentionDays: 180,
    support: 'Named engineer, 8 business hours',
    audience: 'District control room, hospital chain, NBFC',
    bestFor: 'A district office or hospital network running several desks under one audit obligation.',
    highlights: [
      '25 seats across desks and shifts',
      '12,000 screenings and 40,000 triages monthly',
      'Single sign-on and role separation',
      'Six-month retention with signed audit export',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true, detail: 'Signed export' },
      { label: FEATURE_LABELS.plain, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: '200,000 calls / month' },
      { label: FEATURE_LABELS.sso, included: true },
      { label: FEATURE_LABELS.retention, included: true, detail: '180 days' },
      { label: FEATURE_LABELS.residency, included: true, detail: 'Mumbai / Chennai region' },
      { label: FEATURE_LABELS.sla, included: true, detail: '8 business hours' },
    ],
    cta: 'upgrade',
    selfServe: true,
  },
  enterprise: {
    id: 'enterprise',
    name: 'Sovereign',
    tagline: 'Aapka estate, aapki boundary, aapka auditor.',
    priceMonthly: null,
    priceAnnualMonthly: null,
    priceNote: 'from ₹1,49,000 / year',
    seats: null,
    screeningQuota: null,
    triageQuota: null,
    apiQuota: null,
    apiAccess: true,
    sso: true,
    retentionDays: 365,
    support: 'Named engineer, 4-hour response',
    audience: 'Government department, PSU bank, regulated enterprise',
    bestFor: 'A department or bank that must pass a security audit and keep data inside India.',
    highlights: [
      'Unlimited seats and negotiated volume',
      'In-India or on-premise model endpoint',
      'DPDP Act 2023 support pack and data-flow map',
      'Contractual residency, deletion and audit terms',
    ],
    features: [
      { label: FEATURE_LABELS.screening, included: true },
      { label: FEATURE_LABELS.triage, included: true },
      { label: FEATURE_LABELS.audit, included: true, detail: 'WORM export option' },
      { label: FEATURE_LABELS.plain, included: true },
      { label: FEATURE_LABELS.api, included: true, detail: 'Negotiated volume' },
      { label: FEATURE_LABELS.sso, included: true },
      { label: FEATURE_LABELS.retention, included: true, detail: 'Configurable, up to 365 days' },
      { label: FEATURE_LABELS.residency, included: true, detail: 'On-premise available' },
      { label: FEATURE_LABELS.sla, included: true, detail: '4 hours' },
    ],
    cta: 'sales',
    selfServe: false,
  },
}

export const PLAN_ORDER: PlanId[] = ['pilot', 'standard', 'institution', 'enterprise']

export const DEFAULT_PLAN: PlanId = 'pilot'

/** The plan a self-serve paying customer lands on, for copy and defaults. */
export const RECOMMENDED_PLAN: PlanId = 'standard'

export const SALES_EMAIL = 'sales@sentinel-id.in'
export const SUPPORT_EMAIL = 'support@sentinel-id.in'

/** India-wide pricing convention: quoted exclusive of GST. */
export const TAX_NOTE = 'Prices exclude 18% GST. GSTIN invoice issued on request.'

export function getPlan(id: string | null | undefined): Plan {
  if (id && id in PLANS) return PLANS[id as PlanId]
  return PLANS[DEFAULT_PLAN]
}

/**
 * Rupee formatting with Indian digit grouping (lakh/crore), not Western
 * thousands, because "₹2,49,000" is what an Indian buyer expects to read.
 */
export function formatINR(value: number | null, options: { compact?: boolean } = {}): string {
  if (value === null) return 'Custom'
  if (value === 0) return '₹0'
  if (options.compact && value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(1)} Cr`
  if (options.compact && value >= 100_000) return `₹${(value / 100_000).toFixed(1)} L`
  return `₹${value.toLocaleString('en-IN')}`
}

/** Annual saving as a whole percentage, for pricing copy. */
export function annualSaving(plan: Plan): number | null {
  if (!plan.priceMonthly || plan.priceAnnualMonthly === null) return null
  return Math.round((1 - plan.priceAnnualMonthly / plan.priceMonthly) * 100)
}

/** Annual price actually invoiced (12 × the annual monthly rate). */
export function annualPrice(plan: Plan): number | null {
  if (plan.priceAnnualMonthly === null) return null
  return plan.priceAnnualMonthly * 12
}

/** Per-case cost, used in the ROI line on the pricing page. */
export function perCaseCost(plan: Plan): string | null {
  if (!plan.priceMonthly || !plan.screeningQuota || !plan.triageQuota) return null
  const cases = plan.screeningQuota + plan.triageQuota
  const paise = Math.round((plan.priceMonthly / cases) * 100)
  return `₹${(paise / 100).toFixed(2)}`
}

/** Comparison rows for the pricing table, derived from the catalogue. */
export const COMPARISON: Array<{ label: string; values: Record<PlanId, string> }> = [
  { label: 'Seats', values: { pilot: '2', standard: '5', institution: '25', enterprise: 'Unlimited' } },
  { label: 'Screenings / month', values: { pilot: '100', standard: '1,500', institution: '12,000', enterprise: 'Negotiated' } },
  { label: 'Triages / month', values: { pilot: '300', standard: '6,000', institution: '40,000', enterprise: 'Negotiated' } },
  { label: 'API calls / month', values: { pilot: '1,000', standard: '25,000', institution: '2,00,000', enterprise: 'Negotiated' } },
  { label: 'Evidence retention', values: { pilot: 'Session only', standard: '90 days', institution: '180 days', enterprise: 'Up to 365 days' } },
  { label: 'Audit ledger export', values: { pilot: 'Yes', standard: 'Yes', institution: 'Yes, signed', enterprise: 'Yes, WORM option' } },
  { label: 'Single sign-on', values: { pilot: '—', standard: '—', institution: 'SAML / OIDC', enterprise: 'SAML / OIDC' } },
  { label: 'Deployment region', values: { pilot: 'Shared', standard: 'Shared', institution: 'Mumbai / Chennai', enterprise: 'In-India or on-premise' } },
  { label: 'Support', values: { pilot: 'Email', standard: 'Email + WhatsApp', institution: '8 business hours', enterprise: '4-hour, named engineer' } },
  { label: 'Security-review pack', values: { pilot: 'Public docs', standard: 'On request', institution: 'Included', enterprise: 'Included + DPDP map' } },
]
