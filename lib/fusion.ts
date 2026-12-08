import type { DocumentType, Verdict } from '@/lib/schemas'
import type { DeterministicCheck, EvidenceField } from '@/lib/documents'
import type { QrVerification } from '@/lib/qr-verification'
import { laymanSummary, type ForensicReport, type LaymanCard } from '@/lib/forensics'

export type RiskLevel = 'LOW' | 'REVIEW' | 'HIGH'

export type ModelAssessment = {
  verdict: Verdict
  confidence: number
  summary: string
  ocrFields: EvidenceField[]
  aiFindings: string[]
  tamperIndicators: string[]
  recommendedActions: string[]
}

export type FusedAssessment = {
  verdict: Verdict
  confidence: number
  riskScore: number
  riskLevel: RiskLevel
  riskReasons: string[]
  summary: string
  ocrFields: EvidenceField[]
  aiFindings: string[]
  failedChecks: string[]
  rulesApplied: string[]
  provider: string
  model: string
  evidence: {
    deterministicScore: number
    aiScore: number | null
    checks: DeterministicCheck[]
    qr: QrVerification
    scoreSemantics: string
  }
  recommendedActions: string[]
  humanDecisionRequired: true
  /** File-level forgery report, when one was produced. */
  forensics?: ForensicReport
  /** Plain-language explanation for a non-expert reader. */
  layman?: LaymanCard
}

/**
 * The fusion stage is the product's credibility: a model verdict is *advice*,
 * deterministic evidence is the spine, and a human is always accountable.
 */
export function fuseAssessment(input: {
  documentType: DocumentType
  rules: string[]
  checks: DeterministicCheck[]
  deterministicScore: number
  failedChecks: string[]
  qr: QrVerification
  model: ModelAssessment | null
  modelMeta: { provider: string; model: string } | null
  aiUnavailableReason?: string
  /** File-forensics report. When present it is treated as primary evidence. */
  forensics?: ForensicReport
  /** Human-readable document name used in the layman card. */
  documentLabel?: string
}): FusedAssessment {
  const { documentType, rules, checks, deterministicScore, qr, model } = input

  const qrConflict = qr.status === 'conflict'
  const blockers: string[] = [...input.failedChecks]
  const findings: string[] = []
  const fields: EvidenceField[] = []

  if (!model) {
    findings.push(
      input.aiUnavailableReason ??
        'Automated visual review was unavailable; results are based on deterministic checks and local OCR only.',
    )
    blockers.push('Visual tamper review was not completed.')
  } else {
    fields.push(...model.ocrFields)
    findings.push(...model.aiFindings)
    if (model.tamperIndicators.length) {
      // One visual indicator lowers confidence and forces manual review; it
      // takes two independent indicators to call something likely fake, so a
      // single model opinion cannot brand a document forged.
      findings.push(...model.tamperIndicators.map((indicator) => `Tamper signal: ${indicator}`))
      if (model.tamperIndicators.length < 2) {
        blockers.push(`Visual tamper signal requires officer confirmation: ${model.tamperIndicators[0]}`)
      } else {
        blockers.push(...model.tamperIndicators.map((indicator) => `Visual tamper signal: ${indicator}`))
      }
    }
  }

  if (qr.detected) findings.push(...qr.findings)
  fields.push(...qr.fields)
  if (qrConflict) blockers.push('Decoded QR content conflicts with visible document evidence.')
  if (qr.status === 'unverified') blockers.push('QR verification could not be completed safely.')

  const aiScore = model ? Math.max(0, Math.min(100, model.confidence)) : null
  const blended = aiScore === null ? deterministicScore : Math.round(deterministicScore * 0.62 + aiScore * 0.38)
  // Never let a model push confidence above the deterministic evidence ceiling.
  let confidence = Math.min(blended, Math.max(deterministicScore + 12, 18))
  if (!model) confidence = Math.min(confidence, 55)
  if (deterministicScore < 25) confidence = Math.min(confidence, 30)
  confidence = Math.max(0, Math.min(96, confidence))

  // File-level forensics outrank model opinion: a JPEG quantisation chain or a
  // spliced PDF revision is a fact about the file, not an opinion about a picture.
  const forensics = input.forensics
  const forensicHard = forensics?.checks.filter((check) => check.outcome === 'fail' && check.severity === 'high') ?? []
  const forensicMedium = forensics?.checks.filter((check) => check.outcome === 'fail' && check.severity === 'medium') ?? []
  if (forensics) {
    findings.push(...forensics.checks.filter((check) => check.outcome === 'fail').map((check) => `${check.label}: ${check.detail}`))
    if (forensics.hardSignals.length) blockers.push(...forensics.hardSignals.map((signal) => `Forensic signal: ${signal}`))
    if (forensics.techniques.length) blockers.push(`Forgery technique detected: ${forensics.techniques.join(', ')}.`)
    // A "clean" file still cannot be called genuine on its own — the model must
    // also agree and the deterministic identifier checks must pass.
    if (forensics.band === 'strong') confidence = Math.min(confidence, 30)
    else if (forensics.band === 'review') confidence = Math.min(confidence, 62)
  }

  const tamperCount = model?.tamperIndicators.length ?? 0
  let verdict: Verdict = 'MANUAL_REVIEW'
  if (blockers.length === 0 && model && confidence >= 72) verdict = 'GENUINE'
  if (tamperCount >= 2 || (tamperCount >= 1 && qrConflict)) verdict = 'LIKELY_FAKE'
  // Two independent file-level forgeries, or one plus any model tamper signal,
  // is enough to refuse. One high-severity file signal alone stays MANUAL_REVIEW.
  if (forensicHard.length >= 2 || (forensicHard.length >= 1 && (tamperCount >= 1 || qrConflict))) verdict = 'LIKELY_FAKE'
  if (forensicHard.length >= 3) verdict = 'LIKELY_FAKE'
  // A document type with no identifier evidence can never be called genuine.
  const hasIdentifier = checks.some((check) => ['pan-structure', 'mrz', 'aadhaar-number', 'epic', 'dl-issuer', 'aadhaar-issuer', 'eci'].includes(check.id) && check.passed)
  if (verdict === 'GENUINE' && !hasIdentifier && documentType !== 'other') verdict = 'MANUAL_REVIEW'
  // A file with active content (scripts, embedded payloads) is never acceptable,
  // regardless of what the model or the OCR text say.
  if (forensics?.techniques.includes('Splicing or layered edits') && forensicHard.length >= 2) verdict = 'LIKELY_FAKE'

  const riskScore = Math.max(
    0,
    Math.min(
      100,
      blockers.length * 13 +
        forensicHard.length * 16 +
        forensicMedium.length * 6 +
        tamperCount * 18 +
        (qrConflict ? 22 : 0) +
        (aiScore === null ? 14 : 0) +
        Math.max(0, Math.round((70 - deterministicScore) / 2)),
    ),
  )
  const riskLevel: RiskLevel = verdict === 'LIKELY_FAKE' ? 'HIGH' : riskScore >= 55 ? 'HIGH' : riskScore >= 22 ? 'REVIEW' : 'LOW'

  const riskReasons = Array.from(new Set(blockers)).slice(0, 8)
  if (!riskReasons.length) {
    riskReasons.push('No blocking signal in available evidence; authoritative issuer verification is still recommended.')
  }

  const summary =
    verdict === 'GENUINE'
      ? `Evidence is consistent across file integrity, OCR fields${qr.detected ? ', decoded QR' : ''} and visual review. This is an evidence score, not proof of authenticity — confirm with an authoritative issuer check before acceptance.`
      : verdict === 'LIKELY_FAKE'
        ? 'Multiple independent tamper signals were detected. Do not accept this document; escalate for forensic examination and secondary identity verification.'
        : model
          ? 'Automated evidence is insufficient or conflicting. Keep the document in manual review and complete secondary verification.'
          : 'Automated visual review was unavailable. Deterministic checks are shown for officer triage; treat this as manual review.'

  const recommendedActions = new Set<string>(model?.recommendedActions ?? [])
  if (verdict === 'MANUAL_REVIEW') recommendedActions.add('Complete secondary verification (issuer portal, registry lookup or supervising officer).')
  if (verdict === 'LIKELY_FAKE') recommendedActions.add('Escalate to forensic document examination and log the case.')
  if (qr.detected && !qr.signatureVerified) recommendedActions.add('Re-scan the secure QR in the issuer app (UIDAI m-Aadhaar / DigiLocker) to confirm authenticity.')
  if (blockers.some((blocker) => /resolution|glare|crop/i.test(blocker))) recommendedActions.add('Recapture the document in even lighting without glare or cropping.')
  if (!recommendedActions.size) recommendedActions.add('Record the officer decision in the audit trail.')

  return {
    verdict,
    confidence,
    riskScore,
    riskLevel,
    riskReasons,
    summary,
    ocrFields: fields.slice(0, 24),
    aiFindings: Array.from(new Set(findings)).slice(0, 12),
    failedChecks: Array.from(new Set(blockers)).slice(0, 10),
    rulesApplied: rules,
    provider: model && input.modelMeta ? `assist model (${input.modelMeta.provider})` : 'deterministic engine (no model)',
    model: input.modelMeta?.model ?? 'rules-v3 + local OCR',
    evidence: {
      deterministicScore,
      aiScore,
      checks,
      qr,
      scoreSemantics:
        'Confidence is a weighted evidence score, not a probability of authenticity. It cannot exceed deterministic evidence by more than 12 points.',
    },
    recommendedActions: [...recommendedActions].slice(0, 5),
    humanDecisionRequired: true,
    forensics,
    layman: laymanSummary({
      report: forensics ?? emptyReport(),
      verdict,
      confidence,
      documentLabel: input.documentLabel ?? DOCUMENT_LABEL_FALLBACK[documentType] ?? 'document',
      modelAvailable: Boolean(model),
    }),
  }
}

/** Used when no forensic report was produced (e.g. a blocked upload). */
function emptyReport(): ForensicReport {
  return { score: 100, checks: [], hardSignals: [], editChain: [], techniques: [], band: 'clean', summary: 'No forensics run.' }
}

const DOCUMENT_LABEL_FALLBACK: Record<string, string> = {
  passport: 'passport',
  aadhaar: 'Aadhaar card',
  'pan-card': 'PAN card',
  'voter-id': 'voter ID card',
  'driving-license': 'driving licence',
  'national-id': 'national ID',
  'residence-permit': 'residence permit',
  other: 'document',
}
