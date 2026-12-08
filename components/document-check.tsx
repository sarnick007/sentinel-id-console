'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  CircleHelp,
  FileText,
  Info,
  Loader2,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { ReasoningPanel } from '@/components/reasoning-panel'
import { prepareImageForUpload } from '@/lib/client/image-prep'
import type { ScreeningResult } from '@/lib/types'
import {
  BILINGUAL,
  CITIZEN_DOCUMENTS,
  OUTCOME_COPY,
  SIMPLE_CHECK_COPY,
  TECHNIQUE_INSTRUCTIONS,
  TIER_LABELS,
  type Tier,
} from '@/lib/tiers'

const MAX_UPLOAD = 10 * 1024 * 1024
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])

type Stage = 'choose' | 'uploading' | 'reading' | 'checking' | 'done'

const STAGES: Array<{ id: Stage; label: string; hindi: string }> = [
  { id: 'uploading', label: 'Uploading your file', hindi: 'फ़ाइल भेजी जा रही है' },
  { id: 'reading', label: 'Reading the document', hindi: 'दस्तावेज़ पढ़ा जा रहा है' },
  { id: 'checking', label: 'Checking for tampering', hindi: 'छेड़छाड़ की जाँच हो रही है' },
]

export function DocumentCheck() {
  const [documentType, setDocumentType] = useState('aadhaar')
  const [file, setFile] = useState<File | null>(null)
  const [stage, setStage] = useState<Stage>('choose')
  const [stageIndex, setStageIndex] = useState(0)
  const [result, setResult] = useState<ScreeningResult | null>(null)
  const [error, setError] = useState('')
  const [tier, setTier] = useState<Tier>('simple')
  const [showAll, setShowAll] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const [dragging, setDragging] = useState(false)
  const [sampleRunning, setSampleRunning] = useState<string | null>(null)
  const [prep, setPrep] = useState<{ originalBytes: number; bytes: number; note?: string } | null>(null)
  const [capabilities, setCapabilities] = useState<{ assistModel: boolean; visionOcr: boolean; summary: string } | null>(null)

  // Ask the server what it can actually do, so the page never implies a stage ran
  // that this deployment cannot run. Failure is silent: the page works either way.
  useEffect(() => {
    let cancelled = false
    void fetch('/api/capabilities')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data) {
          setCapabilities({ assistModel: data.assistModel, visionOcr: data.visionOcr, summary: data.summary })
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  /**
   * One-click sample: runs the same public pipeline as a real upload, from bytes
   * generated on the server. Nothing is uploaded from this device.
   */
  async function runSample(id: string) {
    setError('')
    setResult(null)
    setSampleRunning(id)
    setStage('reading')
    setStageIndex(1)
    try {
      const response = await fetch('/api/analyze/sample', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? 'That sample could not be run.')
      setStage('checking')
      setStageIndex(2)
      setResult(data as ScreeningResult)
      setStage('done')
      setTier('simple')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'That sample could not be run.')
      setStage('choose')
    } finally {
      setSampleRunning(null)
    }
  }

  const pickFile = useCallback((next: File | null) => {
    setError('')
    if (!next) return
    if (next.size === 0 || next.size > MAX_UPLOAD) {
      setError('Please choose a file smaller than 10 MB.')
      return
    }
    if (!ACCEPTED.has(next.type)) {
      setError('Please use a photo (JPG, PNG, WebP) or a PDF.')
      return
    }
    setFile(next)
    setResult(null)
  }, [])

  async function run() {
    if (!file) {
      setError('Choose a document first.')
      return
    }
    setError('')
    setResult(null)
    setStage('uploading')
    setStageIndex(0)

    // Staged progress: real work is one request, but a person waiting 8 seconds
    // with no feedback assumes the page is broken. The labels describe what the
    // server is actually doing, in order.
    const timers = [
      window.setTimeout(() => {
        setStage('reading')
        setStageIndex(1)
      }, 900),
      window.setTimeout(() => {
        setStage('checking')
        setStageIndex(2)
      }, 2400),
    ]

    try {
      // Downscale on this device first: a 12 MP phone photo is a 4-second upload
      // and buys the pipeline nothing beyond ~2000px on the long edge.
      const prepared = await prepareImageForUpload(file)
      setPrep(prepared.optimised ? prepared : null)
      const body = new FormData()
      body.append('file', prepared.file)
      body.append('documentType', documentType)
      const controller = new AbortController()
      const timeout = window.setTimeout(() => controller.abort(), 95_000)
      const response = await fetch('/api/analyze/layman', { method: 'POST', body, signal: controller.signal })
      window.clearTimeout(timeout)
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? `The check could not be completed (HTTP ${response.status}).`)
      setResult(data as ScreeningResult)
      setStage('done')
      setTier('simple')
    } catch (caught) {
      setError(
        caught instanceof DOMException && caught.name === 'AbortError'
          ? 'This took too long. Try again, or use a smaller photo.'
          : caught instanceof Error
            ? caught.message
            : 'The check could not be completed.',
      )
      setStage('choose')
    } finally {
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }

  function reset() {
    setFile(null)
    setPrep(null)
    setResult(null)
    setError('')
    setStage('choose')
    setShowAll(false)
  }

  const working = stage === 'uploading' || stage === 'reading' || stage === 'checking'
  const card = result?.layman
  const outcome = card ? OUTCOME_COPY[card.verdict] : null
  const forensic = result?.forensics
  const checks = forensic?.checks ?? []
  const visible =
    tier === 'expert'
      ? checks
      : tier === 'officer'
        ? checks.filter((check) => check.outcome !== 'info')
        : checks.filter((check) => check.outcome === 'fail' || check.severity === 'high')
  const shown = showAll ? visible : visible.slice(0, 4)

  return (
    <div className="check-shell">
      <div className="check-head reveal">
        <span className="chip accent">
          <Sparkles size={12} aria-hidden="true" /> {BILINGUAL.noAccount} · {BILINGUAL.noAccountHi}
        </span>
        <h1>
          {BILINGUAL.checkDocument} <span className="hindi">{BILINGUAL.checkDocumentHi}</span>
        </h1>
        <p>
          Upload a photo of an official document. We look for signs that the file was edited, and explain what we found in
          plain language — without storing your document.
        </p>
        {capabilities && (
          <p className="capability-line" aria-live="polite">
            <Info size={12} aria-hidden="true" /> {capabilities.summary}
          </p>
        )}
      </div>

      {stage !== 'done' && (
        <div className="check-grid">
          <section className="card card-pad reveal d1">
            <div className="card-head">
              <div>
                <span className="section-label">Step 1 / Choose</span>
                <h3>Which document is this?</h3>
              </div>
            </div>

            <div className="doc-choice" role="radiogroup" aria-label="Document type">
              {CITIZEN_DOCUMENTS.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  role="radio"
                  aria-checked={documentType === doc.id}
                  className={`doc-chip ${documentType === doc.id ? 'active' : ''}`}
                  onClick={() => setDocumentType(doc.id)}
                >
                  <FileText size={14} aria-hidden="true" />
                  <span>
                    {doc.label}
                    <small className="hindi">{doc.hindi}</small>
                  </span>
                </button>
              ))}
            </div>

            <div className="sample-strip" role="group" aria-label="Run a sample case">
              <span className="section-label">No document handy? Run a sample</span>
              <div className="sample-row">
                {[
                  { id: 'genuine-capture', label: 'Genuine capture', tone: 'ok' },
                  { id: 'edited-photo', label: 'Edited photo', tone: 'warn' },
                  { id: 'certificate-rewritten', label: 'Rewritten PDF', tone: 'danger' },
                ].map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    className={`sample-btn ${sample.tone}`}
                    onClick={() => void runSample(sample.id)}
                    disabled={sampleRunning !== null || working}
                    aria-label={`Run the ${sample.label} sample case`}
                  >
                    {sampleRunning === sample.id ? (
                      <Loader2 size={12} className="spin" aria-hidden="true" />
                    ) : (
                      <PlayCircle size={12} aria-hidden="true" />
                    )}
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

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
                pickFile(event.dataTransfer.files?.[0] ?? null)
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  inputRef.current?.click()
                }
              }}
              aria-label={
                file
                  ? `Selected file ${file.name}, ${(file.size / 1024 / 1024).toFixed(2)} megabytes. Activate to choose a different file.`
                  : 'Add a document: take a photo or choose a JPEG, PNG, WebP or PDF, up to 10 megabytes'
              }
              aria-describedby="dropzone-hint"
            >
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                capture="environment"
                onChange={(event) => pickFile(event.target.files?.[0] ?? null)}
                tabIndex={-1}
              />
              <Camera size={26} aria-hidden="true" />
              <strong>{file ? file.name : 'Take a photo or choose a file'}</strong>
              <span id="dropzone-hint" className="sr-only">
                Accepted formats: JPEG, PNG, WebP and PDF up to 10 megabytes. The file is processed in memory and is not
                stored.
              </span>
              <span>{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : BILINGUAL.uploadHint}</span>
              {!file && <small className="hindi">{BILINGUAL.uploadHintHi}</small>}
            </div>

            {error && (
              <p className="banner error" role="alert" style={{ display: 'block', marginTop: 12 }}>
                <AlertTriangle size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
                {error}
              </p>
            )}

            {working ? (
              <div className="working-panel" aria-live="polite">
                {STAGES.map((item, index) => (
                  <div className={`working-step ${index <= stageIndex ? 'on' : ''} ${index < stageIndex ? 'done' : ''}`} key={item.id}>
                    <span className="working-icon">
                      {index < stageIndex ? <Check size={12} /> : index === stageIndex ? <Loader2 size={12} className="spin" /> : <span />}
                    </span>
                    <span>
                      {item.label}
                      <small className="hindi">{item.hindi}</small>
                    </span>
                  </div>
                ))}
                <div className="progress-line">
                  <i />
                </div>
              </div>
            ) : (
              <div className="spread" style={{ marginTop: 14 }}>
                <span className="section-label">Processed in memory · nothing stored</span>
                <button type="button" className="btn primary" onClick={() => void run()} disabled={!file}>
                  Check this document <ArrowRight size={14} />
                </button>
              </div>
            )}
          </section>

          <aside className="card card-pad reveal d2">
            <div className="card-head">
              <div>
                <span className="section-label">What we check</span>
                <h3>Forgery signals, in plain words</h3>
              </div>
            </div>
            <ul className="check-list">
              {[
                ['Was this file edited?', 'A photo-editor leaves traces in the file itself — we read them and say so.'],
                ['Was it re-saved or screenshotted?', 'A screen capture is not a document. It is the most common way a modified copy circulates.'],
                ['Was a PDF changed after issue?', 'Official PDFs are generated once. Extra save points mean someone opened and changed it.'],
                ['Has this file come before?', 'The same file submitted twice is a signal, so we remember a hash — never the file.'],
                ['Does the document agree with itself?', 'Numbers, dates and the machine-readable line are cross-checked in code, not by a model.'],
              ].map(([title, body]) => (
                <li key={title}>
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>
                    <b style={{ fontWeight: 600 }}>{title}</b>
                    <small style={{ display: 'block', color: 'var(--muted)', fontSize: 11.5, lineHeight: 1.5 }}>{body}</small>
                  </span>
                </li>
              ))}
            </ul>
            <hr className="rule" />
            <p className="disclaimer">
              <Info size={12} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              {BILINGUAL.privacyNote}
            </p>
          </aside>
        </div>
      )}

      {stage === 'done' && result && card && outcome && (
        <div className="check-result">
          <section className={`outcome-card ${outcome.tone} reveal`}>
            <div className="outcome-icon" aria-hidden="true">
              {card.verdict === 'looks-untampered' ? (
                <ShieldCheck size={26} />
              ) : card.verdict === 'needs-check' ? (
                <CircleHelp size={26} />
              ) : (
                <X size={26} />
              )}
            </div>
            <div>
              <h2>{card.headline}</h2>
              <p className="hindi outcome-hindi">{outcome.hindi}</p>
              <p className="outcome-next">
                <b>Next step:</b> {card.nextStep}
              </p>
            </div>
          </section>

          {prep && (
            <p className="capability-line" style={{ marginTop: 0 }}>
              <Info size={12} aria-hidden="true" /> {prep.note} {(prep.originalBytes / 1024 / 1024).toFixed(1)} MB →{' '}
              {(prep.bytes / 1024 / 1024).toFixed(2)} MB, so the check starts sooner.
            </p>
          )}

          <ReasoningPanel result={result} />

          <div className="check-split">
            <section className="card card-pad reveal d1">
              <div className="card-head">
                <div>
                  <span className="section-label">
                    {BILINGUAL.whatHappened} · {BILINGUAL.whatHappenedHi}
                  </span>
                  <h3>{card.verdict === 'looks-untampered' ? 'Everything that could be checked passed' : 'Signals found in this file'}</h3>
                </div>
                <span className="chip">{forensic?.score ?? 0}% structural</span>
              </div>

              {card.reasons.length ? (
                <ul className="reason-list">
                  {card.reasons.map((reason) => (
                    <li key={reason}>
                      <AlertTriangle size={13} aria-hidden="true" />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted" style={{ fontSize: 13 }}>
                  No forgery signal was found in the file structure, metadata or geometry.
                </p>
              )}

              {forensic?.techniques.length ? (
                <div className="stack-sm" style={{ marginTop: 16 }}>
                  <span className="section-label">What to ask the applicant</span>
                  {forensic.techniques.map((technique) => (
                    <p className="advice" key={technique}>
                      <b>{technique}:</b> {TECHNIQUE_INSTRUCTIONS[technique] ?? 'Ask for the original document.'}
                    </p>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="card card-pad reveal d2">
              <div className="card-head">
                <div>
                  <span className="section-label">
                    {BILINGUAL.whatWeCannot} · {BILINGUAL.whatWeCannotHi}
                  </span>
                  <h3>What this check cannot tell you</h3>
                </div>
              </div>
              <ul className="cannot-list">
                {card.cannotTell.map((item) => (
                  <li key={item}>
                    <Info size={13} aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <hr className="rule" />
              <p className="disclaimer">
                This is a decision-support tool. It is not a government verification, and it does not replace a check with
                the issuing office.
              </p>
            </section>
          </div>

          <section className="card card-pad reveal d3">
            <div className="card-head">
              <div>
                <span className="section-label">Detail</span>
                <h3>Every check, if you want to see it</h3>
              </div>
              <div className="tab-strip" role="tablist" aria-label="Detail level">
                {(Object.keys(TIER_LABELS) as Tier[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={tier === item}
                    className={tier === item ? 'active' : ''}
                    onClick={() => {
                      setTier(item)
                      setShowAll(false)
                    }}
                  >
                    {TIER_LABELS[item].name}
                  </button>
                ))}
              </div>
            </div>
            <p className="muted" style={{ fontSize: 12, marginBottom: 12 }}>
              {TIER_LABELS[tier].blurb}
            </p>

            <div className="evidence-list">
              {shown.map((check) => {
                const simple = SIMPLE_CHECK_COPY[check.id]
                return (
                  <details className={`evidence-item ${check.outcome}`} key={check.id}>
                    <summary>
                      <span className={`evidence-mark ${check.outcome}`}>
                        {check.outcome === 'pass' ? <Check size={12} /> : check.outcome === 'fail' ? <X size={12} /> : <Info size={12} />}
                      </span>
                      <span className="evidence-label">
                        {tier === 'simple' && simple ? simple.label : check.label}
                        {tier === 'simple' && simple && <small className="hindi">{simple.hindi}</small>}
                      </span>
                      {check.outcome === 'fail' && <span className={`chip ${check.severity === 'high' ? 'danger' : 'warn'}`}>{check.severity}</span>}
                      <ChevronDown size={14} className="evidence-chevron" aria-hidden="true" />
                    </summary>
                    <div className="evidence-body">
                      <p>{check.detail}</p>
                      <p className="why">
                        <b>Why it matters:</b> {check.why}
                      </p>
                      {tier === 'expert' && (
                        <p className="mono technical">
                          technique={check.technique} · weight={check.weight} · outcome={check.outcome} · severity={check.severity}
                        </p>
                      )}
                    </div>
                  </details>
                )
              })}
              {!visible.length && (
                <p className="empty">No signals in this view. Switch to Officer to see every check that ran.</p>
              )}
            </div>

            {visible.length > 4 && (
              <button type="button" className="btn ghost sm" style={{ marginTop: 12 }} onClick={() => setShowAll((value) => !value)}>
                {showAll ? 'Show fewer checks' : `Show all ${visible.length} checks`}
              </button>
            )}
          </section>

          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn primary" onClick={reset}>
              <Camera size={14} /> Check another document
            </button>
            <Link className="btn ghost" href="/sign-up">
              Open a workspace for my team <ArrowRight size={14} />
            </Link>
            <Link className="btn ghost" href="/#workflow">
              <ArrowLeft size={14} /> How this works
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
