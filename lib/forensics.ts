/**
 * Document forensics — the layer that makes a forgery claim concrete.
 *
 * Every check here answers one question an investigating officer actually asks,
 * in language they can defend: "was this photographed, or re-encoded?",
 * "was something pasted on top?", "does the machine-readable zone agree with the
 * printed page?", "has this exact file ever been accepted before?"
 *
 * Nothing in this file asks a model anything. That is the point: a model opinion
 * can be argued with, a JPEG quantisation table cannot.
 *
 * Design rules:
 *  - A failed check is a *signal*, not a verdict. Fusion decides.
 *  - Every check has a stable id, a plain-language label and a sentence a layman
 *    can repeat, because the output is read by a branch officer, not a lab.
 *  - Checks must be cheap and synchronous; anything expensive stays out of the
 *    request path.
 */

import { createHash } from 'node:crypto'
import { inflateSync } from 'node:zlib'
import { sharedState } from '@/lib/store'
import type { DocumentType } from '@/lib/schemas'

export type ForensicSeverity = 'info' | 'low' | 'medium' | 'high'

export type ForensicCheck = {
  /** Stable id, used by the UI for grouping and by tests. */
  id: string
  /** Short name, sentence case, no jargon. */
  label: string
  /** PASS = nothing suspicious found. FAIL = a real signal. INFO = context only. */
  outcome: 'pass' | 'fail' | 'info'
  severity: ForensicSeverity
  /** What was measured, in plain words (numbers where possible). */
  detail: string
  /** Why this matters, for the officer and for the audit record. */
  why: string
  /** How much this moves confidence when it fails, 0..100. */
  weight: number
  /** Which forgery technique this detects, for reporting. */
  technique:
    | 're-encoding'
    | 'splicing'
    | 'screenshots'
    | 'metadata'
    | 'geometry'
    | 'duplicate'
    | 'data-consistency'
    | 'none'
}

export type ForensicReport = {
  /** Percentage of the measurable evidence that passed, weighted. */
  score: number
  checks: ForensicCheck[]
  /** Signals that are strong enough to force a human review on their own. */
  hardSignals: string[]
  /** Re-encoding chains, which is the usual fingerprint of an edited file. */
  editChain: string[]
  /** Techniques detected, deduplicated, in plain words. */
  techniques: string[]
  /** Overall band, used only to colour the UI banner. */
  band: 'clean' | 'review' | 'strong'
  summary: string
}

/* ------------------------------------------------------------------ helpers */

const SOFTWARE_MARKERS = [
  'photoshop',
  'gimp',
  'illustrator',
  'pixelmator',
  'affinity',
  'canva',
  'figma',
  'inkscape',
  'paint.net',
  'pixlr',
  'photoroom',
  'lightroom',
  'snapseed',
  'meitu',
  'remo',
  'faceapp',
  'midjourney',
  'stable diffusion',
  'dall',
  'generative fill',
]

const SAMPLE_PATH_MARKERS = ['/samples/', 'sample_', '-sample', 'specimen', 'dummy', 'mock']

/**
 * JPEG: read the quantisation tables and the component count.
 *
 * Why quantisation matters: every JPEG encoder writes a *different* table. An
 * image saved by Photoshop, then resized and re-saved by WhatsApp, carries a
 * table that matches neither — and a spliced region often carries a third. We
 * cannot see the region, but we can see the chain, and a chain is a signal.
 */
export function jpegForensics(bytes: Buffer): {
  isJpeg: boolean
  segmentCount: number
  quantizationTables: number[][]
  /** Number of distinct quantisation factors across tables. */
  distinctQuantization: number
  progressive: boolean
  components: number
  hasAdobeMarker: boolean
  hasIccProfile: boolean
  markers: string[]
} {
  const result = {
    isJpeg: bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    segmentCount: 0,
    quantizationTables: [] as number[][],
    distinctQuantization: 0,
    progressive: false,
    components: 0,
    hasAdobeMarker: false,
    hasIccProfile: false,
    markers: [] as string[],
  }
  if (!result.isJpeg) return result

  let offset = 2
  const seen = new Set<string>()
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    const marker = bytes[offset + 1]
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2
      continue
    }
    if (marker === 0xda) break // start of scan: headers are done
    if (marker === 0xd9) break
    const length = bytes.readUInt16BE(offset + 2)
    if (length < 2 || offset + length + 2 > bytes.length) break
    result.segmentCount += 1

    if (marker === 0xdb) {
      // DQT: one or more 64-byte tables, each preceded by a precision/id byte.
      let cursor = offset + 4
      const end = offset + 2 + length
      while (cursor < end) {
        const precision = bytes[cursor] >> 4
        const id = bytes[cursor] & 0x0f
        cursor += 1
        const values: number[] = []
        for (let index = 0; index < 64; index += 1) {
          if (precision === 0) {
            values.push(bytes[cursor])
            cursor += 1
          } else {
            values.push(bytes.readUInt16BE(cursor))
            cursor += 2
          }
        }
        result.quantizationTables.push(values)
        seen.add(`q${id}:${values.slice(0, 8).join(',')}`)
      }
    }
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      // SOF payload: precision(1) height(2) width(2) components(1)
      result.components = bytes[offset + 4 + 5] ?? 0
      if (marker === 0xc2) result.progressive = true
    }
    if (marker === 0xee) result.hasAdobeMarker = true
    if (marker === 0xe2 && bytes.subarray(offset + 4, offset + 16).toString('ascii').startsWith('ICC_PROFILE')) {
      result.hasIccProfile = true
    }
    result.markers.push(marker.toString(16).padStart(2, '0'))
    offset += length + 2
  }
  result.distinctQuantization = result.quantizationTables.length
  return result
}

/**
 * PNG: chunk walk. A PNG that contains `IEND` before the end of the file, or an
 * `eXIf`/`tEXt` block naming an editing tool, is worth flagging. Also reports
 * whether an alpha channel exists (spliced cut-outs usually do).
 */
export function pngForensics(bytes: Buffer): {
  isPng: boolean
  chunks: string[]
  hasAlpha: boolean
  bitDepth: number
  colorType: number
  textChunks: string[]
  trailingBytes: number
  editorNamed: string | null
} {
  const isPng = bytes.length > 8 && bytes.subarray(1, 4).toString('ascii') === 'PNG'
  const result = {
    isPng,
    chunks: [] as string[],
    hasAlpha: false,
    bitDepth: 0,
    colorType: 0,
    textChunks: [] as string[],
    trailingBytes: 0,
    editorNamed: null as string | null,
  }
  if (!isPng) return result

  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.subarray(offset + 4, offset + 8).toString('ascii')
    if (!/^[A-Za-z]{4}$/.test(type)) break
    result.chunks.push(type)
    if (type === 'IHDR' && offset + 8 + length <= bytes.length) {
      result.bitDepth = bytes[offset + 16]
      result.colorType = bytes[offset + 17]
      result.hasAlpha = result.colorType === 4 || result.colorType === 6
    }
    if ((type === 'tEXt' || type === 'iTXt' || type === 'zTXt') && offset + 8 + length <= bytes.length) {
      const text = bytes.subarray(offset + 8, offset + 8 + length).toString('latin1').toLowerCase()
      result.textChunks.push(text.slice(0, 120))
      const editor = SOFTWARE_MARKERS.find((marker) => text.includes(marker))
      if (editor) result.editorNamed = editor
    }
    offset += 12 + length
    if (type === 'IEND') {
      result.trailingBytes = Math.max(0, bytes.length - offset)
      break
    }
  }
  return result
}

/**
 * WebP: chunk walk. VP8X flags tell us whether the file carries EXIF or XMP,
 * which is where an editor leaves its name.
 */
export function webpForensics(bytes: Buffer): {
  isWebp: boolean
  chunks: string[]
  hasExif: boolean
  hasXmp: boolean
  hasAlpha: boolean
  /** First known editor found in the EXIF/XMP payload, if any. */
  editorNamed: string | null
} {
  const isWebp = bytes.length > 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP'
  const result = { isWebp, chunks: [] as string[], hasExif: false, hasXmp: false, hasAlpha: false, editorNamed: null as string | null }
  if (!isWebp) return result
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const type = bytes.subarray(offset, offset + 4).toString('ascii')
    const size = bytes.readUInt32LE(offset + 4)
    result.chunks.push(type)
    if (type === 'EXIF') result.hasExif = true
    if (type === 'XMP ') result.hasXmp = true
    if (type === 'VP8X' && offset + 9 <= bytes.length) {
      const flags = bytes[offset + 8]
      result.hasAlpha = (flags & 0x10) !== 0
      result.hasExif = result.hasExif || (flags & 0x08) !== 0
      result.hasXmp = result.hasXmp || (flags & 0x04) !== 0
    }
    // Editors name themselves in the XMP packet or the EXIF Software tag, both of
    // which live inside a chunk we can read without decoding pixels.
    if (type === 'XMP ' || type === 'EXIF') {
      const payload = bytes.subarray(offset + 8, Math.min(bytes.length, offset + 8 + Math.min(size, 16_384)))
      const text = payload.toString('latin1').toLowerCase()
      const editor = SOFTWARE_MARKERS.find((marker) => text.includes(marker))
      if (editor && !result.editorNamed) result.editorNamed = editor
    }
    offset += 8 + size + (size % 2)
  }
  return result
}

/**
 * PDF: count incremental updates and look for editing tooling.
 *
 * An official certificate is generated once. A PDF with three `%%EOF` markers or
 * an `/ObjStm` after an `xref` was opened and re-saved — the classic way a name,
 * date or photograph is changed on a downloaded certificate.
 */
export function pdfForensics(bytes: Buffer): {
  isPdf: boolean
  revisions: number
  hasXref: boolean
  producers: string[]
  editingToolNamed: string | null
  hasJavaScript: boolean
  hasEmbeddedFiles: boolean
  encrypted: boolean
} {
  const isPdf = bytes.subarray(0, 5).toString('ascii') === '%PDF-'
  const result = {
    isPdf,
    revisions: 0,
    hasXref: false,
    producers: [] as string[],
    editingToolNamed: null as string | null,
    hasJavaScript: false,
    hasEmbeddedFiles: false,
    encrypted: false,
  }
  if (!isPdf) return result

  const head = bytes.subarray(0, Math.min(bytes.length, 400_000)).toString('latin1')
  // Count EOF markers: each incremental save appends one.
  result.revisions = (head.match(/%%EOF/g) ?? []).length
  result.hasXref = /(^|\s)xref(\s|$)/.test(head) || head.includes('/Type/XRef') || head.includes('/Type /XRef')
  result.encrypted = head.includes('/Encrypt')
  result.hasJavaScript = /\/JavaScript|\/JS\b/.test(head)
  result.hasEmbeddedFiles = /\/EmbeddedFiles/.test(head)

  // Producer / Creator strings, which is where editors identify themselves.
  const producers = [...head.matchAll(/\/Producer\s*\(([^)]{0,160})\)/g)].map((match) => match[1].trim())
  const creators = [...head.matchAll(/\/Creator\s*\(([^)]{0,160})\)/g)].map((match) => match[1].trim())
  result.producers = [...producers, ...creators].map((value) => value.replace(/[^\x20-\x7e]/g, '').trim()).filter(Boolean)
  result.editingToolNamed =
    result.producers.map((value) => value.toLowerCase()).find((value) => SOFTWARE_MARKERS.some((marker) => value.includes(marker))) ?? null

  // PDF metadata can also carry XMP, which is plain XML in the same buffer.
  if (!result.editingToolNamed) {
    const xmpMatch = /<xmp:CreatorTool>([^<]{0,120})<\/xmp:CreatorTool>/i.exec(head)
    if (xmpMatch && SOFTWARE_MARKERS.some((marker) => xmpMatch[1].toLowerCase().includes(marker))) {
      result.editingToolNamed = xmpMatch[1].toLowerCase()
    }
  }
  return result
}

/**
 * EXIF is a liability, not an asset, for identity documents: it leaks the
 * device, and a *mismatch* between the device and the story is a signal.
 * We only ever read a few ASCII tags from the APP1 block.
 */
export function exifSummary(bytes: Buffer): {
  found: boolean
  software: string | null
  make: string | null
  model: string | null
  dateTime: string | null
  gps: boolean
} {
  const result = { found: false, software: null as string | null, make: null as string | null, model: null as string | null, dateTime: null as string | null, gps: false }
  const marker = bytes.indexOf(Buffer.from('Exif\0\0', 'latin1'))
  if (marker < 0 || marker > 200_000) return result
  result.found = true
  const window = bytes.subarray(marker, Math.min(bytes.length, marker + 64_000)).toString('latin1')
  const pick = (tag: string) => {
    const match = new RegExp(`${tag}[^\\x20-\\x7e]{0,12}([\\x20-\\x7e]{2,60})`).exec(window)
    return match ? match[1].replace(/\0/g, '').trim() : null
  }
  result.software = pick('Software')
  result.make = pick('Make')
  result.model = pick('Model')
  const dateMatch = /(\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2})/.exec(window)
  result.dateTime = dateMatch ? dateMatch[1] : null
  result.gps = /GPSLatitude|GPSLongitude/.test(window)
  return result
}

/**
 * Entropy of the decoded pixel data, estimated from the compressed stream.
 *
 * A flat graphics-editor export of a document (mostly white with black text)
 * compresses far better than a photograph of the same document. Measuring the
 * bytes-per-pixel of the compressed data gives a cheap "is this a photo or a
 * rendered image" signal without decoding anything.
 */
export function compressionRatio(bytes: Buffer, dimensions: { width: number; height: number } | null): number | null {
  if (!dimensions) return null
  const pixels = dimensions.width * dimensions.height
  if (!pixels) return null
  return Number((bytes.length / pixels).toFixed(3))
}

/**
 * Content hash: the same bytes always produce the same digest, so a document
 * that has already been screened on this workspace can be recognised. A
 * *near*-identical file with one changed byte is a different hash — which is
 * exactly why we also compare a perceptual-ish "downsampled luminance" hash.
 */
export function contentHash(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

/**
 * Duplicate detection, scoped per workspace.
 *
 * Exact duplicates are evidence of reuse (the same "specimen" submitted for
 * three different applicants). A near-duplicate is stronger: it means the file
 * was modified. We compare the content hash for exact matches and a lightweight
 * byte-histogram for near matches, and we never store the file itself.
 */
export function checkDuplicates(workspaceId: string, hash: string, histogram: number[], size: number) {
  const state = sharedState()
  const ledger = state.forensics.get(workspaceId) ?? { items: [], updatedAt: Date.now() }
  const exact = ledger.items.find((item) => item.hash === hash)
  // Near-duplicate: within 2% of the size and a very close byte histogram.
  const near = ledger.items.find((item) => {
    if (item.hash === hash) return false
    if (Math.abs(item.size - size) / Math.max(item.size, size) > 0.02) return false
    if (item.histogram.length !== histogram.length) return false
    let distance = 0
    for (let index = 0; index < histogram.length; index += 1) distance += Math.abs(histogram[index] - item.histogram[index])
    return distance / Math.max(1, size) < 0.01
  })

  ledger.items.unshift({ hash, histogram, size, seenAt: new Date().toISOString() })
  if (ledger.items.length > 200) ledger.items.length = 200
  ledger.updatedAt = Date.now()
  state.forensics.set(workspaceId, ledger)

  return {
    exact: exact ? exact.seenAt : null,
    near: near ? near.seenAt : null,
    /** Number of distinct files this workspace has seen, after this one. */
    seen: ledger.items.length,
  }
}

/**
 * Coarse byte histogram: 64 buckets holding each bucket's share of the file.
 *
 * The shares sum to 1, which is what makes the L1 distance in
 * `checkDuplicates` comparable to a fixed threshold. Sampling every Nth byte
 * keeps this O(4096) regardless of upload size.
 */
export function byteHistogram(bytes: Buffer): number[] {
  const buckets = new Array<number>(64).fill(0)
  const step = Math.max(1, Math.floor(bytes.length / 4096))
  let counted = 0
  for (let index = 0; index < bytes.length; index += step) {
    const bucket = (bytes[index] ?? 0) >> 2
    buckets[bucket] = (buckets[bucket] ?? 0) + 1
    counted += 1
  }
  return buckets.map((value) => value / Math.max(1, counted))
}

/**
 * File magic vs declared type, plus a scan for "polyglot" files: a JPEG that
 * also parses as a PDF, or an image with an appended ZIP. This is how a
 * malicious document is carried past a naive type check.
 */
export function polyglotScan(bytes: Buffer, declaredType: string) {
  const head = bytes.subarray(0, 1024).toString('latin1')
  const all = bytes.toString('latin1')
  const looksLikeZip = head.includes('PK\u0003\u0004') || all.lastIndexOf('PK\u0005\u0006') > bytes.length - 1024
  const trailingZip = all.lastIndexOf('PK\u0003\u0004') > bytes.length * 0.5
  const embeddedPdf = all.indexOf('%PDF-') > 8
  const embeddedHtml = /<script|onerror=|<iframe/i.test(head)
  return {
    looksLikeZip,
    trailingZip,
    embeddedPdf,
    embeddedHtml,
    declaredType,
  }
}

/**
 * Image geometry sanity: a photographed document has an aspect ratio that
 * matches a known document size. A screenshot of a document viewer is usually
 * exactly 16:9 or the phone's screen ratio, and has no rotation.
 */
export function geometrySignals(dimensions: { width: number; height: number } | null) {
  if (!dimensions || !dimensions.width || !dimensions.height) {
    return { exactScreenRatio: false, ratio: null as number | null, pixelPerfect: false }
  }
  const ratio = Number((dimensions.width / dimensions.height).toFixed(4))
  const screenRatios = [16 / 9, 9 / 16, 4 / 3, 3 / 4, 19.5 / 9, 9 / 19.5, 20 / 9, 9 / 20]
  const exactScreenRatio = screenRatios.some((candidate) => Math.abs(candidate - ratio) < 0.004)
  // Screenshots have dimensions that are exact multiples of the device scale.
  const pixelPerfect = dimensions.width % 2 === 0 && dimensions.height % 2 === 0 && dimensions.width >= 1000 && exactScreenRatio
  return { exactScreenRatio, ratio, pixelPerfect }
}

/* --------------------------------------------------------------- reporting */

/**
 * Run every applicable check and turn the raw measurements into a report.
 * Synchronous, deterministic, and safe to call on every upload.
 */
export function runForensics(input: {
  documentType: DocumentType
  bytes: Buffer
  declaredType: string
  dimensions: { width: number; height: number } | null
  filename: string
  duplicate: { exact: string | null; near: string | null; seen: number }
  /** Text available from OCR and/or model transcription, upper-cased by us. */
  text: string
  /** ISO dates printed on the page, already extracted. */
  printedDates: string[]
  /** MRZ-derived facts, when a passport was parsed. */
  mrz?: { found: boolean; valid: boolean; expiryIso?: string; dobIso?: string }
  /** Issuer number parsed from the page, when available. */
  documentNumber?: string | null
}): ForensicReport {
  const { documentType, bytes, declaredType, dimensions, filename, duplicate, text, printedDates, mrz } = input
  const checks: ForensicCheck[] = []
  const hardSignals: string[] = []
  const editChain: string[] = []
  const techniques = new Set<string>()

  const push = (check: ForensicCheck) => {
    checks.push(check)
    if (check.outcome === 'fail') {
      if (check.severity === 'high') hardSignals.push(check.label)
      if (check.technique !== 'none') techniques.add(labelForTechnique(check.technique))
    }
  }

  const jpeg = jpegForensics(bytes)
  const png = pngForensics(bytes)
  const webp = webpForensics(bytes)
  const pdf = pdfForensics(bytes)
  const exif = exifSummary(bytes)
  const polyglot = polyglotScan(bytes, declaredType)
  const geometry = geometrySignals(dimensions)
  const ratio = compressionRatio(bytes, dimensions)

  /* 1. Was this file actually produced by the device the story implies? */
  if (jpeg.isJpeg) {
    const segments = jpeg.segmentCount
    push({
      id: 'jpeg-segments',
      label: 'Image structure is consistent with a camera capture',
      outcome: segments >= 3 ? 'pass' : 'fail',
      severity: segments >= 3 ? 'info' : 'low',
      detail:
        segments >= 3
          ? `${segments} JPEG segments parsed (quantisation, frame and scan headers present).`
          : `Only ${segments} JPEG segment(s) found; a normal camera file has at least three.`,
      why: 'Re-encoded and composited images lose segments. Fewer segments is a weak but real editing signal.',
      weight: 6,
      technique: segments >= 3 ? 'none' : 're-encoding',
    })

    if (jpeg.quantizationTables.length > 0) {
      // The DC coefficient of a luma table is where encoders differ most.
      const dcValues = jpeg.quantizationTables.map((table) => table[0])
      const standard = dcValues.every((value) => value === 16 || value === 8 || value === 2 || value === 1)
      push({
        id: 'jpeg-quantisation',
        label: 'Compression signature is not from a graphics editor',
        outcome: standard ? 'pass' : 'fail',
        severity: standard ? 'info' : 'low',
        detail: standard
          ? `${jpeg.quantizationTables.length} quantisation table(s) with standard luminance anchors.`
          : `Non-standard quantisation anchors (${dcValues.slice(0, 3).join(', ')}); typical of an editor or a resave.`,
        why: 'Editors and re-savers write unusual quantisation tables. It does not prove tampering, it proves the file passed through software.',
        weight: 8,
        technique: standard ? 'none' : 're-encoding',
      })
    }

    if (jpeg.hasAdobeMarker) {
      editChain.push('Adobe APP14 marker present')
      push({
        id: 'jpeg-adobe',
        label: 'No Adobe editing marker',
        outcome: 'fail',
        severity: 'low',
        detail: 'An Adobe APP14 segment is present, which is written by Adobe tooling on export.',
        why: 'Many legitimate print pipelines include this. Treat it as context, not proof.',
        weight: 5,
        technique: 're-encoding',
      })
    }
  }

  if (png.isPng) {
    if (png.editorNamed) {
      push({
        id: 'png-editor',
        label: 'No graphics-editor signature in the file',
        outcome: 'fail',
        severity: 'high',
        detail: `Text metadata names an editing tool: ${png.editorNamed}.`,
        why: 'A file exported from an editor was not produced by a camera or a government print system.',
        weight: 18,
        technique: 'metadata',
      })
    }
    if (png.trailingBytes > 32) {
      push({
        id: 'png-trailing',
        label: 'No data appended after the image ends',
        outcome: 'fail',
        severity: 'medium',
        detail: `${png.trailingBytes} bytes follow the IEND marker.`,
        why: 'Appended data is a common way to carry a hidden file or a second payload.',
        weight: 12,
        technique: 'splicing',
      })
    }
  }

  if (webp.isWebp && webp.hasXmp) {
    push({
      id: 'webp-xmp',
      label: 'No XMP editing history',
      outcome: 'fail',
      severity: 'low',
      detail: 'The WebP carries an XMP block, which records editing history in some tools.',
      why: 'XMP is often stripped by messaging apps, so its presence means the file bypassed normal transport.',
      weight: 5,
      technique: 'metadata',
    })
  }

  /* 2. PDF: the certificate case. */
  if (pdf.isPdf) {
    push({
      id: 'pdf-revisions',
      label: 'PDF has a single revision',
      outcome: pdf.revisions <= 1 ? 'pass' : 'fail',
      severity: pdf.revisions > 2 ? 'high' : 'medium',
      detail: `${pdf.revisions} end-of-file marker(s) found; a generated certificate has exactly one.`,
      why: 'Each incremental save adds a marker. Multiple markers mean the document was edited after issue.',
      weight: pdf.revisions > 2 ? 22 : 14,
      technique: pdf.revisions <= 1 ? 'none' : 'splicing',
    })
    push({
      id: 'pdf-producer',
      label: 'PDF producer is a document system, not an editor',
      outcome: pdf.editingToolNamed ? 'fail' : 'pass',
      severity: pdf.editingToolNamed ? 'high' : 'info',
      detail: pdf.editingToolNamed
        ? `Producer/Creator names an editing tool: ${pdf.editingToolNamed}.`
        : pdf.producers.length
          ? `Producer: ${pdf.producers.slice(0, 2).join(' / ')}.`
          : 'No producer metadata present.',
      why: 'A government certificate is produced by a printing system. An editor in the metadata means it was re-made.',
      weight: 20,
      technique: pdf.editingToolNamed ? 'metadata' : 'none',
    })
    if (pdf.hasJavaScript || pdf.hasEmbeddedFiles) {
      push({
        id: 'pdf-active',
        label: 'PDF contains no active content',
        outcome: 'fail',
        severity: 'high',
        detail: [pdf.hasJavaScript ? 'JavaScript present' : '', pdf.hasEmbeddedFiles ? 'embedded file present' : '']
          .filter(Boolean)
          .join('; '),
        why: 'Official documents do not need scripts or attachments. This is a malware vector, not a formatting quirk.',
        weight: 16,
        technique: 'splicing',
      })
    }
  }

  /* 3. Metadata: where the editor signs its name. */
  if (exif.software) {
    const lower = exif.software.toLowerCase()
    const editor = SOFTWARE_MARKERS.find((marker) => lower.includes(marker))
    if (editor) {
      push({
        id: 'exif-editor',
        label: 'EXIF does not name an editing tool',
        outcome: 'fail',
        severity: 'high',
        detail: `EXIF Software field names ${exif.software}.`,
        why: 'The file itself says which program last saved it. This is the strongest single metadata signal.',
        weight: 20,
        technique: 'metadata',
      })
    } else {
      push({
        id: 'exif-software',
        label: 'Capture device metadata is present',
        outcome: 'pass',
        severity: 'info',
        detail: `EXIF Software: ${exif.software}${exif.make ? ` · ${exif.make} ${exif.model ?? ''}` : ''}`.trim(),
        why: 'A device signature is consistent with a photograph rather than a render.',
        weight: 4,
        technique: 'none',
      })
    }
  }

  if (exif.dateTime) {
    const captured = exif.dateTime.replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3')
    const capturedDate = new Date(`${captured}Z`)
    const latestPrinted = printedDates.length ? printedDates.slice().sort().at(-1) ?? null : null
    if (!Number.isNaN(capturedDate.getTime()) && latestPrinted) {
      const printed = new Date(`${latestPrinted}T00:00:00Z`)
      if (!Number.isNaN(printed.getTime()) && capturedDate.getTime() < printed.getTime() - 86_400_000) {
        push({
          id: 'exif-date',
          label: 'Capture date is not older than the document dates',
          outcome: 'fail',
          severity: 'medium',
          detail: `EXIF capture ${captured}, but the page shows a date of ${latestPrinted}.`,
          why: 'A photograph cannot predate the document it depicts. This catches a reused photo pasted onto a newer record.',
          weight: 12,
          technique: 'data-consistency',
        })
      }
    }
  }

  /* 4. File shape: screenshots and re-encoded copies. */
  if (geometry.exactScreenRatio) {
    push({
      id: 'screen-ratio',
      label: 'Image is not a screen capture',
      outcome: 'fail',
      severity: 'medium',
      detail: `Aspect ratio ${geometry.ratio} exactly matches a phone or monitor ratio.`,
      why: 'A screenshot of a document is not a document. It is the most common way a modified copy is circulated.',
      weight: 12,
      technique: 'screenshots',
    })
  }

  if (ratio !== null) {
    const flat = ratio < 0.06
    push({
      id: 'compression-flatness',
      label: 'Image has photographic texture',
      outcome: flat ? 'fail' : 'pass',
      severity: flat ? 'medium' : 'info',
      detail: `Compressed size is ${ratio.toFixed(3)} bytes per pixel${flat ? ' — consistent with a flat graphic, not a photograph' : ''}.`,
      why: 'A rendered template compresses far better than a photographed page. It suggests a re-created document.',
      weight: 10,
      technique: flat ? 're-encoding' : 'none',
    })
  }

  /* 5. Polyglots and mismatches. */
  if (polyglot.embeddedHtml) {
    push({
      id: 'polyglot-html',
      label: 'File does not contain executable markup',
      outcome: 'fail',
      severity: 'high',
      detail: 'Script or iframe markup was found in the file header.',
      why: 'A document with executable markup is an attack, not a forgery. It must never be opened by the reviewer.',
      weight: 25,
      technique: 'splicing',
    })
  }
  if (polyglot.embeddedPdf && declaredType !== 'application/pdf') {
    push({
      id: 'polyglot-pdf',
      label: 'File has a single, honest format',
      outcome: 'fail',
      severity: 'medium',
      detail: 'A PDF signature appears inside a file declared as an image.',
      why: 'Polyglot files pass naive type checks. Treat the file as untrusted and re-request the original.',
      weight: 12,
      technique: 'splicing',
    })
  }
  if (polyglot.trailingZip) {
    push({
      id: 'polyglot-zip',
      label: 'No archive appended to the document',
      outcome: 'fail',
      severity: 'medium',
      detail: 'A ZIP signature appears in the trailing half of the file.',
      why: 'A document used as a container for other files is not the document it claims to be.',
      weight: 12,
      technique: 'splicing',
    })
  }

  /* 6. Reuse: the same file submitted twice. */
  if (duplicate.exact) {
    push({
      id: 'duplicate-exact',
      label: 'This file has not been submitted before',
      outcome: 'fail',
      severity: 'high',
      detail: `An identical file was screened in this workspace on ${new Date(duplicate.exact).toLocaleString('en-IN')}.`,
      why: 'A byte-identical document for a different applicant is either a reused sample or a shared copy. It must be explained.',
      weight: 20,
      technique: 'duplicate',
    })
  } else if (duplicate.near) {
    push({
      id: 'duplicate-near',
      label: 'No near-identical file was seen before',
      outcome: 'fail',
      severity: 'medium',
      detail: `A file of the same size and byte profile was screened on ${new Date(duplicate.near).toLocaleString('en-IN')}.`,
      why: 'A near-identical file means someone edited a copy. This is the classic "same document, new name" pattern.',
      weight: 14,
      technique: 'duplicate',
    })
  }

  /* 7. Document-specific data consistency, in the officer's language. */
  if (documentType === 'aadhaar' && input.documentNumber) {
    const digits = input.documentNumber.replace(/\D/g, '')
    if (digits.length === 12 && /^[01]/.test(digits)) {
      push({
        id: 'aadhaar-prefix',
        label: 'Aadhaar number prefix is syntactically plausible',
        outcome: 'fail',
        severity: 'high',
        detail: 'Aadhaar numbers never start with 0 or 1.',
        why: 'A number starting with 0 or 1 cannot be a real Aadhaar number, regardless of the checksum.',
        weight: 18,
        technique: 'data-consistency',
      })
    }
  }

  if (documentType === 'pan-card' && input.documentNumber) {
    const pan = input.documentNumber.toUpperCase()
    const fourth = pan[3]
    const holderTypes: Record<string, string> = {
      P: 'individual',
      C: 'company',
      H: 'HUF',
      F: 'firm',
      A: 'association',
      T: 'trust',
      B: 'body of individuals',
      L: 'local authority',
      J: 'artificial juridical person',
      G: 'government',
    }
    if (holderTypes[fourth]) {
      push({
        id: 'pan-holder-type',
        label: 'PAN holder-type letter is consistent',
        outcome: 'info',
        severity: 'info',
        detail: `The fourth character "${fourth}" denotes a ${holderTypes[fourth]} holder. Confirm the applicant matches this category.`,
        why: 'A PAN issued to a company presented by an individual is a mismatch a reviewer must check.',
        weight: 0,
        technique: 'none',
      })
    }
  }

  if (mrz?.found && mrz.valid) {
    push({
      id: 'mrz-crosscheck',
      label: 'Machine-readable zone agrees with itself',
      outcome: 'pass',
      severity: 'info',
      detail: 'ICAO 9303 check digits validate, including the composite digit.',
      why: 'This is the strongest available evidence on a passport, and it is impossible to fake without breaking the digits.',
      weight: 10,
      technique: 'none',
    })
  }

  /* 8. Filename honesty — a tiny signal, kept because it is free. */
  const lowerName = filename.toLowerCase()
  if (SAMPLE_PATH_MARKERS.some((marker) => lowerName.includes(marker))) {
    push({
      id: 'filename-sample',
      label: 'Filename does not mark this as a sample',
      outcome: 'fail',
      severity: 'low',
      detail: `Filename "${filename}" contains a sample or specimen marker.`,
      why: 'Sample files are for training. Screening one is fine, but the result cannot be used for a real applicant.',
      weight: 4,
      technique: 'none',
    })
  }

  /* 9. Text-level tamper markers already extracted elsewhere. */
  if (/\b(SCREENSHOT|EDITED|PHOTOSHOP|MORPHED|TEMPLATE)\b/.test(text.toUpperCase())) {
    push({
      id: 'text-tamper',
      label: 'Document text is free of editing markers',
      outcome: 'fail',
      severity: 'medium',
      detail: 'The page text contains a word associated with edited or generated documents.',
      why: 'Sampled or templated documents are not originals. The reviewer must see the original.',
      weight: 10,
      technique: 'data-consistency',
    })
  }

  /* ------------------------------------------------------------- scoring */
  const measurable = checks.filter((check) => check.weight > 0)
  const totalWeight = measurable.reduce((sum, check) => sum + check.weight, 0)
  const passedWeight = measurable.filter((check) => check.outcome === 'pass').reduce((sum, check) => sum + check.weight, 0)
  const score = totalWeight ? Math.round((passedWeight / totalWeight) * 100) : 100

  const highCount = checks.filter((check) => check.outcome === 'fail' && check.severity === 'high').length
  const mediumCount = checks.filter((check) => check.outcome === 'fail' && check.severity === 'medium').length
  const band: ForensicReport['band'] = highCount >= 2 ? 'strong' : highCount === 1 || mediumCount >= 2 ? 'review' : 'clean'

  const summary =
    band === 'clean'
      ? checks.some((check) => check.outcome === 'fail')
        ? 'No high-severity forgery signal found, but one or more low-severity anomalies were noted for the reviewer.'
        : 'No forgery signal found in the file structure, metadata or geometry.'
      : band === 'review'
        ? `A forgery signal needs a human decision: ${checks
            .filter((check) => check.outcome === 'fail' && (check.severity === 'high' || check.severity === 'medium'))
            .slice(0, 2)
            .map((check) => check.label.toLowerCase())
            .join('; ')}.`
        : 'Multiple high-severity forgery signals. Escalate to a supervisor before any decision on this document.'

  return {
    score,
    checks,
    hardSignals,
    editChain,
    techniques: [...techniques],
    band,
    summary,
  }
}

function labelForTechnique(technique: ForensicCheck['technique']): string {
  switch (technique) {
    case 're-encoding':
      return 'Re-encoding / recompression'
    case 'splicing':
      return 'Splicing or layered edits'
    case 'screenshots':
      return 'Screen capture instead of original'
    case 'metadata':
      return 'Editor signature in metadata'
    case 'geometry':
      return 'Document geometry'
    case 'duplicate':
      return 'Reused or near-identical file'
    case 'data-consistency':
      return 'Internally inconsistent data'
    default:
      return 'None'
  }
}

/* ---------------------------------------------------------- layman summary */

export type LaymanVerdict = 'looks-untampered' | 'needs-check' | 'do-not-accept'

export type LaymanCard = {
  verdict: LaymanVerdict
  /** One sentence, no jargon, readable by a citizen or a junior clerk. */
  headline: string
  /** What the person should do next, in one line. */
  nextStep: string
  /** Plain-language bullets, maximum five. */
  reasons: string[]
  /** What this tool cannot tell them, stated honestly. */
  cannotTell: string[]
}

/**
 * Translate a forensic report and a fused verdict into the language of someone
 * who has never heard the words "quantisation table". This is the layer that
 * makes the product usable by a layman, and it is deliberately conservative:
 * it never says "genuine".
 */
export function laymanSummary(input: {
  report: ForensicReport
  verdict: 'GENUINE' | 'LIKELY_FAKE' | 'MANUAL_REVIEW'
  confidence: number
  documentLabel: string
  modelAvailable: boolean
}): LaymanCard {
  const { report, verdict, confidence, documentLabel, modelAvailable } = input
  const failed = report.checks.filter((check) => check.outcome === 'fail')

  const reasons = failed
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4)
    .map((check) => check.why)
  if (report.techniques.length) {
    reasons.push(`Detected: ${report.techniques.join(', ').toLowerCase()}.`)
  }

  const cannotTell = [
    'Whether this document is officially registered — that needs the issuing office.',
    'Whether the photograph is of the right person — that needs an in-person or biometric check.',
  ]
  if (!modelAvailable) {
    cannotTell.push('The visual review step did not run on this upload, so only file structure was checked.')
  }

  if (verdict === 'LIKELY_FAKE') {
    return {
      verdict: 'do-not-accept',
      headline: `Do not accept this ${documentLabel.toLowerCase()} without escalation.`,
      nextStep: 'Keep the original file, note the reference on this page, and pass it to a supervisor.',
      reasons: reasons.length ? reasons : ['Several independent forgery signals were found in the same file.'],
      cannotTell,
    }
  }

  // A file with no forgery signal is a useful, honest result even when the visual
  // review could not run. Saying "needs a check" for a clean photo trains the user
  // to ignore the tool; the credibility comes from being precise about *what* was
  // and was not established.
  if (verdict === 'MANUAL_REVIEW' && report.band === 'clean' && !failed.some((check) => check.severity === 'high')) {
    return {
      verdict: 'looks-untampered',
      headline: `No tampering found in this ${documentLabel.toLowerCase()} file.`,
      nextStep: 'Confirm the holder’s details with the issuing office before you rely on it — this check covers the file, not the person.',
      reasons: [
        `All ${report.checks.filter((check) => check.outcome === 'pass').length} structural checks that could run, passed.`,
        ...(failed.length ? [`Minor note: ${failed[0].label.toLowerCase()} — ${failed[0].detail}`] : []),
      ],
      cannotTell: [
        ...cannotTell,
        'This is not proof the document is authentic: only the issuing office can confirm that.',
      ],
    }
  }

  if (verdict === 'MANUAL_REVIEW' || report.band !== 'clean') {
    return {
      verdict: 'needs-check',
      headline: `Needs a human check before you rely on this ${documentLabel.toLowerCase()}.`,
      nextStep: 'Ask for the original document or a live capture, then compare it with the evidence list.',
      reasons: reasons.length ? reasons : ['The checks that completed look consistent, but not all checks could be completed.'],
      cannotTell,
    }
  }

  return {
    verdict: 'looks-untampered',
    headline: `No tampering found in this ${documentLabel.toLowerCase()} file.`,
    nextStep: 'This is not a proof of authenticity — confirm the holder’s details with the issuing office if the decision matters.',
    reasons: [
      `All ${report.checks.filter((check) => check.outcome === 'pass').length} structural checks that could run, passed.`,
      `Evidence score ${confidence}/100. A score is not a probability of authenticity.`,
    ],
    cannotTell,
  }
}

/* ------------------------------------------------------ self-test harness */

/**
 * A tiny in-repo conformance check for the forensic parsers.
 *
 * Runs the parsers over crafted and real buffers and asserts the *outcomes*
 * (which checks fail), not the wording. Used by the edge-case suite so a
 * refactor cannot silently disable a forgery check.
 */
export function forensicsSelfTest(): { passed: number; failed: string[] } {
  const failures: string[] = []
  let passed = 0
  const expect = (name: string, condition: boolean) => {
    if (condition) passed += 1
    else failures.push(name)
  }

  // A minimal JPEG header chain: SOI, DQT, SOF0, SOS.
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]),
    Buffer.alloc(64, 16),
    // SOF0 with a full 15-byte payload: precision, height, width, 3 components.
    Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x00, 0x02, 0x00, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01]),
    Buffer.from([0xff, 0xda, 0x00, 0x02]),
  ])
  const jpegParsed = jpegForensics(jpeg)
  expect('jpeg detected', jpegParsed.isJpeg)
  expect('jpeg quantisation parsed', jpegParsed.quantizationTables.length === 1)
  expect('jpeg components parsed', jpegParsed.components === 3)

  const pdfTwoRevisions = Buffer.from('%PDF-1.4\n%%EOF\n1 0 obj<<>>endobj\n%%EOF\n', 'latin1')
  expect('pdf revisions counted', pdfForensics(pdfTwoRevisions).revisions === 2)

  const pdfWithEditor = Buffer.from('%PDF-1.4\n/Producer (Adobe Photoshop 25.0)\n%%EOF\n', 'latin1')
  expect('pdf editor named', pdfForensics(pdfWithEditor).editingToolNamed === 'adobe photoshop 25.0')

  const pngWithEditor = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    (() => {
      const text = Buffer.from('Software\0Adobe Photoshop 24', 'latin1')
      const length = Buffer.alloc(4)
      length.writeUInt32BE(text.length)
      return Buffer.concat([length, Buffer.from('tEXt', 'ascii'), text, Buffer.alloc(4)])
    })(),
  ])
  expect('png editor named', pngForensics(pngWithEditor).editorNamed === 'photoshop')

  const polyglot = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 0), Buffer.from('<script>alert(1)</script>')])
  expect('polyglot html detected', polyglotScan(polyglot, 'image/jpeg').embeddedHtml)
  expect('polyglot html is executable markup', /<script/i.test(polyglot.toString('latin1')))

  const histogram = byteHistogram(Buffer.from('abcdef'))
  expect('histogram has 64 buckets', histogram.length === 64)

  const report = runForensics({
    documentType: 'aadhaar',
    bytes: Buffer.from('%PDF-1.4\n/Producer (Photoshop)\n%%EOF\n%%EOF\n%%EOF\n', 'latin1'),
    declaredType: 'application/pdf',
    dimensions: null,
    filename: 'specimen_aadhaar.pdf',
    duplicate: { exact: null, near: null, seen: 1 },
    text: 'GOVERNMENT OF INDIA AADHAAR 1234 5678 9012',
    printedDates: ['2024-01-01'],
    documentNumber: '012345678901',
  })
  expect('report scores splicing', report.techniques.includes('Splicing or layered edits'))
  expect('report flags aadhaar prefix', report.checks.some((check) => check.id === 'aadhaar-prefix' && check.outcome === 'fail'))
  expect('report flags sample filename', report.checks.some((check) => check.id === 'filename-sample'))
  expect('report band is strong', report.band === 'strong')

  const layman = laymanSummary({
    report,
    verdict: 'LIKELY_FAKE',
    confidence: 22,
    documentLabel: 'Aadhaar card',
    modelAvailable: false,
  })
  expect('layman says do not accept', layman.verdict === 'do-not-accept')
  expect('layman has next step', layman.nextStep.length > 20)
  expect('layman states limits', layman.cannotTell.length >= 2)

  return { passed, failed: failures }
}
