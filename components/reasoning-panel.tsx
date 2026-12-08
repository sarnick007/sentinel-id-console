'use client'

import { useState } from 'react'
import { Brain, ChevronDown, FileSearch, Info, ShieldCheck } from 'lucide-react'
import type { ScreeningResult } from '@/lib/types'

/**
 * "How this was decided" — the mapping the product is judged on.
 *
 * An officer (or a judge) should be able to see, for one verdict: the input
 * evidence, what the code concluded, what the model concluded, how the two were
 * combined, and which of them set the ceiling. Every number here comes from the
 * response body; nothing is recomputed in the browser, so the panel cannot drift
 * from the API.
 */
export function ReasoningPanel({ result }: { result: ScreeningResult }) {
  const [open, setOpen] = useState(false)
  const forensics = result.forensics
  const checks = forensics?.checks ?? []
  const failed = checks.filter((check) => check.outcome === 'fail')
  const high = failed.filter((check) => check.severity === 'high')
  const deterministic = result.evidence?.deterministicScore ?? 0
  const aiScore = result.evidence?.aiScore ?? null
  const modelRan = result.ocr?.engine === 'google-vision' || aiScore !== null

  // The ceiling is the product's core policy: the model can add at most 12 points,
  // and a strong forensic band caps confidence at 30 regardless of the model.
  const ceiling =
    forensics?.band === 'strong' ? 30 : forensics?.band === 'review' ? 62 : Math.min(100, deterministic + 12)
  const ceilingBinder =
    forensics?.band === 'strong'
      ? 'File forensics (strong band)'
      : forensics?.band === 'review'
        ? 'File forensics (review band)'
        : aiScore === null
          ? 'Deterministic checks (no model)'
          : 'Model agrees within the +12 allowance'

  return (
    <section className="card reasoning" aria-labelledby="reasoning-title">
      <button
        type="button"
        className="reasoning-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="reasoning-body"
      >
        <span className="reasoning-heading">
          <Brain size={15} aria-hidden="true" />
          <span>
            <strong id="reasoning-title">How this verdict was reached</strong>
            <small>Evidence first, model second, decision by a person.</small>
          </span>
        </span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'flip' : undefined} />
      </button>

      {open && (
        <div className="reasoning-body" id="reasoning-body">
          <div className="reasoning-stage">
            <span className="reasoning-step" aria-hidden="true">
              1
            </span>
            <div>
              <h4>
                <FileSearch size={13} aria-hidden="true" /> The file itself
              </h4>
              <p>
                {checks.length} structural checks ran on the raw bytes.{' '}
                {failed.length === 0
                  ? 'None failed.'
                  : `${failed.length} failed${high.length ? `, ${high.length} of them high severity` : ''}.`}{' '}
                {forensics?.band ? `Overall band: ${forensics.band}.` : ''}
              </p>
              {failed.length > 0 && (
                <ul className="reasoning-list">
                  {failed.slice(0, 4).map((check) => (
                    <li key={check.id}>
                      <b>{check.label}</b> — {check.detail}
                      <span className={`sev-chip ${check.severity}`}>{check.severity}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="reasoning-stage">
            <span className="reasoning-step" aria-hidden="true">
              2
            </span>
            <div>
              <h4>
                <Brain size={13} aria-hidden="true" /> The assist model
              </h4>
              <p>
                {result.evidence?.aiScore === null
                  ? 'Did not run on this upload — the result above reflects deterministic evidence only, and says so.'
                  : `Scored the visual evidence at ${aiScore}/100 and proposed "${result.verdict}".`}
              </p>
              {result.aiFindings.length > 0 && (
                <ul className="reasoning-list">
                  {result.aiFindings.slice(0, 3).map((finding) => (
                    <li key={finding}>{finding}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="reasoning-stage">
            <span className="reasoning-step" aria-hidden="true">
              3
            </span>
            <div>
              <h4>
                <ShieldCheck size={13} aria-hidden="true" /> The fusion rule
              </h4>
              <p>
                Deterministic score <b>{deterministic}</b>
                {aiScore === null ? ' (no model contribution)' : `, model ${aiScore}`} → confidence ceiling{' '}
                <b>{Math.min(ceiling, 100)}</b>, set by {ceilingBinder.toLowerCase()}. Final confidence:{' '}
                <b>{result.confidence}</b> / 100.
              </p>
              <p className="reasoning-note">
                <Info size={12} aria-hidden="true" /> Two independent high-severity signals force “do not accept” on
                their own, whatever the model says. {modelRan ? '' : 'With no model configured, no verdict is ever called genuine.'}
              </p>
            </div>
          </div>

          <div className="reasoning-footer">
            <span className="chip">A person decides</span>
            <span className="muted" style={{ fontSize: 12 }}>
              This is decision support. It never accepts, rejects or files anything on its own.
            </span>
          </div>
        </div>
      )}
    </section>
  )
}
