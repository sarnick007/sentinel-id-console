import type { DocumentType, Verdict } from '@/lib/schemas'
import type { DeterministicCheck, EvidenceField } from '@/lib/documents'
import type { QrVerification } from '@/lib/qr-verification'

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

  const tamperCount = model?.tamperIndicators.length ?? 0
  let verdict: Verdict = 'MANUAL_REVIEW'
  if (blockers.length === 0 && model && confidence >= 72) verdict = 'GENUINE'
  if (tamperCount >= 2 || (tamperCount >= 1 && qrConflict)) verdict = 'LIKELY_FAKE'
  // A document type with no identifier evidence can never be called genuine.
  const hasIdentifier = checks.some((check) => ['pan-structure', 'mrz', 'aadhaar-number', 'epic', 'dl-issuer', 'aadhaar-issuer', 'eci'].includes(check.id) && check.passed)
  if (verdict === 'GENUINE' && !hasIdentifier && documentType !== 'other') verdict = 'MANUAL_REVIEW'

  const riskScore = Math.max(
    0,
    Math.min(
      100,
      blockers.length * 13 +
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
  }
}
