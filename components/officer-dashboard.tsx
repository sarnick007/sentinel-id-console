'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ReasoningPanel } from '@/components/reasoning-panel'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardList,
  Cpu,
  FileText,
  History,
  Loader2,
  LogOut,
  Menu,
  RefreshCw,
  CreditCard,
  Route,
  ScanLine,
  Settings,
  ShieldCheck,
  ShieldQuestion,
  UploadCloud,
  UserCog,
  X,
  XCircle,
} from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { TriageConsole } from '@/components/triage-console'
import { BillingConsole } from '@/components/billing-console'
import type { WorkspaceSnapshot } from '@/lib/workspace-view'
import { ThemeToggle } from '@/components/theme-toggle'
import type {
  AuditRecord,
  CaseRecord,
  DeploymentInfo,
  DocumentType,
  ScreeningResult,
  SessionInfo,
} from '@/lib/types'

const MAX_UPLOAD = 10 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

type View = 'screen' | 'triage' | 'queue' | 'audit' | 'billing' | 'team' | 'settings'

type DocumentMeta = { label: string; short: string; helper: string; signals: string[] }

const DOCUMENTS: Record<DocumentType, DocumentMeta> = {
  passport: {
    label: 'Passport',
    short: 'PASSPORT',
    helper: 'MRZ check digits, biographic page consistency, portrait and print artefacts.',
    signals: ['ICAO 9303 MRZ check digits', 'VIZ vs. MRZ reconciliation', 'Portrait and laminate anomalies'],
  },
  aadhaar: {
    label: 'Aadhaar card',
    short: 'AADHAAR / UIDAI',
    helper: 'UIDAI issuer context, 12-digit Verhoeff checksum, secure-QR reconciliation.',
    signals: ['Verhoeff checksum', 'Secure QR vs. visible fields', 'Typography and layout consistency'],
  },
  'driving-license': {
    label: 'Driving licence',
    short: 'DRIVING LICENCE',
    helper: 'Licence number, RTO issuer, validity chronology, security pattern.',
    signals: ['Licence number structure', 'Issue / expiry chronology', 'Security pattern anomalies'],
  },
  'voter-id': {
    label: 'Voter ID card',
    short: 'EPIC / VOTER ID',
    helper: 'EPIC identifier, Election Commission issuer, portrait and layout.',
    signals: ['EPIC identifier structure', 'ECI issuer evidence', 'Portrait and layout anomalies'],
  },
  'pan-card': {
    label: 'PAN card',
    short: 'PAN CARD',
    helper: 'PAN format integrity, name/date alignment, print-layer artefacts.',
    signals: ['PAN format AAAAA9999A', 'Name and date consistency', 'Print and tamper artefacts'],
  },
  'national-id': {
    label: 'National ID',
    short: 'NATIONAL ID',
    helper: 'Identity number, issuer, portrait, and machine-readable evidence.',
    signals: ['Identity number structure', 'Issuer consistency', 'Machine-readable fields'],
  },
  'residence-permit': {
    label: 'Residence permit',
    short: 'RESIDENCE PERMIT',
    helper: 'Permit number, validity chronology, portrait and security features.',
    signals: ['Permit number structure', 'Validity date consistency', 'Security feature anomalies'],
  },
  other: {
    label: 'Other government ID',
    short: 'OTHER ID',
    helper: 'Generic forensics for unsupported formats; never scored as genuine.',
    signals: ['Visual consistency', 'Field alignment', 'Tamper signal scan'],
  },
}

/** Synthetic, clearly-labelled demo captures so reviewers can try the engine instantly. */
const SAMPLES: Array<{ label: string; path: string; documentType: DocumentType; note: string }> = [
  {
    label: 'Specimen passport',
    path: '/samples/demo-passport.jpg',
    documentType: 'passport',
    note: 'Valid ICAO 9303 MRZ with matching printed dates',
  },
  {
    label: 'Specimen PAN card',
    path: '/samples/demo-pan.jpg',
    documentType: 'pan-card',
    note: 'Correct PAN structure, no issuer QR',
  },
  {
    label: 'Messy medical papers',
    path: '/samples/demo-medical.jpg',
    documentType: 'other',
    note: 'Discharge summary with conflicting creatinine values',
  },
]

const NAV: Array<{ id: View; label: string; icon: typeof ScanLine }> = [
  { id: 'screen', label: 'Screen document', icon: ScanLine },
  { id: 'triage', label: 'Intent triage', icon: Route },
  { id: 'queue', label: 'Case queue', icon: ClipboardList },
  { id: 'audit', label: 'Audit trail', icon: History },
  { id: 'billing', label: 'Billing & usage', icon: CreditCard },
  { id: 'team', label: 'Team & API', icon: UserCog },
  { id: 'settings', label: 'Settings', icon: Settings },
]

function signatureMatches(header: Uint8Array, type: string): boolean {
  if (type === 'image/jpeg') return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff
  if (type === 'image/png') return header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47
  if (type === 'image/webp') {
    return (
      header[0] === 0x52 &&
      header[1] === 0x49 &&
      header[2] === 0x46 &&
      header[3] === 0x46 &&
      header[8] === 0x57 &&
      header[9] === 0x45 &&
      header[10] === 0x42 &&
      header[11] === 0x50
    )
  }
  if (type === 'application/pdf') return new TextDecoder().decode(header.slice(0, 5)) === '%PDF-'
  return false
}

function ratio(a: number, b: number) {
  if (!b) return 0
  return Math.round((a / b) * 100)
}

export function OfficerDashboard({
  user,
  deployment,
  workspace,
}: {
  user: SessionInfo
  deployment: DeploymentInfo
  workspace: WorkspaceSnapshot
}) {
  const [view, setView] = useState<View>('screen')
  const [railOpen, setRailOpen] = useState(false)

  const [documentType, setDocumentType] = useState<DocumentType>('passport')
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [screening, setScreening] = useState(false)
  const [result, setResult] = useState<ScreeningResult | null>(null)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState<'warn' | 'error'>('warn')

  const [cases, setCases] = useState<CaseRecord[]>([])
  const [audit, setAudit] = useState<AuditRecord[]>([])
  const [integrity, setIntegrity] = useState<{ valid: boolean; entries: number; head: string } | null>(null)
  const [loading, setLoading] = useState<'cases' | 'audit' | null>(null)
  const [latencies, setLatencies] = useState<number[]>([])
  const [samplesOpen, setSamplesOpen] = useState(false)
  const [demoLogin, setDemoLogin] = useState(deployment.demoLoginEnabled)
  const inputRef = useRef<HTMLInputElement>(null)
  const liveRef = useRef<HTMLParagraphElement>(null)

  const aiReady = deployment.aiConfigured

  function announce(message: string, tone: 'warn' | 'error' = 'warn') {
    setNotice(message)
    setNoticeTone(tone)
  }

  const pickFile = useCallback(async (next: File | null) => {
    setNotice('')
    if (!next) return
    if (next.size === 0 || next.size > MAX_UPLOAD) {
      announce('File must be between 1 byte and 10 MB.', 'error')
      return
    }
    if (!ALLOWED.has(next.type)) {
      announce('Only JPEG, PNG, WebP or PDF files are accepted.', 'error')
      return
    }
    const header = new Uint8Array(await next.slice(0, 16).arrayBuffer())
    if (!signatureMatches(header, next.type)) {
      announce('The file signature does not match a supported document format.', 'error')
      return
    }
    setFile(next)
    setResult(null)
  }, [])

  const loadCases = useCallback(async () => {
    setLoading('cases')
    try {
      const response = await fetch('/api/cases', { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Unable to load the case queue.')
      setCases(Array.isArray(data?.cases) ? data.cases : [])
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Unable to load the case queue.', 'error')
    } finally {
      setLoading(null)
    }
  }, [])

  const loadAudit = useCallback(async () => {
    setLoading('audit')
    try {
      const response = await fetch('/api/audit', { cache: 'no-store' })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Unable to load the audit trail.')
      setAudit(Array.isArray(data?.events) ? data.events : [])
      setIntegrity(data?.integrity ?? null)
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Unable to load the audit trail.', 'error')
    } finally {
      setLoading(null)
    }
  }, [])

  useEffect(() => {
    if (view === 'queue') void loadCases()
    if (view === 'audit') void loadAudit()
    if (view === 'settings') void loadCases()
  }, [view, loadCases, loadAudit])

  useEffect(() => {
    if (!railOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setRailOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [railOpen])

  async function loadSample(sample: (typeof SAMPLES)[number]) {
    setNotice('')
    setSamplesOpen(false)
    try {
      const response = await fetch(sample.path, { cache: 'no-store' })
      if (!response.ok) throw new Error('Sample file could not be loaded.')
      const blob = await response.blob()
      const name = sample.path.split('/').pop() ?? 'sample.jpg'
      const next = new File([blob], name, { type: 'image/jpeg' })
      setDocumentType(sample.documentType)
      setFile(next)
      setResult(null)
      announce(`Loaded "${sample.label}" and set the document type. Run screening to see the evidence chain.`)
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Sample file could not be loaded.', 'error')
    }
  }

  async function runScreening() {
    if (!file) {
      announce(`Choose a ${DOCUMENTS[documentType].label} file first.`)
      return
    }
    setScreening(true)
    setResult(null)
    setNotice('')
    const started = performance.now()
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('documentType', documentType)
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 95_000)
      const response = await fetch('/api/analyze', { method: 'POST', body, signal: controller.signal })
      window.clearTimeout(timer)
      const data = await response.json().catch(() => null)
      if (!response.ok || !data || typeof data.confidence !== 'number') {
        throw new Error(data?.error ?? `Screening failed (HTTP ${response.status}).`)
      }
      setResult(data as ScreeningResult)
      setLatencies((current) => [...current.slice(-19), Math.round(performance.now() - started)])

      // Await the case write so a failure is visible instead of silent.
      try {
        const caseResponse = await fetch('/api/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name.slice(0, 120),
            fileType: file.type,
            documentType,
            status: 'REVIEW',
            score: Math.round(data.confidence),
            verdict: data.verdict,
            documentHash: data.documentHashFull,
          }),
        })
        if (!caseResponse.ok) {
          const caseError = await caseResponse.json().catch(() => null)
          announce(
            `Screening finished, but the case could not be added to the queue: ${caseError?.error ?? `HTTP ${caseResponse.status}`}`,
          )
        }
      } catch {
        announce('Screening finished, but the case could not be saved to the queue. The result above is still valid.')
      }
    } catch (error) {
      announce(
        error instanceof DOMException && error.name === 'AbortError'
          ? 'Screening timed out. Refer the document for manual inspection or retry.'
          : error instanceof Error
            ? error.message
            : 'Screening could not be completed.',
        'error',
      )
    } finally {
      setScreening(false)
    }
  }

  async function updateCase(id: string, status: CaseRecord['status']) {
    setNotice('')
    try {
      const response = await fetch('/api/cases', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'Case update failed.')
      setCases((current) => current.map((item) => (item.id === id ? { ...item, status } : item)))
      announce(`Case moved to ${status} and written to the audit chain.`)
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Case update failed.', 'error')
    }
  }

  async function signOut() {
    try {
      if (user.mode === 'demo') await fetch('/api/session/demo', { method: 'DELETE' })
      else await authClient.signOut()
    } catch {
      /* the redirect below still ends the local session */
    } finally {
      window.location.href = '/sign-in'
    }
  }

  const metrics = useMemo(() => {
    const today = new Date().toDateString()
    const sorted = [...latencies].sort((a, b) => a - b)
    return {
      today: cases.filter((item) => new Date(item.createdAt).toDateString() === today).length,
      review: cases.filter((item) => item.status === 'REVIEW').length,
      resolved: cases.filter((item) => item.status === 'RESOLVED').length,
      median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null,
      total: cases.length,
    }
  }, [cases, latencies])

  const documentMeta = DOCUMENTS[documentType]
  const riskTone = result ? (result.riskLevel === 'HIGH' ? 'danger' : result.riskLevel === 'REVIEW' ? 'warn' : 'accent') : 'accent'

  return (
    <div className="console">
      <aside className={`console-rail ${railOpen ? 'open' : ''}`} aria-label="Console navigation">
        <div className="rail-brand">
          <span className="brand-mark" aria-hidden="true">
            <ShieldCheck size={16} />
          </span>
          <div>
            <b style={{ fontSize: 13, letterSpacing: '0.02em' }}>{workspace.workspace.name}</b>
            <small style={{ display: 'block', fontSize: 9, letterSpacing: '0.14em', color: 'var(--muted)' }}>
              {workspace.workspace.planName.toUpperCase()} · SENTINEL-ID
            </small>
          </div>
          <button
            className="icon-btn"
            style={{ marginLeft: 'auto' }}
            onClick={() => setRailOpen(false)}
            aria-label="Close navigation"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <nav className="rail-nav" aria-label="Workspace sections">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={view === id ? 'active' : ''}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => {
                setView(id)
                setRailOpen(false)
                setNotice('')
              }}
            >
              <Icon size={15} /> {label}
              {id === 'queue' && metrics.review > 0 && <b>{metrics.review}</b>}
            </button>
          ))}
        </nav>

        <div className="rail-foot">
          <div className="rail-status">
            <span className="row" style={{ gap: 6 }}>
              <span
                className={`dot ${aiReady ? 'live' : ''}`}
                style={aiReady ? undefined : { background: 'var(--amber)', boxShadow: 'none' }}
              />
              {deployment.mode === 'demo' ? 'DEMO MODE' : 'OPERATIONAL'}
            </span>
            <span>
              MODEL <strong>{aiReady ? 'ASSIST MODEL LIVE' : 'OFFLINE ENGINE'}</strong>
            </span>
            <span>
              STORAGE <strong>{deployment.databaseConfigured ? 'POSTGRES' : 'IN MEMORY'}</strong>
            </span>
            <span>
              PLAN <strong>{workspace.workspace.planName.toUpperCase()}</strong>
            </span>
          </div>
          <div className="rail-user">
            <span className="avatar">{(user.name || user.email).slice(0, 2).toUpperCase()}</span>
            <div>
              <b style={{ fontSize: 12, display: 'block' }}>{user.name}</b>
              <span title={user.email}>{user.email}</span>
            </div>
          </div>
          <button type="button" className="btn ghost sm block" onClick={() => void signOut()}>
            <LogOut size={13} /> Sign out
          </button>
        </div>
      </aside>

      {railOpen && (
        <button type="button" className="rail-backdrop" aria-label="Close navigation" onClick={() => setRailOpen(false)} />
      )}

      <main className="console-main">
        <header className="console-top">
          <button className="icon-btn mobile-bar" onClick={() => setRailOpen(true)} aria-label="Open navigation">
            <Menu size={17} />
          </button>
          <div>
            <span className="section-label">{NAV.find((item) => item.id === view)?.label}</span>
            <h1>
              {view === 'screen' && 'Document screening'}
              {view === 'triage' && 'Intent triage'}
              {view === 'queue' && 'Case queue'}
              {view === 'audit' && 'Audit trail'}
              {view === 'billing' && 'Billing & usage'}
              {view === 'team' && 'Team & API'}
              {view === 'settings' && 'Settings'}
            </h1>
          </div>
          <div className="top-actions">
            <span
              className={`chip ${aiReady ? 'accent' : 'warn'}`}
              title={aiReady ? 'An assist model is configured on this deployment' : 'No assist-model credential — deterministic engine only'}
            >
              <Activity size={11} /> {aiReady ? 'Assist model live' : 'Offline engine'}
            </span>
            <span
              className={`chip ${workspace.quotas.exceeded ? 'danger' : workspace.quotas.warning ? 'warn' : ''}`}
              title="Plan allowance used this billing period"
            >
              <CreditCard size={11} /> {workspace.workspace.planName}
              {workspace.quotas.exceeded ? ' · limit reached' : workspace.quotas.warning ? ' · near limit' : ''}
            </span>
            <ThemeToggle compact />
          </div>
        </header>

        <div className="console-body">
          {notice && (
            <p className={`banner ${noticeTone}`} role={noticeTone === 'error' ? 'alert' : 'status'} ref={liveRef}>
              <AlertTriangle size={14} style={{ flex: 'none', marginTop: 2 }} /> {notice}
            </p>
          )}

          {view === 'screen' && (
            <div className="pane" key="view-screen">
              <div className="page-intro">
                <span className="eyebrow">Evidence-first screening</span>
                <h2>Turn a document photo into a defensible review.</h2>
                <p>
                  Deterministic checks run first; the assist model reviews the visual evidence second; the fusion stage refuses to
                  claim more than the evidence supports. Uploads are processed in memory and discarded with the response.
                </p>
              </div>

              <div className="screen-grid">
                <section className="card card-pad">
                  <div className="card-head">
                    <div>
                      <span className="section-label">01 / Capture</span>
                      <h3>Start a screening</h3>
                    </div>
                    <span className="chip">JPG · PNG · WEBP · PDF ≤ 10 MB</span>
                  </div>

                  <div className="sample-row" style={{ marginBottom: 14 }}>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => setSamplesOpen((value) => !value)}
                      aria-expanded={samplesOpen}
                      aria-controls="sample-list"
                    >
                      <FileText size={13} /> {samplesOpen ? 'Hide sample captures' : 'Use a sample capture'}
                    </button>
                    <span className="section-label" style={{ alignSelf: 'center' }}>
                      synthetic · safe to upload
                    </span>
                  </div>
                  {samplesOpen && (
                    <div id="sample-list" className="table" style={{ marginBottom: 14 }}>
                      {SAMPLES.map((sample) => (
                        <div className="table-row" key={sample.path} style={{ gridTemplateColumns: '1fr auto' }}>
                          <span>
                            <b>{sample.label}</b>
                            <small>{sample.note}</small>
                          </span>
                          <button type="button" className="btn ghost sm" onClick={() => void loadSample(sample)}>
                            Load
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <label className="field" htmlFor="doc-type" style={{ marginBottom: 10 }}>
                    <span>Document type</span>
                    <select
                      id="doc-type"
                      className="select"
                      value={documentType}
                      onChange={(event) => {
                        setDocumentType(event.target.value as DocumentType)
                        setFile(null)
                        setResult(null)
                        setNotice('')
                      }}
                    >
                      {Object.entries(DOCUMENTS).map(([value, meta]) => (
                        <option key={value} value={value}>
                          {meta.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="muted" style={{ fontSize: 12, marginBottom: 14 }}>
                    {documentMeta.helper}
                  </p>

                  <div
                    className={`dropzone ${dragging ? 'dragging' : ''}`}
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(event) => {
                      event.preventDefault()
                      setDragging(true)
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault()
                      setDragging(false)
                      void pickFile(event.dataTransfer.files?.[0] ?? null)
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        inputRef.current?.click()
                      }
                    }}
                    aria-label="Choose a document to screen"
                  >
                    <input
                      ref={inputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(event) => void pickFile(event.target.files?.[0] ?? null)}
                      tabIndex={-1}
                    />
                    <UploadCloud size={26} aria-hidden="true" />
                    <strong>{file ? file.name : 'Drop a file or click to browse'}</strong>
                    <span>
                      {file
                        ? `${(file.size / 1024 / 1024).toFixed(2)} MB · ${file.type}`
                        : `${documentMeta.label} · photo, screenshot or PDF`}
                    </span>
                  </div>

                  <div className="spread" style={{ marginTop: 16 }}>
                    <span className="section-label">Processed in memory · no retention in demo mode</span>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => void runScreening()}
                      disabled={!file || screening}
                    >
                      {screening ? <Loader2 size={15} className="spin" /> : <ArrowRight size={15} />}
                      {screening ? 'Screening…' : 'Run screening'}
                    </button>
                  </div>
                </section>

                <section className="card card-pad">
                  <div className="card-head">
                    <div>
                      <span className="section-label">02 / Checks applied</span>
                      <h3>{documentMeta.short}</h3>
                    </div>
                  </div>
                  <ul className="check-list">
                    {documentMeta.signals.map((signal) => (
                      <li key={signal}>
                        <Check size={13} aria-hidden="true" />
                        <span>{signal}</span>
                        <em>code + model</em>
                      </li>
                    ))}
                  </ul>
                  <hr className="rule" />
                  <p className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
                    Screenshots, cropped captures, missing issuer context and unreadable text always route to manual review.
                    A visible QR code is decoded for reconciliation, never treated as proof of authenticity.
                  </p>
                </section>
              </div>

              {result && (
                <section className="card card-pad pane" aria-live="polite">
                  <div className="verdict-head">
                    <div
                      className="score-ring"
                      style={{ ['--score-rotation' as string]: `${Math.round((result.confidence / 100) * 360)}deg` }}
                    >
                      <strong>{result.confidence}</strong>
                      <span>evidence</span>
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <span className="row" style={{ gap: 6, marginBottom: 8 }}>
                        <span className={`chip ${result.verdict === 'LIKELY_FAKE' ? 'danger' : result.verdict === 'GENUINE' ? 'accent' : 'warn'}`}>
                          {result.verdict.replaceAll('_', ' ')}
                        </span>
                        <span className={`chip ${riskTone}`}>
                          risk {result.riskLevel} · {result.riskScore}/100
                        </span>
                        <span className="chip">{result.model}</span>
                        <span className="chip">{result.latencyMs ?? 0} ms</span>
                      </span>
                      <h3>{documentMeta.label} screening result</h3>
                      <p>{result.summary}</p>
                    </div>
                  </div>

                  {result.layman && (
                    <div className="layman-strip pane-card" style={{ marginTop: 4 }}>
                      <h4>{result.layman.headline}</h4>
                      <p>
                        <b>Next step:</b> {result.layman.nextStep}
                      </p>
                    </div>
                  )}

                  <div style={{ marginTop: 16 }}>
                    <ReasoningPanel result={result} />
                  </div>

                  {result.forensics && (
                    <div className="pane-card" style={{ marginTop: 16 }}>
                      <div className="forensic-head">
                        <div>
                          <span className="section-label">File forensics · model-independent</span>
                          <h4 style={{ margin: '4px 0 0', fontSize: 14 }}>
                            {result.forensics.techniques.length
                              ? result.forensics.techniques.join(' · ')
                              : 'No forgery technique detected'}
                          </h4>
                        </div>
                        <span className={`forensic-band ${result.forensics.band}`}>
                          {result.forensics.band === 'clean'
                            ? 'clean'
                            : result.forensics.band === 'review'
                              ? 'needs review'
                              : 'strong signal'}{' '}
                          · {result.forensics.score}%
                        </span>
                      </div>
                      <div className="forensic-grid" style={{ marginTop: 12 }}>
                        {result.forensics.checks
                          .filter((check) => check.outcome !== 'info')
                          .slice(0, 8)
                          .map((check) => (
                            <div className={`forensic-tile ${check.outcome}`} key={check.id}>
                              <b>{check.label}</b>
                              <span title={check.detail}>{check.detail}</span>
                            </div>
                          ))}
                      </div>
                      <p className="muted" style={{ fontSize: 11.5, marginTop: 10, lineHeight: 1.55 }}>
                        {result.forensics.summary}
                        {result.forensics.duplicate.exact || result.forensics.duplicate.near
                          ? ` · This workspace has seen ${result.forensics.duplicate.seen} files; a duplicate was detected.`
                          : ''}
                      </p>
                    </div>
                  )}

                  <hr className="rule" />

                  <div className="result-grid">
                    <div className="panel-block">
                      <h4>Deterministic checks</h4>
                      <ul className="check-list">
                        {result.evidence.checks.length ? (
                          result.evidence.checks.map((check) => {
                            // An unavailable OCR engine is an infrastructure fact, not
                            // evidence against the document — show it as a warning.
                            const isInfra = check.id === 'ocr' && !check.passed && Boolean(result.ocr?.unavailableReason ?? result.ocr?.languages === 'n/a')
                            return (
                              <li key={check.id} className={check.passed || isInfra ? '' : 'fail'}>
                                {check.passed ? (
                                  <Check size={13} aria-hidden="true" />
                                ) : isInfra ? (
                                  <AlertTriangle size={13} aria-hidden="true" style={{ color: 'var(--amber)' }} />
                                ) : (
                                  <XCircle size={13} aria-hidden="true" />
                                )}
                                <span title={check.detail}>{check.label}</span>
                                <em style={isInfra ? { color: 'var(--amber)' } : undefined}>
                                  {check.passed ? 'pass' : isInfra ? 'engine offline' : 'fail'}
                                </em>
                              </li>
                            )
                          })
                        ) : (
                          <li className="fail">
                            <XCircle size={13} aria-hidden="true" />
                            <span>{result.failedChecks[0] ?? 'No deterministic checks were applied.'}</span>
                            <em>—</em>
                          </li>
                        )}
                      </ul>
                      <p className="muted" style={{ fontSize: 11, marginTop: 10, lineHeight: 1.5 }}>
                        {result.evidence.scoreSemantics}
                      </p>
                    </div>

                    <div className="panel-block">
                      <h4>Why this verdict</h4>
                      {result.riskReasons.length ? (
                        <ul className="fact-list">
                          {result.riskReasons.map((reason) => (
                            <li key={reason}>
                              <span>{reason}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted" style={{ fontSize: 12 }}>
                          No blocking signal was found in the available evidence.
                        </p>
                      )}
                      {result.recommendedActions.length > 0 && (
                        <>
                          <h4 style={{ marginTop: 14 }}>Recommended next steps</h4>
                          <ul className="fact-list">
                            {result.recommendedActions.map((action) => (
                              <li key={action}>
                                <span>{action}</span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="result-grid" style={{ marginTop: 14 }}>
                    <div className="panel-block">
                      <h4>Extracted fields</h4>
                      {result.ocrFields.length ? (
                        <ul className="fact-list">
                          {result.ocrFields.map((field) => (
                            <li key={`${field.field}-${field.value}`}>
                              <span>
                                <b style={{ fontWeight: 600 }}>{field.field}</b>: {field.value}
                              </span>
                              <span>{field.status}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted" style={{ fontSize: 12 }}>
                          No reliable fields were extracted. This alone requires manual review.
                        </p>
                      )}
                    </div>

                    <div className="panel-block">
                      <h4>Model findings</h4>
                      {result.aiFindings.length ? (
                        <ul className="fact-list">
                          {result.aiFindings.slice(0, 8).map((finding) => (
                            <li key={finding}>
                              <span>{finding}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted" style={{ fontSize: 12 }}>
                          No model findings were returned.
                        </p>
                      )}
                    </div>
                  </div>

                  <hr className="rule" />
                  <dl className="kv">
                    <dt>Provenance</dt>
                    <dd>
                      {result.provider} · {result.model}
                    </dd>
                    <dt>File fingerprint</dt>
                    <dd className="mono">{result.documentHash ?? '—'}</dd>
                    <dt>Preflight</dt>
                    <dd>
                      integrity {result.preflight?.integrity ?? '—'}%
                      {result.preflight?.dimensions
                        ? ` · ${result.preflight.dimensions.width}×${result.preflight.dimensions.height}px`
                        : ''}
                      {result.ocr ? ` · OCR ${result.ocr.characters} chars (${result.ocr.confidence}% confidence)` : ''}
                      {result.ocr?.transcriptionCharacters
                        ? ` · model transcription ${result.ocr.transcriptionCharacters} chars (unverified)`
                        : ''}
                    </dd>
                    {result.ocr?.unavailableReason && (
                      <>
                        <dt>OCR status</dt>
                        <dd style={{ color: 'var(--amber)' }}>{result.ocr.unavailableReason}</dd>
                      </>
                    )}
                    <dt>Retention</dt>
                    <dd>{result.retention === 'none' ? 'None — processed in memory' : result.retention ?? '—'}</dd>
                  </dl>

                  <p className="disclaimer" style={{ marginTop: 14 }}>
                    <ShieldQuestion size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
                    Confidence is an evidence score, not a probability of authenticity. A human officer must verify with an
                    authoritative issuer source before any enforcement decision.
                  </p>
                </section>
              )}

              <div className="metric-grid">
                <div className="metric">
                  <span>Screened today</span>
                  <strong>{metrics.today}</strong>
                  <small>{metrics.total} total cases</small>
                </div>
                <div className="metric">
                  <span>Open reviews</span>
                  <strong>{metrics.review}</strong>
                  <small>{metrics.resolved} resolved</small>
                </div>
                <div className="metric">
                  <span>Median latency</span>
                  <strong>{metrics.median ? `${(metrics.median / 1000).toFixed(1)}s` : '—'}</strong>
                  <small>This session</small>
                </div>
                <div className="metric">
                  <span>Model</span>
                  <strong style={{ fontSize: 17 }}>{aiReady ? 'Assist model' : 'Offline'}</strong>
                  <small>{aiReady ? 'Deterministic fusion on' : 'No credential configured'}</small>
                </div>
              </div>
            </div>
          )}

          {view === 'triage' && (
            <div className="pane" key="view-triage">
              <div className="page-intro">
                <span className="eyebrow">The universal bridge</span>
                <h2>Messy input in. Verified action plan out.</h2>
                <p>
                  Triage accepts a voice-note transcript, an SMS forward, a photo or a messy stack of medical history, then
                  returns a structured plan with explicit verification status. Deterministic checks (pincode shape,
                  coordinate bounds, number formats) are merged in and always win over model claims.
                </p>
              </div>
              <TriageConsole anonymous={false} />
            </div>
          )}

          {view === 'queue' && (
            <div className="pane" key="view-queue">
              <div className="page-intro">
                <span className="eyebrow">Case management</span>
                <h2>Review queue</h2>
                <p>
                  Cases are scoped to your identity. State changes are appended to the hash-chained audit trail, so a review
                  decision can always be traced back to a person and a time.
                </p>
              </div>
              <section className="card">
                <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
                  <span className="section-label">
                    {cases.length} case{cases.length === 1 ? '' : 's'} · {metrics.review} awaiting review
                  </span>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => void loadCases()}
                    disabled={loading === 'cases'}
                  >
                    {loading === 'cases' ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Refresh
                  </button>
                </div>
                {cases.length ? (
                  <div className="table">
                    <div className="table-row head">
                      <span>Document</span>
                      <span>Screened</span>
                      <span>Evidence</span>
                      <span>Action</span>
                    </div>
                    {cases.map((item) => (
                      <div className="table-row" key={item.id}>
                        <span>
                          <b>{item.fileName}</b>
                          <small>{item.documentType ?? item.fileType}</small>
                        </span>
                        <span>
                          <small style={{ color: 'var(--muted)' }}>{new Date(item.createdAt).toLocaleString()}</small>
                        </span>
                        <span>
                          <b>{item.score ?? '—'}%</b>
                          <small>{item.verdict?.replaceAll('_', ' ') ?? 'no verdict'}</small>
                        </span>
                        <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                          <span
                            className={`chip ${item.status === 'REVIEW' ? 'warn' : item.status === 'RESOLVED' ? 'accent' : ''}`}
                          >
                            {item.status}
                          </span>
                          {item.status !== 'RESOLVED' && (
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => void updateCase(item.id, item.status === 'REVIEW' ? 'ASSIGNED' : 'RESOLVED')}
                            >
                              {item.status === 'REVIEW' ? 'Assign' : 'Resolve'}
                            </button>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty">No cases yet. Completed screenings appear here automatically.</p>
                )}
              </section>
            </div>
          )}

          {view === 'audit' && (
            <div className="pane" key="view-audit">
              <div className="page-intro">
                <span className="eyebrow">Accountability</span>
                <h2>Tamper-evident audit trail</h2>
                <p>
                  Each event hashes the previous event, forming a per-officer chain. The integrity check re-walks the chain;
                  editing or removing an earlier record breaks it and is reported here.
                </p>
              </div>

              {integrity && (
                <p className={`integrity ${integrity.valid ? '' : 'broken'}`}>
                  {integrity.valid ? <ShieldCheck size={15} aria-hidden="true" /> : <AlertTriangle size={15} aria-hidden="true" />}
                  {integrity.valid
                    ? `Chain intact · ${integrity.entries} events verified · head ${integrity.head.slice(0, 18)}…`
                    : `Chain broken at ${integrity.head.slice(0, 18)}… — a record was altered or removed.`}
                </p>
              )}

              <section className="card">
                <div className="spread" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
                  <span className="section-label">{audit.length} events</span>
                  <button
                    type="button"
                    className="btn ghost sm"
                    onClick={() => void loadAudit()}
                    disabled={loading === 'audit'}
                  >
                    {loading === 'audit' ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />} Verify again
                  </button>
                </div>
                {audit.length ? (
                  <ul className="timeline" style={{ padding: '6px 16px 14px' }}>
                    {audit.map((event) => (
                      <li key={event.id}>
                        <span className="timeline-marker" aria-hidden="true" />
                        <div>
                          <b>{event.action.replaceAll('_', ' ')}</b>
                          <span className="muted" style={{ fontSize: 12.5, display: 'block' }}>
                            {event.detail}
                          </span>
                          <small>
                            {new Date(event.createdAt).toLocaleString()}
                            {event.hash ? ` · ${event.hash.slice(0, 12)}` : ''}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="empty">No audit events yet. Run a screening or triage to populate the chain.</p>
                )}
              </section>
            </div>
          )}

          {view === 'billing' && (
            <div className="pane" key="view-billing">
              <div className="page-intro">
                <span className="eyebrow">Commercial</span>
                <h2>Plan, usage and invoice destination</h2>
                <p>
                  The same counters gate the API, so what you see here is what a caller receives. Nothing is silently
                  throttled: an exhausted allowance returns an explicit 402 with the limit named.
                </p>
              </div>
              <BillingConsole initial={workspace as never} />
            </div>
          )}

          {view === 'team' && (
            <div className="pane" key="view-team">
              <div className="page-intro">
                <span className="eyebrow">Administration</span>
                <h2>People and integrations</h2>
                <p>
                  Invite reviewers, release seats and issue scoped API keys for the systems that already hold your queue.
                  Every change is appended to the same audit ledger as a decision.
                </p>
              </div>
              <BillingConsole initial={workspace as never} />
            </div>
          )}

          {view === 'settings' && (
            <div className="pane" key="view-settings">
              <div className="page-intro">
                <span className="eyebrow">Configuration</span>
                <h2>Deployment posture</h2>
                <p>Read-only view of what this instance can actually do. No capability is claimed unless it is configured.</p>
              </div>

              <div className="result-grid">
                <section className="card card-pad">
                  <div className="card-head">
                    <div>
                      <span className="section-label">Runtime</span>
                      <h3>Mode and storage</h3>
                    </div>
                  </div>
                  <dl className="kv">
                    <dt>Workspace</dt>
                    <dd>
                      {workspace.workspace.name} · {workspace.workspace.planName} plan
                    </dd>
                    <dt>Mode</dt>
                    <dd>{deployment.mode === 'demo' ? 'Demo — no persistence' : 'Operational'}</dd>
                    <dt>Database</dt>
                    <dd>{deployment.databaseConfigured ? 'Postgres configured' : 'Not configured — in-memory demo store'}</dd>
                    <dt>Assist model</dt>
                    <dd>{deployment.aiConfigured ? 'Credential present — assist model live' : 'No credential — deterministic engine only'}</dd>
                    <dt>Model chain</dt>
                    <dd className="mono" style={{ fontSize: 11.5 }}>
                      {deployment.aiConfigured ? 'see /api/health for the resolved attempt order' : 'n/a'}
                    </dd>
                    <dt>Session secret</dt>
                    <dd>{deployment.sessionSecretEphemeral ? 'Ephemeral (resets on restart)' : 'Configured'}</dd>
                    <dt>Demo login</dt>
                    <dd>{deployment.demoLoginEnabled ? 'Enabled' : 'Disabled'}</dd>
                    <dt>Public triage</dt>
                    <dd>{deployment.publicDemoEnabled ? 'Enabled, rate limited per IP' : 'Sign-in required'}</dd>
                  </dl>
                </section>

                <section className="card card-pad">
                  <div className="card-head">
                    <div>
                      <span className="section-label">Safety controls</span>
                      <h3>Fixed by design</h3>
                    </div>
                  </div>
                  <div className="toggle-row">
                    <span>
                      <b>Deterministic checks before the model</b>
                      <small>File signature, MRZ, Verhoeff, PAN/EPIC, date plausibility.</small>
                    </span>
                    <span className="switch" role="switch" aria-checked="true" aria-readonly="true" aria-disabled="true" />
                  </div>
                  <div className="toggle-row">
                    <span>
                      <b>Confidence capped by evidence</b>
                      <small>A model can raise the score by at most 12 points.</small>
                    </span>
                    <span className="switch" role="switch" aria-checked="true" aria-readonly="true" aria-disabled="true" />
                  </div>
                  <div className="toggle-row">
                    <span>
                      <b>No document retention</b>
                      <small>Uploads are processed in memory and discarded with the response.</small>
                    </span>
                    <span className="switch" role="switch" aria-checked="true" aria-readonly="true" aria-disabled="true" />
                  </div>
                  <div className="toggle-row">
                    <span>
                      <b>Demo login</b>
                      <small>Session is signed, httpOnly and non-persistent.</small>
                    </span>
                    <button
                      type="button"
                      className="switch"
                      role="switch"
                      aria-checked={demoLogin}
                      aria-label="Demo login preference"
                      onClick={() => setDemoLogin((value) => !value)}
                    />
                  </div>
                  <p className="muted" style={{ fontSize: 11.5, marginTop: 12, lineHeight: 1.5 }}>
                    The demo-login switch is a walkthrough preference stored in this page only. The server-side gate is{' '}
                    <code>SENTINEL_DEMO_LOGIN</code>.
                  </p>
                </section>
              </div>

              <section className="card card-pad">
                <div className="card-head">
                  <div>
                    <span className="section-label">Next integration</span>
                    <h3>What would make this production-ready</h3>
                  </div>
                  <Cpu size={18} style={{ color: 'var(--muted)' }} aria-hidden="true" />
                </div>
                <ul className="check-list">
                  {[
                    ['Issuer APIs', 'UIDAI/DigiLocker, MEA passport verification, VAHAN/Sarathi, ECI EPIC lookup.'],
                    ['Object storage', 'Encrypted, signed-URL access with retention and deletion policy.'],
                    ['Sovereign inference', 'A self-hosted frontier-class model inside the country boundary for air-gapped nodes.'],
                    ['Role-based access', 'Analyst, supervisor and auditor roles with immutable audit export.'],
                    ['Human-in-the-loop SLA', 'Reviewer assignment, escalation timers and outcome feedback into calibration.'],
                  ].map(([title, detail]) => (
                    <li key={title}>
                      <FileText size={13} aria-hidden="true" />
                      <span>
                        <b style={{ fontWeight: 600 }}>{title}</b> — {detail}
                      </span>
                      <em>planned</em>
                    </li>
                  ))}
                </ul>
              </section>

              <p className="row" style={{ gap: 10 }}>
                <Link className="btn ghost sm" href="/privacy">
                  Privacy policy
                </Link>
                <Link className="btn ghost sm" href="/terms">
                  Terms of use
                </Link>
                <a className="btn ghost sm" href="/api/health" target="_blank" rel="noreferrer">
                  Capability report
                </a>
              </p>
              <p className="section-label" style={{ letterSpacing: '0.1em' }}>
                case coverage {ratio(metrics.resolved, metrics.total || 1)}% · {metrics.total} records
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
