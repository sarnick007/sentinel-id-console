import jsQR from 'jsqr'
import type { DocumentType } from '@/lib/schemas'

export type QrVerification = {
  detected: boolean
  payload?: string
  /** Cryptographically verified against the issuer key: 'signed'. */
  status: 'not-detected' | 'decoded' | 'signed' | 'conflict' | 'unverified'
  signatureVerified: boolean
  findings: string[]
  fields: Array<{ field: string; value: string; status: 'present' | 'missing' | 'inconsistent' }>
}

const MAX_PAYLOAD_LENGTH = 4096
const MAX_FIELDS = 10

/**
 * Anything decoded from a QR code is attacker-controlled. Values are treated
 * as inert strings and escaped once more before they reach the DOM (React does
 * this), but we still strip control characters and cap length here.
 */
function sanitize(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160)
}

function parsePayload(payload: string): Array<readonly [string, string]> {
  const trimmed = payload.slice(0, MAX_PAYLOAD_LENGTH).trim()
  try {
    const parsed: unknown = JSON.parse(trimmed)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return []
    return Object.entries(parsed as Record<string, unknown>)
      .filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value))
      .slice(0, MAX_FIELDS)
      .map(([key, value]) => [sanitize(key).slice(0, 40), sanitize(String(value))] as const)
      .filter(([key, value]) => key.length > 0 && value.length > 0)
  } catch {
    return trimmed
      .split(/[|\n;,]/)
      .map((part) => part.split(/\s*[:=]\s*/, 2))
      .filter(([key, value]) => Boolean(key?.trim() && value?.trim()))
      .slice(0, MAX_FIELDS)
      .map(([key, value]) => [sanitize(key).slice(0, 40), sanitize(value)] as const)
  }
}

const typeMarkers: Record<DocumentType, RegExp> = {
  passport: /PASSPORT|MRZ|P</,
  aadhaar: /AADHAAR|UIDAI|VID|MERA AADHAAR|GOVERNMENT OF INDIA/,
  'pan-card': /PAN CARD|INCOME TAX/,
  'driving-license': /DRIVING|LICEN[CS]E|RTO/,
  'voter-id': /VOTER|EPIC|ELECTION/,
  'national-id': /NATIONAL ID|IDENTITY CARD/,
  'residence-permit': /RESIDENCE|PERMIT|IMMIGRATION/,
  other: /./,
}

export function verifyQrPayload(payload: string, documentType: DocumentType, ocrText: string): QrVerification {
  if (payload.length > MAX_PAYLOAD_LENGTH) {
    return {
      detected: true,
      status: 'conflict',
      signatureVerified: false,
      findings: ['QR payload exceeded the safe length limit and was rejected.'],
      fields: [{ field: 'QR payload', value: 'Rejected (oversized)', status: 'inconsistent' }],
    }
  }

  const fields = parsePayload(payload)
  const normalized = `${payload} ${ocrText}`.toUpperCase()
  const findings = [
    'QR data was decoded locally on this node; decoding alone does not prove issuer authenticity.',
  ]
  const resultFields: QrVerification['fields'] = []

  if (documentType !== 'other' && !typeMarkers[documentType].test(normalized)) {
    resultFields.push({
      field: 'QR document type',
      value: 'Payload does not identify the selected document type',
      status: 'inconsistent',
    })
    findings.push('Decoded QR content conflicts with the selected document type.')
    return { detected: true, status: 'conflict', signatureVerified: false, findings, fields: resultFields }
  }

  // Signed-payload convention: AADHAAR offline e-KYC style XML/JSON carries a
  // digital signature we cannot verify offline without the issuer certificate.
  const looksSigned = /SIGNATURE|<SIGNED|DS:SIGNATURE|XMLDSIG/i.test(payload)
  if (looksSigned) {
    findings.push('Payload declares a digital signature, but no issuer certificate is provisioned on this node; signature is unverified.')
  }

  for (const [key, value] of fields) {
    const ocrMatch = ocrText.length > 0 && (ocrText.toUpperCase().includes(value.toUpperCase()) || value.length < 4)
    resultFields.push({ field: `QR ${key}`, value, status: ocrMatch ? 'present' : 'inconsistent' })
    if (!ocrMatch && value.length >= 4) findings.push(`QR field "${sanitize(key)}" was not found in the visible OCR text.`)
  }

  const hasConflict = resultFields.some((field) => field.status === 'inconsistent')
  return {
    detected: true,
    status: hasConflict ? 'conflict' : 'decoded',
    signatureVerified: false,
    findings,
    fields: resultFields,
  }
}

/**
 * Decode once, verify later: OCR text is only available after the OCR pass, so
 * decoding and reconciliation are deliberately separate (one sharp + jsQR pass
 * instead of two).
 */
export async function decodeQrPayload(file: File): Promise<{ payload: string | null; reason?: string }> {
  if (!file.type.startsWith('image/')) {
    return { payload: null, reason: 'QR scanning runs on rendered images; PDF pages must be rasterised before QR verification.' }
  }
  try {
    const imageData = await createImageData(file)
    if (!imageData) return { payload: null, reason: 'Image could not be rendered safely for QR scanning.' }
    const decoded = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' })
    return decoded ? { payload: decoded.data } : { payload: null, reason: 'No QR code was detected in the uploaded image.' }
  } catch {
    return { payload: null, reason: 'QR scan could not be completed safely; manual verification is required.' }
  }
}

export function verificationFromPayload(payload: string | null, reason: string | undefined, documentType: DocumentType, ocrText: string): QrVerification {
  if (!payload) {
    return { detected: false, status: 'not-detected', signatureVerified: false, findings: [reason ?? 'No QR evidence.'], fields: [] }
  }
  return verifyQrPayload(payload, documentType, ocrText)
}

export async function decodeQrFromImage(file: File, ocrText: string, documentType: DocumentType): Promise<QrVerification> {
  if (!file.type.startsWith('image/')) {
    return {
      detected: false,
      status: 'not-detected',
      signatureVerified: false,
      findings: ['QR scanning runs on rendered images; PDF pages must be rasterised before QR verification.'],
      fields: [],
    }
  }

  const imageData = await createImageData(file)
  if (!imageData) {
    return {
      detected: false,
      status: 'not-detected',
      signatureVerified: false,
      findings: ['Image could not be rendered safely for QR scanning.'],
      fields: [],
    }
  }

  const decoded = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' })
  return decoded
    ? verifyQrPayload(decoded.data, documentType, ocrText)
    : { detected: false, status: 'not-detected', signatureVerified: false, findings: ['No QR code was detected in the uploaded image.'], fields: [] }
}

/**
 * Rasterise to a bounded RGB buffer before decoding. This keeps a hostile
 * image (huge canvas, decompression bomb) from exhausting server memory.
 */
async function createImageData(file: File): Promise<ImageData | null> {
  const buffer = Buffer.from(await file.arrayBuffer())
  const sharpModule = await import('sharp').catch(() => null)
  if (!sharpModule) return null
  const { data, info } = await sharpModule
    .default(buffer, { limitInputPixels: 40_000_000, failOn: 'none' })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true })
  return new ImageData(new Uint8ClampedArray(data), info.width, info.height)
}
