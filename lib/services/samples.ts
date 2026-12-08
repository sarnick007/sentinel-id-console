import { createHash } from 'node:crypto'

/**
 * One-click sample cases.
 *
 * A judge, an officer or a citizen should be able to see the product work
 * *without* having a document to hand and without uploading anything of their
 * own. These are generated in code at request time — never stored, never a real
 * identity document, and byte-identical to what `scripts/fixtures.mjs` writes so
 * the demo video and the UI show the same results.
 *
 * Each sample is a *story*: what a real desk sees, and what the product should
 * say about it.
 */

export type SampleCase = {
  id: string
  /** What an officer would call this situation. */
  label: string
  labelHi: string
  /** The expected outcome, so a reviewer can grade alignment in one glance. */
  expectation: 'clean' | 'review' | 'forgery'
  documentType: 'aadhaar' | 'pan-card' | 'passport' | 'other'
  /** What the platform should find. */
  story: string
  filename: string
  mediaType: 'image/jpeg' | 'application/pdf'
}

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'genuine-capture',
    label: 'Genuine phone capture',
    labelHi: 'असली मोबाइल फ़ोटो',
    expectation: 'clean',
    documentType: 'aadhaar',
    story: 'A photo taken with a phone camera. No editing history in the file.',
    filename: 'aadhaar-capture.jpg',
    mediaType: 'image/jpeg',
  },
  {
    id: 'edited-photo',
    label: 'Edited in a photo app',
    labelHi: 'फ़ोटो ऐप में बदला गया',
    expectation: 'review',
    documentType: 'aadhaar',
    story: 'The photo was opened in an editor before upload. The editor signed the file.',
    filename: 'aadhaar-edited.jpg',
    mediaType: 'image/jpeg',
  },
  {
    id: 'certificate-rewritten',
    label: 'Certificate changed after issue',
    labelHi: 'जारी होने के बाद बदला सर्टिफ़िकेट',
    expectation: 'forgery',
    documentType: 'other',
    story: 'A PDF saved three times after it was issued, with a script attached.',
    filename: 'bonafide-certificate.pdf',
    mediaType: 'application/pdf',
  },
]

const JFIF = Buffer.from([
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
])

function jpeg(editor: string | null) {
  const exif = editor
    ? Buffer.concat([
        Buffer.from('Exif\0\0', 'latin1'),
        Buffer.from('II*\0', 'latin1'),
        Buffer.from([8, 0, 0, 0, 0, 0]),
        Buffer.from(`Software\0${editor}`, 'latin1'),
      ])
    : Buffer.alloc(0)
  const app1 = exif.length
    ? Buffer.concat([Buffer.from([0xff, 0xe1, (exif.length + 2) >> 8, (exif.length + 2) & 0xff]), exif])
    : Buffer.alloc(0)
  const dqt = Buffer.concat([Buffer.from([0xff, 0xdb, 0x00, 0x43, 0x00]), Buffer.alloc(64, 16)])
  const sof = Buffer.from([
    0xff, 0xc0, 0x00, 0x11, 0x08, 0x03, 0x20, 0x04, 0xb0, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
  ])
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x02])
  return Buffer.concat([Buffer.from([0xff, 0xd8]), JFIF, app1, dqt, sof, sos, Buffer.alloc(60_000, 0x2a)])
}

function pdf() {
  const head = [
    '%PDF-1.7',
    '%sample',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj',
    '/Producer (Adobe Photoshop 25.0)',
    '/Creator (Certificate maker)',
    '/JavaScript (this.exportDataObject({cName:"a",nLaunch:2}))',
    '',
  ].join('\n')
  return Buffer.from(head + '%%EOF\n'.repeat(3), 'latin1')
}

/** The bytes for a sample, generated on demand. */
export function sampleBytes(id: string): { bytes: Buffer; sample: SampleCase } | null {
  const sample = SAMPLE_CASES.find((entry) => entry.id === id)
  if (!sample) return null
  if (sample.id === 'edited-photo') return { bytes: jpeg('Adobe Photoshop 25.0 (Windows)'), sample }
  if (sample.id === 'certificate-rewritten') return { bytes: pdf(), sample }
  return { bytes: jpeg(null), sample }
}

export function sampleDigest(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}
