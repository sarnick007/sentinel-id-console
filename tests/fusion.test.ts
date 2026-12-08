import { describe, expect, it } from 'vitest'
import { fuseAssessment, type ModelAssessment } from '@/lib/fusion'
import { runForensics, type ForensicReport } from '@/lib/forensics'
import type { DeterministicCheck } from '@/lib/documents'
import { jpeg, pdf } from './helpers/fixtures'

/**
 * The fusion policy is the contract that makes this product defensible:
 * the model advises, the file is evidence, and the confidence ceiling is set by
 * the evidence. These tests fail loudly if a future change lets a model talk its
 * way to GENUINE or past a forensic failure.
 */

const clean: DeterministicCheck[] = [
  { id: 'aadhaar-issuer', label: 'Aadhaar issuer evidence', passed: true, weight: 18, detail: 'UIDAI text detected.' },
  { id: 'aadhaar-number', label: 'Aadhaar Verhoeff checksum', passed: true, weight: 22, detail: 'Checksum valid.' },
]

const cleanQr = {
  detected: false,
  status: 'not-detected' as const,
  signatureVerified: false,
  findings: [] as string[],
  fields: [] as Array<{ field: string; value: string; status: 'present' | 'missing' | 'inconsistent' }>,
}

const model = (overrides: Partial<ModelAssessment> = {}): ModelAssessment => ({
  verdict: 'GENUINE',
  confidence: 96,
  summary: 'The document appears consistent.',
  ocrFields: [{ field: 'Name', value: 'ANITA SHARMA', status: 'present' }],
  aiFindings: [],
  tamperIndicators: [],
  recommendedActions: [],
  ...overrides,
})

function forensicsOf(bytes: Buffer, declaredType = 'image/jpeg', dimensions: { width: number; height: number } | null = { width: 1200, height: 800 }): ForensicReport {
  return runForensics({
    documentType: 'aadhaar',
    bytes,
    declaredType,
    dimensions,
    filename: 'document.jpg',
    duplicate: { exact: null, near: null, seen: 1 },
    text: '',
    printedDates: [],
  })
}

const fuse = (input: Partial<Parameters<typeof fuseAssessment>[0]> = {}) =>
  fuseAssessment({
    documentType: 'aadhaar',
    rules: ['Verify the holder details.'],
    checks: clean,
    deterministicScore: 95,
    failedChecks: [],
    qr: cleanQr,
    model: model(),
    modelMeta: { provider: 'google', model: 'assist-model' },
    forensics: forensicsOf(jpeg()),
    documentLabel: 'Aadhaar card',
    ...input,
  })

describe('evidence ceiling', () => {
  it('lets a fully-clean file reach a high-confidence GENUINE', () => {
    const result = fuse()
    expect(result.verdict).toBe('GENUINE')
    expect(result.confidence).toBeGreaterThan(70)
    expect(result.humanDecisionRequired).toBe(true)
    expect(result.layman?.verdict).toBe('looks-untampered')
  })

  it('caps a model claim when the forensic band is strong, and never returns GENUINE', () => {
    const strong = forensicsOf(pdf({ revisions: 3, producer: 'Adobe Photoshop', script: true }), 'application/pdf', null)
    const result = fuse({ model: model({ verdict: 'GENUINE', confidence: 99 }), forensics: strong })
    expect(result.verdict).toBe('LIKELY_FAKE')
    expect(result.confidence).toBeLessThanOrEqual(30)
    expect(result.riskLevel).toBe('HIGH')
  })

  it('escalates to LIKELY_FAKE on two forensic high signals even with no model agreement', () => {
    const strong = forensicsOf(pdf({ revisions: 3, producer: 'Adobe Photoshop', script: true }), 'application/pdf', null)
    const result = fuse({ model: null, forensics: strong })
    expect(result.verdict).toBe('LIKELY_FAKE')
    expect(result.failedChecks.length).toBeGreaterThan(0)
  })

  it('refuses GENUINE when a deterministic identifier check failed', () => {
    const failedCheck: DeterministicCheck[] = [
      { id: 'aadhaar-number', label: 'Aadhaar Verhoeff checksum', passed: false, weight: 22, detail: 'Checksum failed.' },
    ]
    const result = fuse({ checks: failedCheck, deterministicScore: 40, failedChecks: ['Checksum failed.'] })
    expect(result.verdict).not.toBe('GENUINE')
  })

  it('never exceeds the deterministic score by more than the model allowance', () => {
    const result = fuse({ deterministicScore: 40, checks: [], failedChecks: [] })
    // +12 is the documented ceiling for model agreement.
    expect(result.confidence).toBeLessThanOrEqual(52)
  })
})

describe('honest degradation', () => {
  it('reports the reason when the model could not run, and still produces a verdict', () => {
    const result = fuse({ model: null, aiUnavailableReason: 'No assist-model credential is configured on this deployment.' })
    expect(result.verdict).not.toBe('GENUINE')
    expect(JSON.stringify(result)).toMatch(/No assist-model credential/)
    expect(result.evidence.aiScore).toBeNull()
    expect(result.humanDecisionRequired).toBe(true)
  })

  it('marks a QR conflict as a risk reason rather than silently dropping it', () => {
    const result = fuse({
      qr: {
        detected: true,
        status: 'conflict' as const,
        signatureVerified: false,
        findings: ['The QR payload disagrees with the printed document number.'],
        fields: [],
      },
    })
    expect(result.riskReasons.join(' ').toLowerCase()).toMatch(/qr|mismatch|disagree/)
    expect(result.verdict).not.toBe('GENUINE')
  })

  it('does not claim authenticity in the plain-language card', () => {
    const result = fuse()
    const text = JSON.stringify(result.layman ?? {})
    expect(text).not.toMatch(/is authentic|verified genuine|proven genuine/i)
    expect((result.layman?.cannotTell ?? []).length).toBeGreaterThanOrEqual(2)
  })
})

describe('output contract', () => {
  it('always carries the fields the UI reads', () => {
    const result = fuse()
    for (const key of ['verdict', 'confidence', 'riskScore', 'riskLevel', 'summary', 'recommendedActions', 'evidence'] as const) {
      expect(result[key]).toBeDefined()
    }
    expect(result.evidence.checks).toBeInstanceOf(Array)
    expect(result.humanDecisionRequired).toBe(true)
  })

  it('keeps confidence and risk inside their declared ranges', () => {
    for (const score of [0, 25, 50, 75, 100]) {
      const result = fuse({ deterministicScore: score })
      expect(result.confidence).toBeGreaterThanOrEqual(0)
      expect(result.confidence).toBeLessThanOrEqual(100)
      expect(result.riskScore).toBeGreaterThanOrEqual(0)
      expect(result.riskScore).toBeLessThanOrEqual(100)
      expect(['LOW', 'REVIEW', 'HIGH']).toContain(result.riskLevel)
    }
  })
})
