import { z } from 'zod'

/** Shared, strict request schemas. Every API boundary validates with these. */

export const documentTypeSchema = z.enum([
  'passport',
  'aadhaar',
  'driving-license',
  'voter-id',
  'pan-card',
  'national-id',
  'residence-permit',
  'other',
])
export type DocumentType = z.infer<typeof documentTypeSchema>

export const verdictSchema = z.enum(['GENUINE', 'LIKELY_FAKE', 'MANUAL_REVIEW'])
export type Verdict = z.infer<typeof verdictSchema>

export const caseStatusSchema = z.enum(['REVIEW', 'ASSIGNED', 'RESOLVED'])
export type CaseStatus = z.infer<typeof caseStatusSchema>
export type CaseVerdict = Verdict

export const caseSchema = z.object({
  id: z.string().uuid().optional(),
  fileName: z.string().min(1).max(120),
  fileType: z.string().min(1).max(80),
  documentType: documentTypeSchema.optional(),
  status: caseStatusSchema.default('REVIEW'),
  score: z.number().int().min(0).max(100).nullable().optional(),
  verdict: verdictSchema.nullable().optional(),
  documentHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
})

export const caseUpdateSchema = z.object({
  id: z.string().uuid(),
  status: caseStatusSchema,
})

export const auditEntrySchema = z.object({
  action: z.string().min(1).max(120),
  detail: z.string().max(400).optional(),
})

export const triageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(3, 'Describe the situation in at least a few words.')
    .max(1200, 'Keep the situation description under 1200 characters.'),
  location: z.string().trim().max(120).optional(),
  language: z.string().trim().max(24).optional(),
})

export type AuditEvent = {
  id: string
  action: string
  detail: string
  createdAt: string
}
