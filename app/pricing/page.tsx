import Link from 'next/link'
import { ArrowRight, Check, Minus, ShieldCheck, Sparkles } from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { getSession } from '@/lib/session'
import { COMPARISON, PLANS, PLAN_ORDER, annualSaving } from '@/lib/plans'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Pricing',
  description:
    'Transparent workspace pricing for SENTINEL-ID. Start free for 30 days, move to Standard when a desk depends on it, or deploy in-region on Enterprise.',
}

const FAQ = [
  {
    q: 'What counts as a screening or a triage?',
    a: 'One screening is one document analysed. One triage is one situation submitted. Failed validation, quota rejections and rate-limited requests are never counted, and the counter is visible in the product before it is enforced.',
  },
  {
    q: 'Is my data used to train models?',
    a: 'No. Uploaded content is processed to produce the response and is not retained on the Pilot plan. Model providers are called through an API and the deployment is configured so that no training opt-in is enabled.',
  },
  {
    q: 'What happens when I hit the plan limit?',
    a: 'The API returns HTTP 402 with a plain-language body naming the limit and the current usage. The console shows the same message with a one-click path to billing. Nothing is silently dropped.',
  },
  {
    q: 'Can this run inside our own network?',
    a: 'Enterprise deployments can be delivered into your cloud account or on-premise, with the model endpoint inside your trust boundary. That is a contractual and technical engagement, not a checkout flow.',
  },
  {
    q: 'Is the output a legal determination?',
    a: 'Never. Every result carries a human-decision-required flag. The product surfaces evidence and recommended next action; it does not certify authenticity, eligibility or wrongdoing.',
  },
]

export default async function PricingPage() {
  const session = await getSession()

  return (
    <div>
      <SiteHeader signedIn={Boolean(session)} />

      <section className="hero-v2" style={{ paddingBottom: 40 }}>
        <div className="wrap">
          <div className="band-head center" style={{ marginBottom: 8 }}>
            <span className="chip accent">
              <Sparkles size={12} aria-hidden="true" /> Pricing
            </span>
            <h2 style={{ fontSize: 'clamp(30px, 4vw, 46px)' }}>Priced per workspace. Not per seat trap.</h2>
            <p>
              Both workflows, the full evidence chain and the audit ledger are included on every plan. You pay for volume
              and retention, not for features that make the product defensible.
            </p>
          </div>
        </div>
      </section>

      <section className="band" style={{ paddingTop: 40 }}>
        <div className="wrap">
          <div className="price-grid">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id]
              const saving = annualSaving(plan)
              return (
                <article className={`price-card ${id === 'standard' ? 'featured' : ''}`} key={id}>
                  {id === 'standard' && <span className="plan-flag">Most chosen</span>}
                  <div className="price-head">
                    <h3>{plan.name}</h3>
                    <p>{plan.tagline}</p>
                  </div>
                  <div className="price-amount">
                    <strong>
                      {plan.priceMonthly === null ? 'Custom' : plan.priceMonthly === 0 ? '$0' : `$${plan.priceMonthly}`}
                    </strong>
                    <span>
                      {plan.priceMonthly === null
                        ? plan.priceNote
                        : plan.priceMonthly === 0
                          ? 'for 30 days'
                          : '/ month per workspace'}
                    </span>
                  </div>
                  <span className="price-note">
                    {saving ? `$${plan.priceAnnualMonthly}/mo billed annually · save ${saving}%` : plan.audience}
                  </span>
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
                    href={plan.selfServe ? '/sign-up' : '/#contact'}
                  >
                    {plan.cta === 'start' ? 'Start free' : plan.cta === 'upgrade' ? 'Start with Standard' : 'Talk to sales'}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                  <p className="muted" style={{ fontSize: 11, lineHeight: 1.5 }}>
                    {plan.support} support · {plan.seats === null ? 'unlimited seats' : `${plan.seats} seats included`}
                  </p>
                </article>
              )
            })}
          </div>

          <table className="compare">
            <thead>
              <tr>
                <th>Compare</th>
                <th>Pilot</th>
                <th>Standard</th>
                <th>Enterprise</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td>{row.values.pilot}</td>
                  <td>{row.values.standard}</td>
                  <td>{row.values.enterprise}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="hero-sub" style={{ marginTop: 16 }}>
            <span>
              <ShieldCheck size={12} aria-hidden="true" /> Prices exclude applicable taxes. Annual billing is invoiced
              upfront.
            </span>
            <span>Volume above 100,000 calls per month is quoted individually.</span>
          </p>
        </div>
      </section>

      <section className="band alt">
        <div className="wrap wrap-narrow">
          <div className="band-head">
            <span className="eyebrow">Questions buyers actually ask</span>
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

      <section className="band">
        <div className="wrap">
          <div className="sales-band">
            <div>
              <span className="eyebrow">Need a security review first?</span>
              <h2>We will fill in your questionnaire.</h2>
              <p>
                Data-flow diagrams, subprocessor list, retention schedule, model-provider boundaries and the exact
                controls in the product — available as a pack for procurement and infosec review.
              </p>
            </div>
            <div className="stack-sm">
              <a className="btn primary block" href="mailto:sales@sentinel-id.app?subject=Security%20review%20pack">
                Request the security pack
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
