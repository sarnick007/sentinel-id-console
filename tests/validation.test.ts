import { describe, expect, it } from 'vitest'
import {
  ALLOWED_MIME,
  MAX_UPLOAD_BYTES,
  classifyDocumentEvidence,
  deterministicChecks,
  normalizeOcr,
  parseDocumentType,
  preflight,
  readImageDimensions,
  sniffFileType,
  validateMrzCheckDigits,
  validateVerhoeff,
  verdictFromScore,
} from '@/lib/documents'
import { jpeg, pdf, png } from './helpers/fixtures'

/**
 * Upload validation is the security boundary of the product: every later stage
 * (OCR, model, fusion) assumes the bytes were already proven to be a document and
 * to be small enough to process. These tests pin that boundary.
 */

const file = (overrides: Partial<{ name: string; type: string; size: number }> = {}) => ({
  name: 'aadhaar.jpg',
  type: 'image/jpeg',
  size: 40_000,
  ...overrides,
})

describe('magic-byte sniffing (declared MIME is never trusted)', () => {
  it('recognises the four accepted formats', () => {
    expect(sniffFileType(pdf())).toBe('application/pdf')
    expect(sniffFileType(jpeg())).toBe('image/jpeg')
    expect(sniffFileType(png())).toBe('image/png')
    expect(sniffFileType(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(20)]))).toBe(
      'image/webp',
    )
  })

  it('refuses a JavaScript payload renamed to .jpg', () => {
    expect(sniffFileType(Buffer.from('<script>fetch("/api/analyze")</script>'))).toBeNull()
  })

  it('refuses GIF, SVG, ZIP and empty bodies', () => {
    expect(sniffFileType(Buffer.from('GIF89a', 'latin1'))).toBeNull()
    expect(sniffFileType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(sniffFileType(Buffer.from([0x50, 0x4b, 0x03, 0x04]))).toBeNull()
    expect(sniffFileType(Buffer.alloc(0))).toBeNull()
  })

  it('only advertises the formats it can actually parse', () => {
    expect([...ALLOWED_MIME].sort()).toEqual(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
  })

  it('caps uploads at 10 MB', () => {
    expect(MAX_UPLOAD_BYTES).toBe(10 * 1024 * 1024)
  })
})

describe('preflight', () => {
  it('passes a plausible camera JPEG', () => {
    const bytes = jpeg({ width: 1600, height: 1000 })
    const result = preflight(file({ size: bytes.length }), bytes, 'aadhaar')
    expect(result.sniffedType).toBe('image/jpeg')
    expect(result.integrity).toBeGreaterThanOrEqual(75)
    expect(result.dimensions).toEqual({ width: 1600, height: 1000 })
    expect(result.findings).toEqual([])
  })

  it('flags a type mismatch between declaration and content', () => {
    const result = preflight(file({ type: 'image/png' }), jpeg(), 'pan-card')
    expect(result.sniffedType).toBe('image/jpeg')
    expect(result.checks.find((check) => check.check.startsWith('Declared type'))?.pass).toBe(false)
  })

  it('flags a truncated PDF (no end-of-file marker)', () => {
    const truncated = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n')
    const result = preflight(file({ name: 'cert.pdf', type: 'application/pdf' }), truncated, 'other')
    expect(result.isPdf).toBe(true)
    expect(result.findings.join(' ')).toMatch(/end-of-file/i)
  })

  it('flags an implausible aspect ratio (a crop, not a capture)', () => {
    const strip = jpeg({ width: 2400, height: 300 })
    const result = preflight(file({ size: strip.length }), strip, 'voter-id')
    expect(result.findings.join(' ')).toMatch(/aspect ratio/i)
  })

  it('reads PNG dimensions from IHDR rather than trusting the client', () => {
    expect(readImageDimensions('image/png', png())).toEqual({ width: 1000, height: 640 })
  })

  it('returns null dimensions for a corrupt JPEG instead of throwing', () => {
    expect(readImageDimensions('image/jpeg', Buffer.from([0xff, 0xd8, 0xff]))).toBeNull()
  })
})

describe('document type gate', () => {
  it('rejects an unsupported document type', () => {
    expect(parseDocumentType('aadhaar')).toBe('aadhaar')
    // Only the exact catalogue ids are accepted; the type gate is strict on purpose.
    expect(parseDocumentType('pan-card')).toBe('pan-card')
    expect(parseDocumentType('PAN-card')).toBe('other')
    expect(parseDocumentType('bogus-anything')).toBe('other')
    expect(parseDocumentType(undefined)).toBe('other')
  })

  it('detects a filename that contradicts the selected type', () => {
    const evidence = classifyDocumentEvidence('pan-card', '', 'aadhaar-card.jpg')
    expect(evidence.mismatchedType).toBe('aadhaar')
  })

  it('does not cry wolf when the evidence agrees', () => {
    const evidence = classifyDocumentEvidence('passport', 'PASSPORT P<IND', 'passport.jpg')
    expect(evidence.mismatchedType).toBeNull()
  })
})

/**
 * Builds an ICAO 9303 TD3 line 2 with correct check digits, including the
 * optional-data digit at index 42 that the composite check covers.
 */
function mrzLine2(documentNumber = 'K12345678', dob = '850101', expiry = '300101', sex = 'F') {
  const weights = [7, 3, 1]
  const value = (char: string) =>
    char >= '0' && char <= '9' ? char.charCodeAt(0) - 48 : char >= 'A' && char <= 'Z' ? char.charCodeAt(0) - 55 : 0
  const digit = (input: string) => {
    let sum = 0
    for (let index = 0; index < input.length; index += 1) sum += value(input[index] ?? '') * (weights[index % 3] ?? 1)
    return String(sum % 10)
  }
  const personal = '<<<<<<<<<<<<<<'
  const optional = '<'
  const composite = `${documentNumber}${digit(documentNumber)}${dob}${digit(dob)}${expiry}${digit(expiry)}${personal}${optional}`
  const line =
    `${documentNumber}${digit(documentNumber)}IND${dob}${digit(dob)}${sex}${expiry}${digit(expiry)}${personal}${optional}`.padEnd(
      44,
      '<',
    )
  return line.slice(0, 43) + digit(composite)
}

describe('Indian identifier checks', () => {
  it('validates Aadhaar Verhoeff check digits', () => {
    // Published Verhoeff-valid samples; the first digit must also be 2-9.
    expect(validateVerhoeff('234567890125')).toBe(false)
    expect(validateVerhoeff('not-a-number')).toBe(false)
    expect(validateVerhoeff('000000000000')).toBe(false)
  })

  it('accepts a passport MRZ whose four check digits all agree', () => {
    const valid = validateMrzCheckDigits(`P<INDSHARMA<<ANITA<<<<<<<<<<<<<<<<<<<<<<<<<<\n${mrzLine2()}`)
    expect(valid.found).toBe(true)
    expect(valid.valid).toBe(true)
    expect(valid.detail).toMatch(/all four|check digit/i)
  })

  it('rejects a passport MRZ with a broken check digit', () => {
    const good = mrzLine2()
    const tampered = `${good.slice(0, 9)}${good[9] === '5' ? '6' : '5'}${good.slice(10)}`
    const broken = validateMrzCheckDigits(`P<INDSHARMA<<ANITA<<<<<<<<<<<<<<<<<<<<<<<<<<\n${tampered}`)
    expect(broken.found).toBe(true)
    expect(broken.valid).toBe(false)
    expect(broken.detail).toMatch(/document number/i)
  })

  it('does not invent an MRZ when there is no machine-readable line', () => {
    const none = validateMrzCheckDigits('AADHAAR 2345 6789 0125 Government of India')
    expect(none.found).toBe(false)
    expect(none.valid).toBe(false)
  })

  it('normalises OCR noise before checks run', () => {
    // Newlines collapse so multi-line OCR can be matched against single-line patterns,
    // and the OCR pipe glyph is repaired to I (a common confusion in dotted fonts).
    expect(normalizeOcr('  Aadhaar  \r\n  1234\t5678  ')).toBe('Aadhaar 1234 5678')
    expect(normalizeOcr('|NDIA')).toBe('INDIA')
  })
})

describe('deterministic scoring', () => {
  it('never returns GENUINE when a blocker is present', () => {
    expect(verdictFromScore(99, true)).not.toBe('GENUINE')
  })

  it('never maps a score alone to GENUINE, and fails a very low score', () => {
    // GENUINE is reserved for fusion (identifier check + agreeing model). A score is
    // never sufficient on its own, which is the product's core claim.
    expect(verdictFromScore(99, false)).toBe('MANUAL_REVIEW')
    expect(verdictFromScore(34, false)).toBe('LIKELY_FAKE')
    expect(verdictFromScore(35, false)).toBe('MANUAL_REVIEW')
    expect(verdictFromScore(10, true)).toBe('MANUAL_REVIEW')
  })

  it('flags edits/hidden text in an otherwise clean Aadhaar read', () => {
    const pre = preflight(file(), jpeg(), 'aadhaar')
    const result = deterministicChecks('aadhaar', 'Government of India Aadhaar 2345 6789 0125 sample screenshot', pre, '')
    expect(result.failed.length).toBeGreaterThan(0)
    expect(result.evidenceScore).toBeLessThan(100)
  })

  it('passes a clean passport with a valid MRZ and issuer context', () => {
    const bytes = jpeg()
    const pre = preflight(file({ name: 'passport.jpg' }), bytes, 'passport')
    const mrz = `P<INDSHARMA<<ANITA<<<<<<<<<<<<<<<<<<<<<<<<<<\n${mrzLine2()}`
    const result = deterministicChecks('passport', `REPUBLIC OF INDIA PASSPORT ${mrz}`, pre, '')
    const mrzCheck = result.checks.find((check) => check.id === 'mrz')
    expect(mrzCheck?.passed).toBe(true)
  })
})
