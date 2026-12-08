import Link from 'next/link'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  ClipboardCheck,
  FileSearch,
  Fingerprint,
  GitBranch,
  HeartPulse,
  Hospital,
  Landmark,
  Lock,
  Route,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Timer,
  Workflow,
  X,
} from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { TriageConsole } from '@/components/triage-console'
import { DemoEntry } from '@/components/demo-entry'
import { aiStatus } from '@/lib/ai'
import { PLANS, PLAN_ORDER, SALES_EMAIL, TAX_NOTE, annualSaving, formatINR, perCaseCost } from '@/lib/plans'
import { runtimeConfig } from '@/lib/env'

const PROBLEMS = [
  {
    icon: HeartPulse,
    title: 'An emergency described in a panic',
    body: 'A voice note in Hinglish, a photo of a flooded lane, a WhatsApp forward with a location pin. The intent is obvious to a person and invisible to a system.',
    detail: 'Result: wrong number called, wrong desk dispatched, minutes lost.',
  },
  {
    icon: FileSearch,
    title: 'A document nobody can read confidently',
    body: 'A passport photo, an Aadhaar card, a driving licence. The reviewer has thirty seconds, no registry access and no way to show why they reached a decision.',
    detail: 'Result: an opaque pass/fail that cannot be defended in audit.',
  },
  {
    icon: Workflow,
    title: 'A model that cannot be trusted alone',
    body: 'Every assistant now produces a confident answer. For identity and emergencies a confident answer that is wrong is worse than no answer at all.',
    detail: 'Result: automation that a compliance officer will never approve.',
  },
]

const FLOW = [
  {
    step: '01',
    title: 'Ingest messy input',
    body: 'Text, photograph, screenshot or document upload — whatever the person actually has.',
  },
  {
    step: '02',
    title: 'Extract structured facts',
    body: 'Language detection, field extraction and intent classification, with a confidence for each.',
  },
  {
    step: '03',
    title: 'Verify deterministically',
    body: 'Check digits, checksums, chronology, file signatures and coordinate bounds run in code, not in a prompt.',
  },
  {
    step: '04',
    title: 'Fuse evidence and cap confidence',
    body: 'The model advises; the deterministic layer decides how much of that advice may be used.',
  },
  {
    step: '05',
    title: 'Hand off to a human',
    body: 'A dispatch-ready plan, the correct number, and an immutable audit event with a reviewer named.',
  },
]

const PILLARS = [
  {
    icon: Fingerprint,
    title: 'File-level forensics, not vibes',
    body: 'JPEG quantisation chains, EXIF editor signatures, PDF incremental revisions, appended payloads and byte-identical resubmission — all read from the file itself, in code.',
  },
  {
    icon: Timer,
    title: 'Confidence capped by evidence',
    body: 'The blended score may exceed the deterministic score by at most twelve points. A missing checksum produces manual review, never “genuine”.',
  },
  {
    icon: Lock,
    title: 'Injection-resistant by construction',
    body: 'Uploaded content is labelled untrusted data and rendered as inert text. No consequential action is ever taken on a model’s word alone.',
  },
  {
    icon: GitBranch,
    title: 'Tamper-evident audit chain',
    body: 'Every screening and triage appends a hash-chained event. Editing or deleting a record breaks verification — and the product shows the check live.',
  },
  {
    icon: Route,
    title: 'Honest degradation',
    body: 'If the assist model is unreachable, the product says so, names the reason, and falls back to a conservative rules engine instead of inventing an answer.',
  },
  {
    icon: BadgeCheck,
    title: 'Security posture you can audit',
    body: 'Signed sessions, origin checks, strict CSP, per-identity rate limits, strict schemas, magic-byte validation and zero document retention on the free plan.',
  },
]

const AUDIENCES = [
  {
    icon: Building2,
    title: 'Bank & NBFC onboarding',
    body: 'Branch staff screen identity documents with a reproducible evidence trail instead of a screenshot in a chat thread.',
    role: 'KYC review desks',
  },
  {
    icon: Hospital,
    title: 'Hospital intake & triage',
    body: 'Messy patient narration, referral papers and conflicting values become a structured intake note and the right escalation.',
    role: 'Emergency departments',
  },
  {
    icon: Landmark,
    title: 'Public service desks',
    body: 'Grievance and relief intake sorted by urgency, with every claim marked verified or explicitly pending an issuer check.',
    role: 'Municipal control rooms',
  },
  {
    icon: ShieldCheck,
    title: 'Trust & safety teams',
    body: 'Fraud narratives, phishing forwards and impersonation reports classified consistently, with a handoff an investigator can act on.',
    role: 'Fraud operations',
  },
]

const TRUST_NOTES = [
  'No fabricated registry lookups',
  'No autonomous verdicts',
  'No document retention by default',
]

export function LandingPage({
  signedIn,
  demoLoginEnabled = false,
}: {
  signedIn: boolean
  demoLoginEnabled?: boolean
}) {
  const ai = aiStatus()
  const config = runtimeConfig()

  return (
    <div>
      <SiteHeader signedIn={signedIn} />

      {/* ------------------------------------------------------------ hero */}
      <section className="hero-v2">
        <div className="wrap hero-grid">
          <div className="reveal">
            <span className="chip accent">
              <Sparkles size={12} aria-hidden="true" /> Evidence-first decision support
            </span>
            <h1>
              Turn messy real-world input into <em>verified action.</em>
            </h1>
            <p className="hero-lead">
              SENTINEL-ID sits between a person under pressure and the system they need to reach. It reads a voice note, a
              photograph or a stack of papers, verifies what can be verified, and returns a structured plan with the
              evidence attached — so a human can act in seconds instead of guessing.
            </p>
            <div className="hero-actions-v2">
              <Link className="btn primary" href="/sign-up">
                Start free <ArrowRight size={14} aria-hidden="true" />
              </Link>
              {signedIn ? (
                <Link className="btn ghost" href="/console">
                  <ScanLine size={15} aria-hidden="true" /> Open workspace
                </Link>
              ) : demoLoginEnabled ? (
                <DemoEntry label="Try a live walkthrough" variant="ghost" />
              ) : (
                <Link className="btn ghost" href="/pricing">
                  See plans
                </Link>
              )}
            </div>
            <div className="hero-sub">
              <span>
                <Check size={12} aria-hidden="true" /> {ai === 'ready' ? 'Assist model connected' : 'Offline-safe demo mode'}
              </span>
              <span>
                <Check size={12} aria-hidden="true" /> Human decision required by design
              </span>
              <span>
                <Check size={12} aria-hidden="true" /> API access on every plan
              </span>
            </div>
          </div>

          <TriageConsole anonymous={!signedIn} />
        </div>
      </section>

      {/* --------------------------------------------------------- citizen */}
      <section className="band" id="citizen" style={{ paddingTop: 40, paddingBottom: 40 }}>
        <div className="wrap">
          <div className="citizen-band">
            <div>
              <span className="chip accent">
                <ShieldCheck size={12} aria-hidden="true" /> Free for anyone · no account
              </span>
              <h2>
                Ordinary logon ke liye bhi. <span className="hindi">आम लोगों के लिए भी।</span>
              </h2>
              <p>
                A citizen, an ASHA worker, a shopkeeper verifying a customer&apos;s ID, or a student checking a
                certificate — anyone can upload a photo and get a plain-language answer about whether the file was edited.
                No sign-up, no jargon, and the same forgery engine the console uses.
              </p>
            </div>
            <div className="stack-sm">
              <Link className="btn primary block" href="/check">
                Check a document free <ArrowRight size={14} aria-hidden="true" />
              </Link>
              <p className="muted" style={{ fontSize: 11.5, lineHeight: 1.55, margin: 0 }}>
                Photo is processed in memory and discarded. Works on a phone browser, in Hindi or English.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- product */}
      <section className="band alt" id="product">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">The gap we close</span>
            <h2>Most AI tools answer. Almost none can be defended.</h2>
            <p>
              An answer is not an action. In identity checks and emergencies, the expensive failure is a confident output
              that nobody can reproduce, audit or override.
            </p>
          </div>

          <div className="problem-grid stagger">
            {PROBLEMS.map((problem) => (
              <article className="problem-card" key={problem.title}>
                <span className="icon-badge" aria-hidden="true">
                  <problem.icon size={17} />
                </span>
                <h3>{problem.title}</h3>
                <p>{problem.body}</p>
                <span className="metric">{problem.detail}</span>
              </article>
            ))}
          </div>

          <div className="pillar-grid" style={{ marginTop: 16 }}>
            {[
              {
                icon: ScanLine,
                title: 'Workflow one — Document screening',
                body: 'An officer uploads a document photo. Deterministic checks run first, the assist model reviews the visual evidence second, and the fusion stage refuses to claim more than the evidence supports. Output: verdict, evidence score, tamper signals, recommended action.',
              },
              {
                icon: Route,
                title: 'Workflow two — Intent triage',
                body: 'A caller types or photographs something messy. The product detects the language, extracts facts and entities, classifies urgency, routes to the correct service, and produces a handoff a responder can act on without re-interviewing anyone.',
              },
              {
                icon: ClipboardCheck,
                title: 'One ledger across both',
                body: 'Both workflows write to the same hash-chained audit ledger. Export it, re-verify it, or show an auditor exactly which evidence produced which recommendation and who approved it.',
              },
            ].map((item) => (
              <article className="pillar" key={item.title}>
                <item.icon size={19} aria-hidden="true" />
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- workflow */}
      <section className="band" id="workflow">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">How it works</span>
            <h2>Five stages, and only one of them is generative.</h2>
            <p>
              Most of the pipeline is deliberately boring: deterministic checks bracket the model on both sides. That is
              what makes the output usable in a regulated process.
            </p>
          </div>

          <div className="flow-grid stagger">
            {FLOW.map((step) => (
              <div className="flow-cell" key={step.step}>
                <b>{step.step}</b>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </div>
            ))}
          </div>

          <div className="sales-band" style={{ marginTop: 18 }}>
            <div>
              <span className="eyebrow">What a reviewer receives</span>
              <h2>Not a score. A case file.</h2>
              <p>
                Every result carries the checks that ran, the fields that could not be read, the claims that were verified
                in code, the claims that still need an issuer, and the exact next action for a named owner.
              </p>
            </div>
            <ul className="sales-points">
              <li>
                <Check size={14} aria-hidden="true" /> Document hash, so the same file always produces the same case
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Per-check pass/fail with the reason attached, never a bare verdict
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Explicit “needs issuer check” for anything the product cannot know
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Machine-readable JSON for the queue, CRM or dispatch system
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- security */}
      <section className="band alt" id="security">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">Security &amp; trust model</span>
            <h2>Safety engineering, not safety theatre.</h2>
            <p>
              Every design choice assumes the model can be wrong, the input can be adversarial, and the human is the one
              who will be asked to justify the decision.
            </p>
          </div>

          <div className="pillar-grid stagger">
            {PILLARS.map((pillar) => (
              <article className="pillar" key={pillar.title}>
                <pillar.icon size={19} aria-hidden="true" />
                <h3>{pillar.title}</h3>
                <p>{pillar.body}</p>
              </article>
            ))}
          </div>

          <div className="hero-sub" style={{ marginTop: 22 }}>
            {TRUST_NOTES.map((note) => (
              <span key={note}>
                <X size={12} aria-hidden="true" /> {note}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- customers */}
      <section className="band" id="customers">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">Who it is for</span>
            <h2>Teams whose answer has to survive a review.</h2>
            <p>
              The product is deliberately narrow: high-volume, high-consequence decisions where a person must stay
              accountable and the reasoning must be reproducible.
            </p>
          </div>

          <div className="pillar-grid stagger">
            {AUDIENCES.map((audience) => (
              <article className="pillar" key={audience.title}>
                <audience.icon size={19} aria-hidden="true" />
                <h3>{audience.title}</h3>
                <p>{audience.body}</p>
                <span className="section-label" style={{ marginTop: 2 }}>
                  {audience.role}
                </span>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- pricing */}
      <section className="band alt" id="pricing">
        <div className="wrap">
          <div className="band-head center">
            <span className="eyebrow">Pricing · in ₹</span>
            <h2>Start free. Pay ₹499 when a desk depends on it.</h2>
            <p>
              Built for Indian budgets: a two-person pilot is free, a branch desk is ₹499 a month, and a district office
              pays ₹2,499. Every plan includes both workflows and the full evidence chain.
            </p>
          </div>

          <div className="price-grid four stagger">
            {PLAN_ORDER.map((id) => {
              const plan = PLANS[id]
              const saving = annualSaving(plan)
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
                      {plan.priceMonthly === null ? plan.priceNote : plan.priceMonthly === 0 ? '30 din free' : '/ month'}
                    </span>
                  </div>
                  <span className="price-note">
                    {saving ? `save ${saving}% on annual billing` : plan.priceMonthly === null ? 'annual contract' : 'no card needed'}
                  </span>
                  <p className="muted" style={{ fontSize: 11.5, lineHeight: 1.5, margin: 0 }}>
                    {perCase ? `${perCase} per case at full volume` : plan.bestFor}
                  </p>
                  <ul className="price-list">
                    {plan.features.slice(0, 6).map((feature) => (
                      <li key={feature.label} className={feature.included ? '' : 'off'}>
                        {feature.included ? <Check size={13} aria-hidden="true" /> : <X size={13} aria-hidden="true" />}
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
                    {plan.cta === 'start' ? 'Start free' : plan.cta === 'upgrade' ? `Choose ${plan.name}` : 'Talk to sales'}
                  </Link>
                </article>
              )
            })}
          </div>

          <p className="hero-sub" style={{ marginTop: 18, justifyContent: 'center' }}>
            <span>
              <Check size={12} aria-hidden="true" /> Full comparison table on the pricing page
            </span>
            <Link href="/pricing" style={{ color: 'var(--accent)' }}>
              Compare plans <ArrowRight size={12} aria-hidden="true" style={{ verticalAlign: '-1px' }} />
            </Link>
            <span>{TAX_NOTE}</span>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------- developers */}
      <section className="band" id="developers">
        <div className="wrap">
          <div className="band-head">
            <span className="eyebrow">Developers</span>
            <h2>The bridge is an API, not a screenshot.</h2>
            <p>
              Create a workspace key in billing and call the same engine the console uses. Quotas, scopes and the audit
              ledger apply identically, so a prototype integration becomes a production one without a rewrite.
            </p>
          </div>

          <div className="sales-band" style={{ alignItems: 'start' }}>
            <div className="code-block">
              <em># triage: messy input in, structured plan out</em>
              {'\n'}curl -X POST https://your-deployment/api/triage \{'\n'}
              {'  '}-H <b>&quot;Authorization: Bearer snl_live_…&quot;</b> \{'\n'}
              {'  '}-F <b>&apos;message=chest pain, cannot breathe, near Howrah station&apos;</b>
              {'\n\n'}
              <em># → severity, routing, verified claims, handoff</em>
            </div>
            <ul className="sales-points">
              <li>
                <Check size={14} aria-hidden="true" /> Scoped keys — <code>screen</code>, <code>triage</code>,{' '}
                <code>cases:read</code>, <code>audit:read</code>
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Hard quota enforcement with an actionable <code>402</code> body
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Keys are stored as hashes and shown exactly once
              </li>
              <li>
                <Check size={14} aria-hidden="true" /> Same origin checks, rate limits and schemas as the product UI
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- contact */}
      <section className="band alt" id="contact">
        <div className="wrap">
          <div className="sales-band">
            <div>
              <span className="eyebrow">Talk to us</span>
              <h2>Bring one real decision to the call.</h2>
              <p>
                The fastest evaluation is not a slide deck. Send one anonymised case your team currently handles by hand
                and we will walk through how the engine would structure it, what it can verify, and what it will refuse to
                claim.
              </p>
            </div>
            <div className="stack-sm">
              <a className="btn primary block" href={`mailto:${SALES_EMAIL}?subject=SENTINEL-ID%20evaluation`}>
                Book an evaluation <ArrowRight size={14} aria-hidden="true" />
              </a>
              <Link className="btn ghost block" href="/sign-up">
                Create a free workspace
              </Link>
              <p className="muted" style={{ fontSize: 11.5, lineHeight: 1.55 }}>
                Pilot workspaces are provisioned instantly. Sovereign deployments require a security review and a named
                data-protection contact before any real documents are processed.
              </p>
            </div>
          </div>

          <p className="section-label" style={{ marginTop: 20, letterSpacing: '0.1em' }}>
            {config.mode === 'demo'
              ? 'This instance is running in demo mode — uploads are processed in memory and never persisted.'
              : 'Operational instance — case data is persisted to the configured store.'}
          </p>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
