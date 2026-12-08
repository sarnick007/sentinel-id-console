import type { ActionPlan } from '@/lib/triage'

/** Client-facing API contracts (mirror server responses, no secrets). */

export type DocumentType =
  | 'passport'
  | 'aadhaar'
  | 'driving-license'
  | 'voter-id'
  | 'pan-card'
  | 'national-id'
  | 'residence-permit'
  | 'other'

export type Verdict = 'GENUINE' | 'LIKELY_FAKE' | 'MANUAL_REVIEW'
export type RiskLevel = 'LOW' | 'REVIEW' | 'HIGH'

export type EvidenceField = { field: string; value: string; status: 'present' | 'missing' | 'inconsistent' }

export type DeterministicCheck = {
  id: string
  label: string
  passed: boolean
  weight: number
  detail: string
}

export type ScreeningResult = {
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
  recommendedActions: string[]
  humanDecisionRequired: boolean
  documentType: DocumentType
  documentHash?: string
  documentHashFull?: string
  preflight?: {
    integrity: number
    dimensions: { width: number; height: number } | null
    checks: Array<{ check: string; pass: boolean; detail: string }>
    isPdf: boolean
  }
  ocr?: {
    characters: number
    confidence: number
    languages: string
    unavailableReason?: string
    transcriptionCharacters?: number
    transcriptionNote?: string
  }
  evidence: {
    deterministicScore: number
    aiScore: number | null
    checks: DeterministicCheck[]
    qr: {
      detected: boolean
      status: string
      signatureVerified: boolean
      findings: string[]
      fields: EvidenceField[]
    }
    scoreSemantics: string
  }
  latencyMs?: number
  retention?: string
  meta?: { mode?: string; ai?: string; modelConfigured?: string }
}

export type TriageResponse = {
  plan: ActionPlan
  routing: Array<{ number: string; label: string; primary: boolean }>
  provider: string
  model: string
  offline: boolean
  /** Why the offline engine answered instead of the assist model (never a secret). */
  offlineReason?: string
  latencyMs: number
  meta: { ai: string; mode: string; anonymous: boolean }
}

export type CaseRecord = {
  id: string
  fileName: string
  fileType: string
  documentType?: DocumentType | null
  status: 'REVIEW' | 'ASSIGNED' | 'RESOLVED'
  score: number | null
  verdict: Verdict | null
  createdAt: string
  updatedAt?: string
}

export type AuditRecord = {
  id: string
  action: string
  detail: string
  caseId?: string | null
  createdAt: string
  prevHash?: string
  hash?: string
  actor?: string
}

export type SessionInfo = {
  id: string
  email: string
  name: string
  role: 'OFFICER' | 'ANALYST'
  mode: 'database' | 'demo'
}

export type DeploymentInfo = {
  mode: string
  databaseConfigured: boolean
  aiConfigured: boolean
  demoLoginEnabled: boolean
  publicDemoEnabled: boolean
  sessionSecretEphemeral: boolean
}

export type { ActionPlan }
