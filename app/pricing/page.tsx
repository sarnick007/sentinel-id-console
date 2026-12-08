import Link from 'next/link'
import { ArrowRight, Check, IndianRupee, Minus, ShieldCheck, Sparkles } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { getSession } from '@/lib/session'
import {
  COMPARISON,
  PLANS,
  PLAN_ORDER,
  SALES_EMAIL,
  TAX_NOTE,
  annualPrice,
  annualSaving,
  formatINR,
  perCaseCost,
} from '@/lib/plans'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Pricing',
  description:
    'SENTINEL-ID pricing in Indian rupees: free 30-day pilot, ₹499 per desk, ₹2,499 per institution, and sovereign deployment. Excludes 18% GST.',
}

const FAQ = [
  {
    q: 'Ek screening ya triage ka matlab kya hai?',
    a: 'One screening is one document analysed for forgery signals. One triage is one situation turned into a structured action plan. Requests rejected by file-type, size or validation checks are never counted, and the counter is visible in the product before it is enforced.',
  },
  {
    q: 'Kya GST alag hai?',
    a: 'Haan. All prices are exclusive of 18% GST. A GSTIN invoice is issued on request, and government departments can be billed against a purchase order instead of a card.',
  },
  {
    q: 'Budget approval chahiye, card nahi.',
    a: 'Pilot needs no card. For Desk and above we can issue a proforma invoice for your finance team; billing starts only after the invoice is cleared. Nothing is auto-charged in this build — a plan change provisions limits and shows a pending-payment state.',
  },
  {
    q: 'Kya data India mein rehta hai?',
    a: 'Institution workspaces are provisioned in the Mumbai or Chennai region. Sovereign deployments can run inside your own cloud account or on-premise, with the model endpoint inside your trust boundary. The DPDP Act 2023 data-flow map is part of the security pack.',
  },
  {
    q: 'Limit khatam ho gayi to kya hota hai?',
    a: 'The API returns HTTP 402 with a plain-language body naming the limit and current usage, and the console shows the same message with a one-click path to billing. Nothing is silently dropped, and no overage invoice is generated.',
  },
  {
    q: 'Kya yeh legal identity decision deta hai?',
    a: 'Never. Every result carries a human-decision-required flag. The product surfaces forgery evidence and a recommended next action; it does not certify authenticity, eligibility or wrongdoing, and it is not a substitute for an issuer verification.',
  },
]

export default async function PricingPage() {
  const session = await getSession()

  return (
    <div>
      <SiteHeader signedIn={Boolean(session)} />

      <section className="hero-v2" style={{ paddingBottom: 36 }}>
        <div className="wrap">
          <div className="band-head center" style={{ marginBottom: 8 }}>
            <span className="chip accent">
              <IndianRupee size={12} aria-hidden="true" /> Pricing in ₹ · built for Indian budgets
            </span>
            <h2 style={{ fontSize: 'clamp(30px, 4vw, 46px)' }}>Ek desk ki keemat, ek chai se zyada nahi.</h2>
            <p>
              Both workflows, the full forgery evidence chain and the audit ledger are included on every plan. You pay for
              volume and retention — never for the checks that make the result defensible.
            </p>
          </div>
        </div>
      </section>

      <section className="band" style={{ paddingTop: 32 }}>
        <div className="wrap">
          <div className="price-grid four">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id]
              const saving = annualSaving(plan)
              const year = annualPrice(plan)
              const perCase = perCaseCost(plan)
              return (
                <article className={`price-card ${id === 'standard' ? 'featured' : ''}`} key={id}>
                  {id === 'standard' && <span className="plan-flag">Sabse popular</span>}
                  <div className="price-head">
                    <h3>{plan.name}</h3>
                    <p>{plan.tagline}</p>
                  </div>
                  <div className="price-amount">
                    <strong>{plan.priceMonthly === null ? 'Custom' : formatINR(plan.priceMonthly)}</strong>
                    <span>
                      {plan.priceMonthly === null ? plan.priceNote : plan.priceMonthly === 0 ? 'for 30 days' : '/ month'}
                    </span>
                  </div>
                  <span className="price-note">
                    {saving && year
                      ? `${formatINR(plan.priceAnnualMonthly)}/mo billed annually · ${formatINR(year)}/yr · save ${saving}%`
                      : plan.priceMonthly === null
                        ? plan.priceNote
                        : plan.priceNote}
                  </span>
                  <p className="muted" style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                    {perCase ? `${perCase} per case at full volume` : plan.bestFor}
                  </p>
                  <ul className="price-list">
                    {plan.features.map((feature) => (
                      <li key={feature.label} className={feature.included ? '' : 'off'}>
                        {feature.included ? <Check size={13} aria-hidden="true" /> : <Minus size={13} aria-hidden="true" />}
                        <span>
                          {feature.label}
                          {feature.detail ? ` — ${feature.detail}` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    className={`btn ${id === 'standard' ? 'primary' : 'ghost'} block`}
                    href={plan.selfServe ? '/sign-up' : '#contact'}
                  >
                    {plan.cta === 'start' ? 'Start free' : plan.cta === 'upgrade' ? `Choose ${plan.name}` : 'Talk to sales'}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <p className="muted" style={{ fontSize: 11, lineHeight: 1.5 }}>
                    {plan.support} · {plan.seats === null ? 'unlimited seats' : `${plan.seats} seats`}
                  </p>
                </article>
              )
            })}
          </div>

          <div className="compare-wrap">
            <table className="compare">
              <thead>
                <tr>
                  <th>Compare</th>
                  <th>Pilot</th>
                  <th>Desk</th>
                  <th>Institution</th>
                  <th>Sovereign</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>{row.values.pilot}</td>
                    <td>{row.values.standard}</td>
                    <td>{row.values.institution}</td>
                    <td>{row.values.enterprise}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="hero-sub" style={{ marginTop: 16 }}>
            <span>
              <ShieldCheck size={12} aria-hidden="true" /> {TAX_NOTE}
            </span>
            <span>Volume beyond 2,00,000 calls a month is quoted individually.</span>
          </p>
        </div>
      </section>

      <section className="band alt">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">The arithmetic a finance officer will ask for</span>
            <h2>₹499 a month against what the desk costs now.</h2>
          </div>
          <div className="problem-grid">
            {[
              {
                icon: IndianRupee,
                title: 'Desk plan, real numbers',
                body: '1,500 screenings + 6,000 triages a month for ₹499. At full volume that is well under one rupee per case.',
                metric: '≈ ₹0.07 per case',
              },
              {
                icon: Check,
                title: 'Reviewer time saved',
                body: 'A document review that took 8–12 minutes with manual cross-checking is reduced to a review of the evidence panel. Even 2 minutes saved per case pays for the Desk plan several times over.',
                metric: '₹499 ≈ 2 hours of reviewer time',
              },
              {
                icon: ShieldCheck,
                title: 'The cost of one bad case',
                body: 'A single fraudulent KYC approval, or one mis-routed emergency call, costs far more than a year of the Desk plan. The evidence record is what an audit asks for.',
                metric: '1 audit finding ≫ 12 months of Desk',
              },
            ].map((item) => (
              <article className="problem-card" key={item.title}>
                <span className="icon-badge" aria-hidden="true">
                  <item.icon size={17} />
                </span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <span className="metric">{item.metric}</span>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap wrap-narrow">
          <div className="band-head">
            <span className="eyebrow">Sawaal jo har kharidaar poochta hai</span>
            <h2>Procurement notes</h2>
          </div>
          <div className="stack-sm">
            {FAQ.map((item) => (
              <details className="card card-pad" key={item.q}>
                <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>{item.q}</summary>
                <p className="muted" style={{ fontSize: 13, lineHeight: 1.65, marginTop: 10 }}>
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="band alt" id="contact">
        <div className="wrap">
          <div className="sales-band">
            <div>
              <span className="eyebrow">Security review, po or GST invoice?</span>
              <h2>Hum aapka questionnaire bharenge.</h2>
              <p>
                Data-flow diagrams, subprocessor list, retention schedule, model-provider boundaries, DPDP Act 2023
                mapping and the exact controls in the product — as a pack for procurement and infosec review.
              </p>
            </div>
            <div className="stack-sm">
              <a className="btn primary block" href={`mailto:${SALES_EMAIL}?subject=Security%20review%20pack`}>
                Request the security pack
              </a>
              <a className="btn ghost block" href={`mailto:${SALES_EMAIL}?subject=Purchase%20order%20%2F%20proforma%20invoice`}>
                Request a proforma invoice
              </a>
              <Link className="btn ghost block" href="/sign-up">
                Or start free now
              </Link>
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
