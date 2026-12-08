import Link from 'next/link'
import {
  ArrowRight,
  BadgeCheck,
  BrainCircuit,
  FileSearch,
  Fingerprint,
  GitBranch,
  Lock,
  Mic,
  Route,
  ScanLine,
  ShieldCheck,
} from 'lucide-react'
import { SiteHeader } from '@/components/site-header'
import { SiteFooter } from '@/components/site-footer'
import { TriageConsole } from '@/components/triage-console'
import { DemoEntry } from '@/components/demo-entry'
import { aiStatus } from '@/lib/ai'
import { runtimeConfig } from '@/lib/env'

const PIPELINE = [
  {
    step: '01',
    title: 'Ingest anything messy',
    body: 'A panicked Hindi voice note, a photo of a flooded lane, a phishing SMS, a stack of discharge papers, a passport photo.',
  },
  {
    step: '02',
    title: 'Gemini reads intent',
    body: 'Multimodal Gemini extracts fields, detects language, classifies urgency and translates the situation into English.',
  },
  {
    step: '03',
    title: 'Deterministic checks verify',
    body: 'MRZ check digits, Aadhaar Verhoeff, PAN/EPIC structure, file signatures, date plausibility, pincode and coordinate bounds. No model can override these.',
  },
  {
    step: '04',
    title: 'Evidence fusion decides',
    body: 'Deterministic evidence is the spine, the model is advice. Confidence is capped by what was actually verified.',
  },
  {
    step: '05',
    title: 'A human acts',
    body: 'A dispatch-ready handoff, the right emergency number, and a hash-chained audit event. Every consequential action stays with a person.',
  },
]

const BRIDGES = [
  {
    icon: ShieldCheck,
    title: 'Identity & document bridge',
    copy: 'Officers get an explainable screening of Indian identity documents instead of an opaque pass/fail. Evidence, not vibes.',
    points: [
      'ICAO 9303 passport MRZ check digits verified offline',
      'Aadhaar Verhoeff checksum + secure-QR reconciliation',
      'Every tamper signal surfaced with its reason attached',
    ],
    href: '/sign-in',
    cta: 'Open officer console',
  },
  {
    icon: Mic,
    title: 'Intent & emergency bridge',
    copy: 'A citizen under stress types or photographs something messy and gets a structured action plan, the correct number, and a handoff a responder can act on.',
    points: [
      'Voice-note transcript, SMS forward, photo, paper stack',
      'Hindi / Hinglish / Bengali / English handled',
      'Verified vs. needs-issuer-check stated explicitly',
    ],
    href: '#triage',
    cta: 'Try live triage',
  },
]

const TRUST = [
  {
    icon: Fingerprint,
    title: 'Checks the model cannot override',
    body: 'MRZ check digits, Aadhaar Verhoeff, PAN and EPIC structure, file-signature matching, date plausibility and coordinate bounds run in code, not in a prompt.',
  },
  {
    icon: BrainCircuit,
    title: 'Confidence capped by evidence',
    body: 'The blended score can exceed the deterministic score by at most 12 points. A missing QR or unreadable capture produces manual review, never “genuine”.',
  },
  {
    icon: Lock,
    title: 'Injection-resistant by construction',
    body: 'Uploaded text is labelled as untrusted data in the prompt and rendered as inert text in the UI. The app never takes a consequential action on a model’s word alone.',
  },
  {
    icon: GitBranch,
    title: 'Tamper-evident audit chain',
    body: 'Every screening and triage appends a hash-chained event. Editing or deleting a record breaks verification, and the console shows the result live.',
  },
  {
    icon: FileSearch,
    title: 'Honest degradation',
    body: 'If Gemini is unreachable or a key is missing, the product says so and falls back to a conservative offline engine instead of failing or inventing a verdict.',
  },
  {
    icon: BadgeCheck,
    title: 'Real security posture',
    body: 'Signed sessions, CSRF origin checks, strict CSP, per-user rate limits, strict schemas, magic-byte validation, and no document retention in demo mode.',
  },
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
    <div className="landing">
      <SiteHeader signedIn={signedIn} />

      <section className="hero">
        <div className="hero-inner">
          <div>
            <span className="chip accent">
              <BadgeCheck size={12} aria-hidden="true" /> PromptWars · Google · societal benefit
            </span>
            <h1>
              A universal bridge between human intent and <em>complex systems.</em>
            </h1>
            <p className="hero-lead">
              SENTINEL-ID turns anything a person can capture — a voice note, a photo, a phishing SMS, a messy stack of papers
              — into structured, verified, life-saving action. Gemini reads the intent. Deterministic checks verify it. A
              human makes the call.
            </p>
            <div className="hero-actions">
              <a className="btn primary" href="#triage">
                <Route size={15} aria-hidden="true" /> Try live triage
              </a>
              {signedIn ? (
                <Link className="btn ghost" href="/console">
                  <ScanLine size={15} aria-hidden="true" /> Open console <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : demoLoginEnabled ? (
                <DemoEntry label="Open the officer console" variant="ghost" />
              ) : (
                <Link className="btn ghost" href="/sign-in">
                  <ScanLine size={15} aria-hidden="true" /> Screen a document <ArrowRight size={14} aria-hidden="true" />
                </Link>
              )}
            </div>
            <div className="hero-trust">
              <div>
                <strong>{ai === 'ready' ? 'Gemini live' : 'Offline-safe'}</strong>
                <span>{ai === 'ready' ? 'gemini-2.5-flash' : 'deterministic fallback'}</span>
              </div>
              <div>
                <strong>7</strong>
                <span>checks the model cannot override</span>
              </div>
              <div>
                <strong>0 bytes</strong>
                <span>retained in demo mode</span>
              </div>
            </div>
          </div>

          <TriageConsole anonymous={!signedIn} />
        </div>
      </section>

      <section className="section" id="bridge">
        <div className="section-head">
          <span className="eyebrow">One engine, two hard problems</span>
          <h2>Most AI demos stop at a chat reply. This one stops at a defensible action.</h2>
          <p>
            Two real Indian failure modes share a root cause: unstructured input collides with a rigid system and a human is
            left to guess. SENTINEL-ID bridges both with the same evidence discipline.
          </p>
        </div>
        <div className="bridge-grid">
          {BRIDGES.map((bridge) => (
            <div className="bridge-card" key={bridge.title}>
              <bridge.icon size={22} aria-hidden="true" />
              <h3>{bridge.title}</h3>
              <p>{bridge.copy}</p>
              <ul>
                {bridge.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <Link className="btn ghost sm" href={bridge.href} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                {bridge.cta} <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="pipeline">
        <div className="section-head">
          <span className="eyebrow">How the bridge is built</span>
          <h2>Messy input in. Verified action out. No invented facts in between.</h2>
          <p>
            The pipeline is deliberately boring where it matters: deterministic checks run before and after the model, and the
            fusion stage refuses to let a confident model overstate the evidence.
          </p>
        </div>
        <div className="pipeline">
          {PIPELINE.map((step) => (
            <div className="pipeline-step" key={step.step}>
              <b>{step.step}</b>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="trust">
        <div className="section-head">
          <span className="eyebrow">Why a judge can trust it</span>
          <h2>Safety engineering, not safety theatre.</h2>
          <p>
            For a tool that touches identity and emergencies, an overconfident model is a liability. Every design choice
            assumes the model can be wrong, the input can be adversarial, and the human is accountable.
          </p>
        </div>
        <div className="trust-grid">
          {TRUST.map((item) => (
            <div className="trust-card" key={item.title}>
              <item.icon size={20} aria-hidden="true" />
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="card card-pad" style={{ display: 'grid', gap: 16 }}>
          <span className="eyebrow">Deployment honesty</span>
          <h2 style={{ fontSize: 22 }}>What this prototype does, and what it refuses to pretend</h2>
          <dl className="kv">
            <dt>Mode</dt>
            <dd>
              {config.mode === 'demo'
                ? 'Demo mode — personal data is never persisted.'
                : 'Operational mode — data persisted to the configured Postgres instance.'}
            </dd>
            <dt>Model</dt>
            <dd>
              {ai === 'ready'
                ? `Gemini via ${config.primaryModel}, with automatic fallback and a deterministic engine behind it.`
                : 'No Gemini credential on this instance: triage and screening run on the deterministic engine only.'}
            </dd>
            <dt>Accounts</dt>
            <dd>
              {config.databaseConfigured
                ? 'Better Auth with email/password and Google OAuth on Postgres.'
                : 'Signed, non-persistent demo sessions. Account login activates when DATABASE_URL is configured.'}
            </dd>
            <dt>Never claimed</dt>
            <dd>
              No government registry lookup, no issuer API, no biometric match. Each stays labelled “needs issuer check”
              until a real integration exists.
            </dd>
          </dl>
          <div className="row">
            <a className="btn primary" href="#triage">
              Try it with a real scenario <ArrowRight size={14} aria-hidden="true" />
            </a>
            {signedIn ? (
              <Link className="btn ghost" href="/console">
                Officer console
              </Link>
            ) : demoLoginEnabled ? (
              <DemoEntry label="Officer demo" variant="ghost" />
            ) : (
              <Link className="btn ghost" href="/sign-in">
                Officer console
              </Link>
            )}
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  )
}
