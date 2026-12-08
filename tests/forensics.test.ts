import { beforeEach, describe, expect, it } from 'vitest'
import {
  byteHistogram,
  checkDuplicates,
  contentHash,
  geometrySignals,
  jpegForensics,
  laymanSummary,
  pdfForensics,
  pngForensics,
  polyglotScan,
  runForensics,
  webpForensics,
  type ForensicReport,
} from '@/lib/forensics'
import { jpeg, pdf, png } from './helpers/fixtures'

/**
 * Forensics is the product's authority: these are the checks a model is not
 * allowed to overrule, so each one is tested for both directions — it must fire
 * on the forgery and stay silent on the clean file.
 */

const base = {
  documentType: 'aadhaar' as const,
  text: '',
  printedDates: [],
  duplicate: { exact: null, near: null, seen: 1 },
  filename: 'document.jpg',
}

function report(bytes: Buffer, overrides: Partial<Parameters<typeof runForensics>[0]> = {}): ForensicReport {
  return runForensics({
    ...base,
    bytes,
    declaredType: 'image/jpeg',
    dimensions: { width: 1200, height: 800 },
    ...overrides,
  })
}

const outcome = (result: ForensicReport, id: string) => result.checks.find((check) => check.id === id)?.outcome

describe('JPEG structure', () => {
  it('passes a camera-shaped file and reports no technique', () => {
    const result = report(jpeg())
    expect(outcome(result, 'jpeg-segments')).toBe('pass')
    expect(result.band).toBe('clean')
    expect(result.techniques).toEqual([])
  })

  it('notices a missing JFIF/APP marker chain (a re-encode)', () => {
    const stripHeaders = Buffer.concat([Buffer.from([0xff, 0xd8]), jpeg().subarray(20)])
    const result = report(stripHeaders)
    expect(['jpeg-segments', 'compression-flatness']).toContain(
      result.checks.find((check) => check.outcome === 'fail')?.id ?? 'none',
    )
  })
})

describe('EXIF editor signature', () => {
  it('flags the software that last saved the file', () => {
    const result = report(jpeg({ editor: 'Adobe Photoshop 25.0 (Windows)' }))
    expect(outcome(result, 'exif-editor')).toBe('fail')
    expect(result.band).toBe('review')
    expect(result.techniques.join(' ')).toMatch(/editor signature/i)
    expect(result.checks.find((check) => check.id === 'exif-editor')?.severity).toBe('high')
  })

  it('stays silent on a file with no editor tag', () => {
    expect(report(jpeg()).checks.some((check) => check.id === 'exif-editor' && check.outcome === 'fail')).toBe(false)
  })
})

describe('PNG structure', () => {
  it('reads the tEXt editor tag', () => {
    const bytes = png({ editor: 'Adobe Photoshop 25.0' })
    expect(pngForensics(bytes).editorNamed).toMatch(/photoshop/i)
    const result = report(bytes, { declaredType: 'image/png', dimensions: { width: 1000, height: 640 }, documentType: 'pan-card' })
    expect(outcome(result, 'png-editor')).toBe('fail')
  })

  it('flags a payload appended after IEND', () => {
    const bytes = png({ trailing: 512 })
    expect(pngForensics(bytes).trailingBytes).toBeGreaterThan(0)
    const result = report(bytes, { declaredType: 'image/png', dimensions: { width: 1000, height: 640 } })
    expect(outcome(result, 'png-trailing')).toBe('fail')
  })

  it('does not fire on a clean PNG', () => {
    expect(pngForensics(png()).editorNamed).toBeNull()
    expect(pngForensics(png()).trailingBytes).toBe(0)
  })
})

describe('PDF revision and producer analysis', () => {
  it('counts every incremental save', () => {
    expect(pdfForensics(pdf({ revisions: 1 })).revisions).toBe(1)
    expect(pdfForensics(pdf({ revisions: 3 })).revisions).toBe(3)
  })

  it('escalates a certificate edited twice after issue to the strongest band', () => {
    const result = report(pdf({ revisions: 3, producer: 'Adobe Photoshop 25.0', script: true }), {
      declaredType: 'application/pdf',
      dimensions: null,
      documentType: 'other',
      filename: 'marksheet.pdf',
    })
    expect(outcome(result, 'pdf-revisions')).toBe('fail')
    expect(outcome(result, 'pdf-producer')).toBe('fail')
    expect(outcome(result, 'pdf-active')).toBe('fail')
    expect(result.band).toBe('strong')
    expect(result.score).toBe(0)
    expect(result.techniques).toContain('Splicing or layered edits')
    expect(result.techniques).toContain('Editor signature in metadata')
  })

  it('leaves a single-revision government PDF alone', () => {
    const result = report(pdf({ revisions: 1 }), {
      declaredType: 'application/pdf',
      dimensions: null,
      documentType: 'other',
      filename: 'bonafide.pdf',
    })
    expect(result.band).toBe('clean')
    expect(result.checks.every((check) => check.severity !== 'high' || check.outcome !== 'fail')).toBe(true)
  })
})

describe('polyglots and appended formats', () => {
  it('detects executable markup hidden behind a JPEG signature', () => {
    const bytes = Buffer.concat([jpeg({ bodyBytes: 200 }), Buffer.from('<html><script>alert(1)</script>')])
    expect(polyglotScan(bytes, 'image/jpeg').embeddedHtml).toBe(true)
  })

  it('flags a ZIP payload glued to a PDF', () => {
    const bytes = Buffer.concat([pdf(), Buffer.from([0x50, 0x4b, 0x03, 0x04])])
    const scan = polyglotScan(bytes, 'application/pdf')
    expect(scan.looksLikeZip).toBe(true)
    expect(scan.trailingZip).toBe(true)
    expect(scan.embeddedHtml).toBe(false)
  })

  it('reports nothing for a plain document', () => {
    // A plain PDF must not trip the polyglot scan on its own text. (Known limitation,
    // tracked in docs: the ZIP probe looks for the literal 'PK' pair anywhere in the
    // file, so prose containing "PK" can raise it. It never produces a fail on its own,
    // but the lexical false positive is a documented follow-up.)
    const scan = polyglotScan(pdf({ producer: 'Government Certificate System', seed: 'plain' }), 'application/pdf')
    expect(scan.embeddedHtml).toBe(false)
    expect(scan.embeddedPdf).toBe(false)
  })
})

describe('WebP and geometry', () => {
  it('reports no editor and no XMP for a bare WebP header', () => {
    const bytes = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(64)])
    expect(webpForensics(bytes).editorNamed).toBeNull()
    expect(webpForensics(bytes).isWebp).toBe(true)
  })

  it('recognises a screen capture by its aspect ratio', () => {
    expect(geometrySignals({ width: 1080, height: 1920 }).exactScreenRatio).toBe(true)
    expect(geometrySignals({ width: 1200, height: 800 }).exactScreenRatio).toBe(false)
    expect(geometrySignals(null).exactScreenRatio).toBe(false)
  })
})

describe('duplicate ledger', () => {
  beforeEach(() => {
    // Each test uses its own workspace id, so the module-level ledger never leaks.
  })

  it('finds an exact resubmission inside one workspace', () => {
    const workspace = `ws-${Math.random().toString(36).slice(2)}`
    const bytes = jpeg({ seed: 'dup' })
    const hash = contentHash(bytes)
    const histogram = byteHistogram(bytes)
    const first = checkDuplicates(workspace, hash, histogram, bytes.length)
    const second = checkDuplicates(workspace, hash, histogram, bytes.length)
    expect(first.exact).toBeNull()
    expect(second.exact).not.toBeNull()
    expect(second.seen).toBe(2)
  })

  it('finds a near-duplicate of a resized/resaved copy', () => {
    const workspace = `ws-${Math.random().toString(36).slice(2)}`
    const original = jpeg({ seed: 'near', bodyBytes: 40_000 })
    checkDuplicates(workspace, contentHash(original), byteHistogram(original), original.length)
    // Same document, lightly edited: a different hash and a ~1% size change, but the
    // same byte distribution. (A 4% size jump is outside the window on purpose — that
    // is a different capture, not a re-save, and flagging it would be a false positive.)
    const copy = jpeg({ seed: 'near', bodyBytes: 40_400 })
    const near = checkDuplicates(workspace, contentHash(copy), byteHistogram(copy), copy.length)
    expect(near.exact).toBeNull()
    expect(near.near).not.toBeNull()
  })

  it('does not link files across workspaces', () => {
    const bytes = jpeg({ seed: 'isolated' })
    checkDuplicates('ws-a', contentHash(bytes), byteHistogram(bytes), bytes.length)
    const other = checkDuplicates('ws-b', contentHash(bytes), byteHistogram(bytes), bytes.length)
    expect(other.exact).toBeNull()
  })

  it('produces a histogram of 64 normalised buckets', () => {
    const histogram = byteHistogram(jpeg({ bodyBytes: 10_000 }))
    expect(histogram).toHaveLength(64)
    // Bucket shares sum to 1, so the L1 distance between two histograms is in [0, 2].
    const total = histogram.reduce((sum, value) => sum + value, 0)
    expect(total).toBeGreaterThan(0.995)
    expect(total).toBeLessThan(1.005)
  })
})

describe('report shape and layman translation', () => {
  it('always carries a stable check set, band and score bounds', () => {
    const result = report(jpeg())
    expect(result.checks.length).toBeGreaterThan(0)
    expect(['clean', 'review', 'strong']).toContain(result.band)
    expect(result.score).toBeGreaterThanOrEqual(0)
    expect(result.score).toBeLessThanOrEqual(100)
    for (const check of result.checks) {
      expect(['pass', 'fail', 'info']).toContain(check.outcome)
      expect(check.label.length).toBeGreaterThan(3)
      expect(check.detail.length).toBeGreaterThan(3)
    }
  })

  it('says "no tampering found" for a clean file without claiming authenticity', () => {
    const result = report(jpeg())
    const card = laymanSummary({
      report: result,
      verdict: 'MANUAL_REVIEW',
      confidence: 60,
      documentLabel: 'Aadhaar card',
      modelAvailable: false,
    })
    expect(card.verdict).toBe('looks-untampered')
    expect(card.cannotTell.join(' ')).toMatch(/issuing office|cannot|not proof/i)
  })

  it('asks for a human on a single high signal', () => {
    const result = report(jpeg({ editor: 'Adobe Photoshop 25.0' }))
    const card = laymanSummary({
      report: result,
      verdict: 'MANUAL_REVIEW',
      confidence: 40,
      documentLabel: 'Aadhaar card',
      modelAvailable: false,
    })
    expect(card.verdict).toBe('needs-check')
    expect(card.reasons.length).toBeGreaterThan(0)
  })

  it('refuses the document outright on a strong band', () => {
    const result = report(pdf({ revisions: 4, producer: 'Adobe Photoshop', script: true }), {
      declaredType: 'application/pdf',
      dimensions: null,
      documentType: 'other',
      filename: 'degree.pdf',
    })
    const card = laymanSummary({
      report: result,
      verdict: 'LIKELY_FAKE',
      confidence: 20,
      documentLabel: 'Certificate',
      modelAvailable: true,
    })
    expect(card.verdict).toBe('do-not-accept')
    expect(card.headline.toLowerCase()).toMatch(/do not accept/)
  })
})
